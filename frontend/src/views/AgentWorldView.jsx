import { useMemo, useState } from 'react';

import AgentWorldScene from '../agentWorld/AgentWorldScene.jsx';
import { AGENT_WORLD_STATES, createAgentWorldModel, selectAgentWorldAgents } from '../agentWorld/agentWorldModel.js';
import { useOperations } from '../app/OperationsProvider.js';

const STATUS_FILTERS = Object.freeze([['all','All'],[AGENT_WORLD_STATES.WORKING,'Working'],[AGENT_WORLD_STATES.IDLE,'Idle'],[AGENT_WORLD_STATES.WAITING_APPROVAL,'Waiting'],[AGENT_WORLD_STATES.BLOCKED,'Blocked'],[AGENT_WORLD_STATES.FAILED,'Failed']]);
const formatCost = value => Number.isFinite(value) ? `$${value.toFixed(4)}` : 'Unavailable';
function formatTime(value) { if (!value) return 'Unavailable'; const date=new Date(value); return Number.isNaN(date.getTime())?'Unavailable':date.toLocaleString(); }

function ModeNotice({ mode, error, isLastKnownGood }) {
  if (mode === 'live') return null;
  const copy={ stale:isLastKnownGood?'Refresh unavailable — last-known-good operations remain in place.':'Snapshot is stale.', demo:'Demo world — no live company activity is shown.', offline:'Architecture preview — no operational records are available.' }[mode] || 'Source unavailable.';
  return <div className={`agent-world-notice agent-world-notice--${mode}`} role="status"><strong>{mode}</strong><span>{copy}</span>{error?.message&&<small>{error.message}</small>}</div>;
}

function AgentDetail({ agent, onClose, onNavigate }) {
  if (!agent) return null;
  return <aside className="agent-world-detail" aria-label={`${agent.displayName} details`}>
    <header><div><span>{agent.state.replaceAll('_',' ')}</span><h3>{agent.displayName}</h3><p>{agent.kind.replaceAll('_',' ')}</p></div><button type="button" onClick={onClose} aria-label="Close agent details">×</button></header>
    <dl>
      <div><dt>Company</dt><dd>{agent.companyName||(agent.compatibility?'PFW incubating scope':'Shared SGC operations')}</dd></div>
      <div><dt>Team</dt><dd>{agent.teamName||'Unresolved'}</dd></div>
      <div><dt>Current task</dt><dd>{agent.task?.title||'Unavailable'}</dd></div>
      <div><dt>Approval</dt><dd>{agent.approval?.status||'None pending'}</dd></div>
      <div><dt>Attributed cost</dt><dd>{formatCost(agent.cost.actualCostUsd)}</dd></div>
      <div><dt>Last activity</dt><dd>{agent.lastActivity?.message||'Unavailable'}<small>{formatTime(agent.lastActivity?.occurredAt)}</small></dd></div>
    </dl>
    {agent.unresolvedOwnership&&<p className="agent-world-detail__warning">Ownership is unresolved. No fallback company was inferred.</p>}
    <footer><button type="button" onClick={()=>onNavigate('agents')}>Agents</button><button type="button" onClick={()=>onNavigate('tasks')}>Tasks</button><button type="button" onClick={()=>onNavigate('models')}>Costs</button></footer>
  </aside>;
}

export default function AgentWorldView({ onNavigate }) {
  const { model:operations,error,refresh,refreshStatus }=useOperations();
  const world=useMemo(()=>createAgentWorldModel(operations),[operations]);
  const [companyId,setCompanyId]=useState('all');
  const [status,setStatus]=useState('all');
  const [showCompatibility,setShowCompatibility]=useState(false);
  const [selectedAgentId,setSelectedAgentId]=useState(null);
  const [focusZoneId,setFocusZoneId]=useState(null);
  const [attentionOnly,setAttentionOnly]=useState(false);
  const agents=useMemo(()=>selectAgentWorldAgents(world,{companyId,status,showCompatibility}),[world,companyId,status,showCompatibility]);
  const selectedAgent=world.agents.find(agent=>agent.id===selectedAgentId)||null;
  const architectureReview=typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('worldReview')==='architecture';
  const chooseCompany=id=>{ setCompanyId(id); setFocusZoneId(id==='all'?null:id); };

  return <div className="agent-world-page">
    <section className="agent-world-stage" aria-label="Agent World spatial scene">
      <AgentWorldScene model={world} agents={agents} selectedAgentId={selectedAgentId} focusZoneId={focusZoneId} attentionOnly={attentionOnly} showCompatibility={showCompatibility} onSelectAgent={setSelectedAgentId} onFocusZone={setFocusZoneId} />
      {!architectureReview&&<header className="agent-world-hud">
        <div className="agent-world-title"><span>Spatial operations</span><h2>Agent World</h2></div>
        <div className="agent-world-summary" aria-label="Agent World summary">
          <div><strong>{world.summary.workingCount??'—'}</strong><span>Working</span></div><div><strong>{world.summary.waitingApprovalCount??'—'}</strong><span>Waiting</span></div><div><strong>{world.summary.attentionCount??'—'}</strong><span>Attention</span></div>
          <button type="button" onClick={refresh} disabled={refreshStatus==='refreshing'}>{refreshStatus==='refreshing'?'Refreshing':'Refresh'}</button>
        </div>
      </header>}
      {!architectureReview&&<div className="agent-world-controls" aria-label="Agent World filters">
        <div className="agent-world-filter-group"><span>Company</span>{[['all','All official'],...world.officialCompanies.map(company=>[company.id,company.shortCode])].map(([id,label])=><button key={id} type="button" className={companyId===id?'is-selected':''} onClick={()=>chooseCompany(id)}>{label}</button>)}</div>
        <div className="agent-world-filter-group"><span>State</span>{STATUS_FILTERS.map(([id,label])=><button key={id} type="button" className={status===id?'is-selected':''} onClick={()=>setStatus(id)}>{label}</button>)}</div>
        <button type="button" className={attentionOnly?'agent-world-attention is-selected':'agent-world-attention'} onClick={()=>setAttentionOnly(value=>!value)}>Needs attention</button>
        <label className="agent-world-compatibility-toggle"><input type="checkbox" checked={showCompatibility} onChange={event=>setShowCompatibility(event.target.checked)} />PFW Lab</label>
      </div>}
      {!architectureReview&&<ModeNotice mode={world.meta.mode} error={error} isLastKnownGood={world.meta.isLastKnownGood} />}
      {!world.meta.available&&<div className="agent-world-offline"><strong>Operations offline</strong><span>No agents, tasks, costs, or activity have been fabricated.</span></div>}
      {world.meta.available&&agents.length===0&&<div className="agent-world-empty">No executable agents match these filters.</div>}
      <AgentDetail agent={selectedAgent} onClose={()=>setSelectedAgentId(null)} onNavigate={onNavigate} />
      {!architectureReview&&<div className="agent-world-legend" aria-label="Agent status legend">{STATUS_FILTERS.slice(1).map(([id,label])=><span key={id} className={`agent-world-legend__${id}`}><i />{label}</span>)}<small>Snapshot {formatTime(world.meta.generatedAt)}</small></div>}
    </section>
  </div>;
}
