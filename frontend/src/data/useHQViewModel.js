/**
 * useHQViewModel.js — Phase G centralized data hook.
 *
 * Single poller for the entire application. Components consume the
 * normalized HQViewModel — they never call fetch directly.
 *
 * Modes:
 *   'live'  — polls real backend; falls through to offline on failure
 *   'demo'  — uses DemoHQDataSource; never contacts backend
 *
 * connStatus values:
 *   'live'     — last poll succeeded, data is fresh
 *   'updating' — poll in flight
 *   'stale'    — last poll failed, showing previous snapshot (with timestamp)
 *   'offline'  — no successful poll ever completed
 *   'demo'     — demo mode active
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { LiveHQDataSource, DemoHQDataSource } from './hqDataSource.js';

const POLL_MS     = 12_000;   // 12s between polls
const BACKOFF_MAX = 60_000;   // cap retry at 60s

const INITIAL_MODE = import.meta.env.VITE_HQ_MODE === 'demo' ? 'demo' : 'live';

export function useHQViewModel({ demoStep = -1, demoState = null } = {}) {
  const [mode,       setMode]       = useState(INITIAL_MODE);
  const [viewModel,  setViewModel]  = useState(null);
  const [connStatus, setConnStatus] = useState(mode === 'demo' ? 'demo' : 'offline');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [error,      setError]      = useState(null);

  const backoffRef  = useRef(POLL_MS);
  const timerRef    = useRef(null);
  const sourceRef   = useRef(null);
  const mountedRef  = useRef(true);

  // ── Poll once ────────────────────────────────────────────────────────────
  const poll = useCallback(async (currentMode, currentDemoState) => {
    if (!mountedRef.current) return;
    sourceRef.current?.cancel();

    const source = currentMode === 'demo'
      ? new DemoHQDataSource(currentDemoState)
      : new LiveHQDataSource();
    sourceRef.current = source;

    if (currentMode === 'live') {
      setConnStatus(prev => prev === 'offline' ? 'offline' : 'updating');
    }

    try {
      const vm = await source.load();
      if (!mountedRef.current || !vm) return;
      setViewModel(vm);
      setConnStatus(currentMode === 'demo' ? 'demo' : 'live');
      setLastUpdated(new Date().toISOString());
      setError(null);
      backoffRef.current = POLL_MS;  // reset backoff on success
    } catch (e) {
      if (!mountedRef.current) return;
      setConnStatus(prev => prev === 'live' || prev === 'updating' ? 'stale' : 'offline');
      setError(e.message);
      // Exponential backoff (only for live mode)
      backoffRef.current = Math.min(backoffRef.current * 2, BACKOFF_MAX);
    }
  }, []);

  // ── Schedule repeating polls ─────────────────────────────────────────────
  const schedulePoll = useCallback((currentMode, currentDemoState) => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (document.hidden) {
        // Skip poll when tab hidden; reschedule for when it becomes visible
        schedulePoll(currentMode, currentDemoState);
        return;
      }
      poll(currentMode, currentDemoState).then(() => {
        if (mountedRef.current && currentMode === 'live') {
          schedulePoll(currentMode, currentDemoState);
        }
      });
    }, backoffRef.current);
  }, [poll]);

  // ── Initial load + re-poll when mode or demoState changes ────────────────
  useEffect(() => {
    mountedRef.current = true;
    backoffRef.current = POLL_MS;
    clearTimeout(timerRef.current);
    const ds = demoState;
    poll(mode, ds).then(() => {
      if (mountedRef.current && mode === 'live') schedulePoll(mode, ds);
    });
    return () => {
      mountedRef.current = false;
      clearTimeout(timerRef.current);
      sourceRef.current?.cancel();
    };
  }, [mode, demoState, poll, schedulePoll]);

  // ── Pause polling when tab hidden, resume on visibility ──────────────────
  useEffect(() => {
    const handleVisibility = () => {
      if (!document.hidden && mode === 'live') {
        clearTimeout(timerRef.current);
        poll(mode, demoState).then(() => {
          if (mountedRef.current) schedulePoll(mode, demoState);
        });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [mode, demoState, poll, schedulePoll]);

  // ── Manual refresh ───────────────────────────────────────────────────────
  const refresh = useCallback(() => {
    clearTimeout(timerRef.current);
    backoffRef.current = POLL_MS;
    poll(mode, demoState).then(() => {
      if (mountedRef.current && mode === 'live') schedulePoll(mode, demoState);
    });
  }, [mode, demoState, poll, schedulePoll]);

  return {
    viewModel,
    mode,
    setMode,      // 'live' | 'demo' — explicit, never silently switched
    connStatus,
    lastUpdated,
    error,
    refresh,
    isLoading: viewModel === null,
  };
}
