import { createContext, createElement, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';

import { operationsApi } from '../api/operationsApi.js';
import { OPERATIONS_MODES } from '../domain/contracts.js';
import { DEMO_OPERATIONAL_SNAPSHOT } from '../fixtures/demoOperationalSnapshot.js';
import { createOperationsStore } from './operationsStore.js';

const OperationsContext = createContext(null);

export function OperationsProvider({
  children,
  api = operationsApi,
  mode = OPERATIONS_MODES.LIVE,
  demoSnapshot = DEMO_OPERATIONAL_SNAPSHOT,
  pollIntervalMs,
  maxBackoffMs,
}) {
  const store = useMemo(() => createOperationsStore({
    api,
    mode,
    demoSnapshot,
    pollIntervalMs,
    maxBackoffMs,
  }), [api, mode, demoSnapshot, pollIntervalMs, maxBackoffMs]);

  useEffect(() => {
    store.start();
    return () => store.stop();
  }, [store]);

  const snapshot = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const value = useMemo(() => Object.freeze({
    ...snapshot,
    refresh: store.refresh,
  }), [snapshot, store]);

  return createElement(OperationsContext.Provider, { value }, children);
}

export function useOperations() {
  const value = useContext(OperationsContext);
  if (!value) throw new Error('useOperations must be used inside OperationsProvider');
  return value;
}

export function useOperationsSelector(selector) {
  if (typeof selector !== 'function') {
    throw new TypeError('useOperationsSelector requires a selector function');
  }
  const { model } = useOperations();
  return useMemo(() => selector(model), [model, selector]);
}
