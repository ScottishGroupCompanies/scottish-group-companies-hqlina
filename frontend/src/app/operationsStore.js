import { API_ERROR_CATEGORIES, ApiError } from '../api/apiErrors.js';
import { operationsApi } from '../api/operationsApi.js';
import { OPERATIONS_MODES } from '../domain/contracts.js';
import { normalizeOperationalSnapshot } from '../domain/normalizeSnapshot.js';
import { createOperationsViewModel } from '../domain/operationsViewModel.js';
import { DEMO_OPERATIONAL_SNAPSHOT } from '../fixtures/demoOperationalSnapshot.js';

export const PROVIDER_STATUSES = Object.freeze({
  INITIAL_LOADING: 'initial_loading',
  REFRESHING: 'refreshing',
  READY: 'ready',
  STALE: 'stale',
  OFFLINE: 'offline',
});

const DEFAULT_POLL_INTERVAL_MS = 30_000;
const DEFAULT_MAX_BACKOFF_MS = 5 * 60_000;

function isoNow(now) {
  const value = now();
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function normalizeError(error) {
  if (error instanceof ApiError) return error;
  return new ApiError('Unable to refresh operations data', {
    category: API_ERROR_CATEGORIES.NETWORK,
    endpoint: '/hq/snapshot',
    cause: error,
  });
}

function emptyOfflineModel(now) {
  return normalizeOperationalSnapshot({ mode: OPERATIONS_MODES.OFFLINE }, { now: now() });
}

function staleLastKnownGood(model) {
  return createOperationsViewModel({
    ...model,
    meta: {
      ...model.meta,
      mode: OPERATIONS_MODES.STALE,
      freshnessStatus: 'STALE',
      lastKnownGoodAt: model.meta.generatedAt || model.meta.lastUpdatedAt || null,
      isLastKnownGood: true,
    },
  });
}

function explicitlyStale(model) {
  return createOperationsViewModel({
    ...model,
    meta: { ...model.meta, mode: OPERATIONS_MODES.STALE, freshnessStatus: 'STALE' },
  });
}

export function createOperationsStore({
  api = operationsApi,
  mode = OPERATIONS_MODES.LIVE,
  demoSnapshot = DEMO_OPERATIONAL_SNAPSHOT,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  maxBackoffMs = DEFAULT_MAX_BACKOFF_MS,
  now = () => new Date(),
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  documentRef = typeof document === 'undefined' ? null : document,
} = {}) {
  if (!Object.values(OPERATIONS_MODES).includes(mode)) {
    throw new TypeError(`Unsupported operations source mode: ${mode}`);
  }
  if (mode === OPERATIONS_MODES.DEMO && !demoSnapshot) {
    throw new TypeError('Demo mode requires an explicit canonical demo snapshot');
  }

  const listeners = new Set();
  let active = false;
  let timer = null;
  let controller = null;
  let inFlight = null;
  let requestSequence = 0;
  let appliedSequence = 0;
  let hasLoaded = false;
  let lastKnownGood = null;
  let failureCount = 0;
  let backoffMs = pollIntervalMs;

  let state = Object.freeze({
    model: emptyOfflineModel(now),
    sourceMode: mode,
    status: mode === OPERATIONS_MODES.OFFLINE
      ? PROVIDER_STATUSES.OFFLINE
      : PROVIDER_STATUSES.INITIAL_LOADING,
    loading: mode !== OPERATIONS_MODES.OFFLINE,
    connectionState: mode === OPERATIONS_MODES.OFFLINE ? 'offline' : 'connecting',
    freshness: 'OFFLINE',
    lastSuccessfulRefreshAt: null,
    lastKnownGood: null,
    refreshStatus: 'idle',
    error: null,
    failureCount: 0,
    backoffMs,
  });

  function emit(patch) {
    state = Object.freeze({ ...state, ...patch });
    for (const listener of listeners) listener();
  }

  function cancelTimer() {
    if (timer !== null) clearTimer(timer);
    timer = null;
  }

  function scheduleNext() {
    cancelTimer();
    if (!active || mode === OPERATIONS_MODES.DEMO || mode === OPERATIONS_MODES.OFFLINE || pollIntervalMs <= 0) return;
    timer = setTimer(() => {
      timer = null;
      if (documentRef?.hidden) {
        scheduleNext();
        return;
      }
      refresh().catch(() => {});
    }, backoffMs);
  }

  async function refresh({ supersede = false } = {}) {
    if (mode === OPERATIONS_MODES.OFFLINE) {
      emit({
        status: PROVIDER_STATUSES.OFFLINE,
        loading: false,
        connectionState: 'offline',
        freshness: 'OFFLINE',
        refreshStatus: 'idle',
      });
      return state.model;
    }
    if (inFlight && !supersede) return inFlight;
    if (supersede) controller?.abort();

    cancelTimer();
    const sequence = ++requestSequence;
    controller = new AbortController();
    const currentController = controller;
    emit({
      status: hasLoaded ? PROVIDER_STATUSES.REFRESHING : PROVIDER_STATUSES.INITIAL_LOADING,
      loading: !hasLoaded,
      refreshStatus: 'refreshing',
    });

    let request;
    request = (async () => {
      try {
        const snapshot = mode === OPERATIONS_MODES.DEMO
          ? await Promise.resolve(demoSnapshot)
          : await api.getSnapshot({ signal: currentController.signal });
        if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
          throw new ApiError('API returned an unusable operations snapshot', {
            category: API_ERROR_CATEGORIES.INVALID_RESPONSE,
            endpoint: '/hq/snapshot',
          });
        }
        const boundaryInput = {
          ...snapshot,
          generatedAt: snapshot.generatedAt || snapshot.as_of || snapshot.lastUpdated || null,
          mode: mode === OPERATIONS_MODES.DEMO ? 'demo' : undefined,
        };
        let model = normalizeOperationalSnapshot(boundaryInput, { now: now() });
        if (mode !== OPERATIONS_MODES.DEMO && model.meta.mode === OPERATIONS_MODES.OFFLINE) {
          throw new ApiError('API snapshot is unavailable or missing freshness metadata', {
            category: API_ERROR_CATEGORIES.UNAVAILABLE,
            endpoint: '/hq/snapshot',
          });
        }
        if (mode === OPERATIONS_MODES.STALE) model = explicitlyStale(model);
        if (sequence < appliedSequence || currentController.signal.aborted) return state.model;

        appliedSequence = sequence;
        hasLoaded = true;
        lastKnownGood = model;
        failureCount = 0;
        backoffMs = pollIntervalMs;
        const isStale = model.meta.mode === OPERATIONS_MODES.STALE;
        emit({
          model,
          sourceMode: mode,
          status: isStale ? PROVIDER_STATUSES.STALE : PROVIDER_STATUSES.READY,
          loading: false,
          connectionState: isStale ? 'stale' : mode,
          freshness: model.meta.freshnessStatus,
          lastSuccessfulRefreshAt: isoNow(now),
          lastKnownGood,
          refreshStatus: 'idle',
          error: null,
          failureCount,
          backoffMs,
        });
        return model;
      } catch (rawError) {
        if (sequence < appliedSequence) return state.model;
        if (currentController.signal.aborted && (supersede || !active)) return state.model;

        appliedSequence = sequence;
        failureCount += 1;
        backoffMs = Math.min(
          Math.max(pollIntervalMs, 1) * (2 ** failureCount),
          maxBackoffMs,
        );
        const error = normalizeError(rawError);
        const hasLastKnownGood = Boolean(lastKnownGood);
        const model = hasLastKnownGood
          ? staleLastKnownGood(lastKnownGood)
          : emptyOfflineModel(now);
        emit({
          model,
          sourceMode: hasLastKnownGood ? OPERATIONS_MODES.STALE : OPERATIONS_MODES.OFFLINE,
          status: hasLastKnownGood ? PROVIDER_STATUSES.STALE : PROVIDER_STATUSES.OFFLINE,
          loading: false,
          connectionState: hasLastKnownGood ? 'stale' : 'offline',
          freshness: model.meta.freshnessStatus,
          lastKnownGood,
          refreshStatus: 'failed',
          error,
          failureCount,
          backoffMs,
        });
        throw error;
      } finally {
        if (inFlight === request) inFlight = null;
        if (controller === currentController) controller = null;
        if (active) scheduleNext();
      }
    })();
    inFlight = request;
    return request;
  }

  const handleVisibility = () => {
    if (active && !documentRef?.hidden && mode === OPERATIONS_MODES.LIVE) {
      refresh().catch(() => {});
    }
  };

  function start() {
    if (active) return inFlight || Promise.resolve(state.model);
    active = true;
    documentRef?.addEventListener?.('visibilitychange', handleVisibility);
    if (mode === OPERATIONS_MODES.OFFLINE) {
      emit({ loading: false, status: PROVIDER_STATUSES.OFFLINE });
      return Promise.resolve(state.model);
    }
    return refresh().catch(() => state.model);
  }

  function stop() {
    active = false;
    cancelTimer();
    documentRef?.removeEventListener?.('visibilitychange', handleVisibility);
    controller?.abort();
    controller = null;
    inFlight = null;
  }

  return Object.freeze({
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start,
    stop,
    refresh,
  });
}
