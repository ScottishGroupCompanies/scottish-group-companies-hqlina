/**
 * useHQData — single hook that the modernized shell uses.
 * Polls the canonical FastAPI backend every 8s, exposes a stable shape,
 * and surfaces a connection status.
 */
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Api } from '../lib/api.js';

const POLL_MS = 8000;

function isOk(...vals) {
  return vals.some(v => v !== null && v !== undefined);
}

export function useHQData({ enabled = true } = {}) {
  const [agents,     setAgents]     = useState([]);
  const [tasks,      setTasks]      = useState([]);
  const [activity,   setActivity]   = useState([]);
  const [approvals,  setApprovals]  = useState({ approvals: [], superseded: [], db_available: true });
  const [metrics,    setMetrics]    = useState(null);
  const [automation, setAutomation] = useState(null);
  const [companies,  setCompanies]  = useState([]);
  const [aiTasks,    setAiTasks]    = useState(null);
  const [cronHealth, setCronHealth] = useState(null);
  const [outputs,    setOutputs]    = useState([]);
  const [usage,      setUsage]      = useState(null);
  const [tasksByDay, setTasksByDay] = useState(null);
  const [dbAvailable,setDbAvailable]= useState(true);
  const [apiOnline,  setApiOnline]  = useState(true);
  const [lastPoll,   setLastPoll]   = useState(null);
  const [isLoading,  setIsLoading  ] = useState(true);
  const [freshnessStatus, setFreshnessStatus] = useState('UNAVAILABLE');
  const [snapshotGeneratedAt, setSnapshotGeneratedAt] = useState(null);
  const [usageLedger, setUsageLedger] = useState([]);

  const timerRef = useRef(null);

  const poll = useCallback(async () => {
    const [a, t, ev, ap, mt, au, co, ai, ch, ot, tbd, overview, ledger] = await Promise.all([
      Api.agents(),
      Api.tasks({ limit: 200 }),
      Api.activity({ limit: 100 }),
      Api.approvals(),
      Api.metrics(),
      Api.automations(),
      Api.companies(),
      Api.aiTasks(),
      Api.cronHealth(),
      Api.outputs({ limit: 50 }),
      Api.tasksByDay(14),
      Api.overview(),
      Api.openrouterLedger(500),
    ]);

    setApiOnline(isOk(a, t));
    if (overview) {
      setFreshnessStatus(overview.freshnessStatus || 'UNAVAILABLE');
      setSnapshotGeneratedAt(overview.generatedAt || null);
      setApiOnline(true);
    }
    if (a?.agents) setAgents(a.agents);
    if (t?.tasks)  {
      setTasks(t.tasks);
      setDbAvailable(t.db_available !== false);
    }
    if (ev?.events) setActivity(ev.events);
    if (ap)         setApprovals(ap);
    if (mt)         setMetrics(mt);
    if (au)         setAutomation(au);
    if (co?.companies) setCompanies(co.companies);
    if (ai)         setAiTasks(ai);
    if (ch)         setCronHealth(ch);
    if (ot?.outputs) setOutputs(ot.outputs);
    if (tbd?.by_day) setTasksByDay(tbd);
    if (ledger?.rows) setUsageLedger(ledger.rows);

    // Real usage data (parsed from agent.log)
    try {
      const usage = await Api.usageReal(7);
      if (usage && usage.available) setUsage(usage);
    } catch (_) {}

    setLastPoll(new Date());
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    poll();
    timerRef.current = setInterval(poll, POLL_MS);
    return () => clearInterval(timerRef.current);
  }, [enabled, poll]);

  const refresh = useCallback(() => { if (enabled) poll(); }, [enabled, poll]);

  /* Derived values */
  const summary = useMemo(() => {
    const total = agents.length;
    const working = agents.filter(a => a.current_status === 'WORKING').length;
    const needsApproval = agents.filter(a => a.current_status === 'KAREL_APPROVAL' || a.current_status === 'NEEDS_APPROVAL').length;
    const blocked = agents.filter(a => a.current_status === 'BLOCKED').length;
    const failed  = agents.filter(a => a.current_status === 'FAILED').length;
    return { total, working, needsApproval, blocked, failed };
  }, [agents]);

  return {
    agents, tasks, activity, approvals, metrics, automation, companies,
    aiTasks, cronHealth, outputs, usage, usageLedger, tasksByDay, dbAvailable, apiOnline,
    lastPoll, isLoading, refresh, summary, freshnessStatus, snapshotGeneratedAt,
  };
}
