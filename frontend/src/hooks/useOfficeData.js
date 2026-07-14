import { useState, useEffect, useCallback, useRef } from 'react';

const BASE = '/api';
const POLL_INTERVAL = 8000; // 8 seconds

async function safeFetch(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn(`[SGC HQ] Fetch failed: ${url}`, e.message);
    return null;
  }
}

export function useOfficeData() {
  const [agents, setAgents] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activity, setActivity] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [automation, setAutomation] = useState(null);
  const [dbAvailable, setDbAvailable] = useState(true);
  const [apiOnline, setApiOnline] = useState(true);
  const [lastPoll, setLastPoll] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const timerRef = useRef(null);

  const poll = useCallback(async () => {
    const [agentsData, tasksData, activityData, approvalsData, metricsData, automationData] =
      await Promise.all([
        safeFetch(`${BASE}/agents`),
        safeFetch(`${BASE}/tasks?limit=30`),
        safeFetch(`${BASE}/activity?limit=30`),
        safeFetch(`${BASE}/approvals`),
        safeFetch(`${BASE}/metrics`),
        safeFetch(`${BASE}/automations`),
      ]);

    const online = !!(agentsData || tasksData);
    setApiOnline(online);

    if (agentsData?.agents) setAgents(agentsData.agents);
    if (tasksData?.tasks) {
      setTasks(tasksData.tasks);
      setDbAvailable(tasksData.db_available !== false);
    }
    if (activityData?.events) setActivity(activityData.events);
    if (approvalsData?.approvals) setApprovals(approvalsData.approvals);
    if (metricsData) setMetrics(metricsData);
    if (automationData) setAutomation(automationData);

    setLastPoll(new Date());
    setIsLoading(false);
  }, []);

  useEffect(() => {
    poll();
    timerRef.current = setInterval(poll, POLL_INTERVAL);
    return () => clearInterval(timerRef.current);
  }, [poll]);

  return {
    agents, tasks, activity, approvals, metrics, automation,
    dbAvailable, apiOnline, lastPoll, isLoading,
    refresh: poll,
  };
}
