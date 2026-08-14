import { useMemo, useState } from 'react';
import EmptyState from '../components/EmptyState.jsx';
import { useOperationsSelector } from '../app/OperationsProvider.js';
import { buildOperationsScreenModel, normalizedStatus } from './operationsScreenModels.js';

const STATUS_TABS = ['all', 'working', 'idle', 'scheduled', 'waiting_approval', 'blocked', 'failed'];

function AgentRow({ agent, team, company, onSelect, compatibility = false }) {
  return <button type="button" className="canonical-agent-row" onClick={() => onSelect?.(agent)}><span className="cc-avatar">{agent.displayName.slice(0, 1)}</span><span><strong>{agent.displayName}</strong><small>{team?.displayName || 'Team unresolved'} · {company?.displayName || (compatibility ? 'PFW compatibility scope' : 'Owner unresolved')}</small></span><span className={`cc-status cc-status--${['blocked','failed','error'].includes(normalizedStatus(agent.status)) ? 'danger' : normalizedStatus(agent.status) === 'working' ? 'working' : 'idle'}`}><i />{agent.status}</span></button>;
}

export default function AgentsView({ onSelect, companyFilter = '' }) {
  const screen = useOperationsSelector(buildOperationsScreenModel);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const companyId = companyFilter === 'ssg-classes' ? 'ssg' : companyFilter;
  const teams = new Map([...screen.officialTeams, ...screen.compatibilityTeams].map(team => [team.id, team]));
  const companies = new Map(screen.officialCompanies.map(company => [company.id, company]));
  const filter = agents => agents.filter(agent => (!companyId || agent.companyId === companyId)
    && (status === 'all' || normalizedStatus(agent.status) === status)
    && (!search || `${agent.displayName} ${agent.id} ${agent.teamId}`.toLowerCase().includes(search.toLowerCase())));
  const official = useMemo(() => filter(screen.officialAgents), [screen, companyId, status, search]);
  const compatibility = useMemo(() => filter(screen.compatibilityAgents), [screen, companyId, status, search]);

  if (!screen.available) return <div className="ops-page"><header className="section-head"><div><h2>Agents</h2><p>Canonical agent registry and runtime state</p></div><span className="auto-pill">OFFLINE</span></header><EmptyState title="Agent telemetry unavailable" sub="Legacy agent counts are not shown while the canonical source is offline." /></div>;
  return <div className="ops-page"><header className="section-head"><div><h2>Agents</h2><p>{screen.mode === 'stale' ? 'Last-known-good canonical agent state' : 'Canonical executable agents and workers'}</p></div><span className={`auto-pill ${screen.mode === 'live' ? 'auto-pill--live' : ''}`}>{screen.mode.toUpperCase()}</span></header><div className="canonical-filter-bar"><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search canonical agents" />{STATUS_TABS.map(item => <button type="button" className={status === item ? 'is-selected' : ''} onClick={() => setStatus(item)} key={item}>{item.replace('_', ' ')}</button>)}</div><section><div className="ops-team-section-head"><div><span>Official operations</span><h3>Executable SGC agents</h3></div><small>{official.length} observed records</small></div>{official.length ? <div className="canonical-agent-list">{official.map(agent => <AgentRow key={agent.id} agent={agent} team={teams.get(agent.teamId)} company={companies.get(agent.companyId)} onSelect={onSelect} />)}</div> : <EmptyState title="No observed official agents" sub="Registry definitions are not presented as live runtime agents." />}</section>{screen.compatibilityAgents.length > 0 && <section className="ops-compatibility-wrap"><div className="ops-team-section-head"><div><span>Compatibility agents</span><h3>Picture Framing Workshop</h3></div><small>Excluded from official totals.</small></div>{compatibility.length ? <div className="canonical-agent-list">{compatibility.map(agent => <AgentRow compatibility key={agent.id} agent={agent} team={teams.get(agent.teamId)} onSelect={onSelect} />)}</div> : <EmptyState title="No matching compatibility agents" />}</section>}</div>;
}
