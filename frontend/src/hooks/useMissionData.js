/**
 * useMissionData — fetches and normalizes all real backend data for Mission Control.
 * Polls /api/hq/snapshot + /api/teams every 8 seconds.
 * Zero mocked values — if data is unavailable it is absent, not fabricated.
 */
import { useState, useEffect, useCallback, useRef } from 'react';

const API = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const POLL = 8000;

export function useMissionData() {
  const [snapshot, setSnapshot] = useState(null);
  const [teams,    setTeams]    = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState(null);
  const timer = useRef(null);

  const fetch_ = (url) => fetch(url).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); });

  const refresh = useCallback(async () => {
    try {
      const [snap, tm] = await Promise.all([
        fetch_(`${API}/api/hq/snapshot`),
        fetch_(`${API}/api/teams`),
      ]);
      setSnapshot(snap);
      setTeams(tm);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const handle = document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refresh();
    });
    timer.current = setInterval(() => { if (!document.hidden) refresh(); }, POLL);
    return () => {
      clearInterval(timer.current);
      document.removeEventListener('visibilitychange', handle);
    };
  }, [refresh]);

  // Derived convenience values
  const primaryAgents  = (snapshot?.agents  || []).filter(a => a._is_primary !== false && !a.profile_id.startsWith('pfwks-'));
  const ssgTeam        = teams?.teams?.find(t => t.id === 'ssg-classes-team' || t.id === 'ssg-classes-seo-blog');
  const pfwTeam        = teams?.teams?.find(t => t.id === 'pfw-content-publishing');
  const summary        = snapshot?.summary  || {};
  const approvals      = snapshot?.approvals?.approvals || [];
  const outputs        = snapshot?.outputs  || [];
  const activity       = snapshot?.activity || [];
  const cronJobs       = snapshot?.cron_jobs || [];
  const dataHealth     = snapshot?.data_source_health || {};

  return { snapshot, teams, loading, error, refresh, primaryAgents, ssgTeam, pfwTeam, summary, approvals, outputs, activity, cronJobs, dataHealth };
}
