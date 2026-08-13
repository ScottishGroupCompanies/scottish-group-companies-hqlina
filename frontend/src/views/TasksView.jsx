import { useMemo, useState } from 'react';
import EmptyState from '../components/EmptyState.jsx';
import { useOperationsSelector } from '../app/OperationsProvider.js';
import { buildOperationsScreenModel, CANONICAL_CONTROL_ENABLED, filterTasks, normalizedStatus } from './operationsScreenModels.js';

const COLUMNS = ['pending', 'working', 'needs_approval', 'blocked', 'completed', 'failed'];

export default function TasksView({ companyFilter = '' }) {
  const screen = useOperationsSelector(buildOperationsScreenModel);
  const [teamId, setTeamId] = useState('');
  const [status, setStatus] = useState('');
  const companyId = companyFilter === 'ssg-classes' ? 'ssg' : companyFilter;
  const tasks = useMemo(() => filterTasks(screen.tasks, { companyId, teamId, status }), [screen.tasks, companyId, teamId, status]);
  const teams = new Map([...screen.officialTeams, ...screen.compatibilityTeams].map(team => [team.id, team]));
  const agents = new Map(screen.agents.map(agent => [agent.id, agent]));
  if (!screen.available) return <div className="ops-page"><header className="section-head"><div><h2>Tasks</h2><p>Canonical task state</p></div><button disabled title="Control plane not configured">Assign Task</button></header><EmptyState title="Task telemetry unavailable" sub="No legacy task records are substituted while offline." /></div>;
  return <div className="ops-page"><header className="section-head"><div><h2>Tasks</h2><p>{tasks.length} canonical tasks in scope</p></div><button disabled={!CANONICAL_CONTROL_ENABLED} title="Control plane not configured">Assign Task · unavailable</button></header><div className="canonical-filter-bar"><select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{COLUMNS.map(item => <option value={item} key={item}>{item.replace('_', ' ')}</option>)}</select><select value={teamId} onChange={event => setTeamId(event.target.value)}><option value="">All teams</option>{[...screen.officialTeams, ...screen.compatibilityTeams].map(team => <option value={team.id} key={team.id}>{team.displayName}{team.operationalScopeId ? ' (compatibility)' : ''}</option>)}</select></div><div className="canonical-task-grid">{COLUMNS.map(column => { const rows = tasks.filter(task => normalizedStatus(task.status) === column); return <section key={column}><header><strong>{column.replace('_', ' ')}</strong><span>{rows.length}</span></header>{rows.map(task => <article key={task.id}><strong>{task.title}</strong><span>{agents.get(task.assigneeAgentId)?.displayName || 'Assignee unresolved'}</span><small>{teams.get(task.teamId)?.displayName || 'Team unresolved'}</small></article>)}{!rows.length && <div className="canonical-column-empty">No observed records</div>}</section>; })}</div></div>;
}
