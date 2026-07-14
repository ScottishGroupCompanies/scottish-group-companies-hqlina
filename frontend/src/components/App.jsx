/** V2 App Shell */
import { useState, useEffect } from 'react';
import '../styles.css';
import { useOfficeData } from '../hooks/useOfficeData.js';
import { OfficeCanvas } from './OfficeCanvas.jsx';
import { ActivityFeed, ApprovalPanel, AutomationPanel, TasksPanel } from './Panels.jsx';
import { AgentsPanel, AgentDetailModal } from './AgentsPanel.jsx';
import { AutomationsPanel } from './AutomationsPanel.jsx';
import { AITasksPanel } from './AITasksPanel.jsx';
import { CompanyBrain } from './CompanyBrain/index.jsx';

const COMPANY_FILTERS = [
  { label:'All',       value:null },
  { label:'SGC',       value:'Scottish Group Companies' },
  { label:'Stained Glass', value:'Scottish Stained Glass' },
  { label:'Window Film',   value:'Scottish Window Tinting' },
  { label:'Home Improvements', value:'Scottish Home Improvements' },
  { label:'Picture Framing',   value:'Picture Framing Workshop' },
  { label:'Shared',    value:'Shared' },
];
const STATUS_FILTERS = [
  {label:'All',value:null},{label:'Working',value:'WORKING'},
  {label:'Blocked',value:'BLOCKED'},{label:'Idle',value:'IDLE'},{label:'Done',value:'COMPLETED'},
];

const TABS = [
  {id:'activity',label:'Activity'},
  {id:'agents',  label:'Agents'},
  {id:'tasks',   label:'Tasks'},
  {id:'approvals',label:'Approvals'},
  {id:'brain',   label:'Company Brain'},
  {id:'automation',label:'Blog'},
  {id:'automations',label:'Automations'},
  {id:'ai',     label:'AI Tasks'},
];

function Clock(){
  const [now,setNow]=useState(new Date());
  useEffect(()=>{const t=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(t)},[]);
  return <span className="tb-clock">
    {now.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}
    {' · '}{now.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}
  </span>;
}

function MetricsBar({metrics}){
  const m = metrics||{};
  const v = (val,cls='')=>(
    val==null ? <span className="metric-val gray">—</span>
              : <span className={`metric-val ${cls}`}>{val}</span>
  );
  return (
    <div className="metrics">
      {[[v(m.active_agents,'green'),'Active'],
        [v(m.tasks_completed_today,'blue'),'Done Today'],
        [v(m.pending_approvals, m.pending_approvals>0?'yellow':''),'Approval'],
        [v(m.blocked_tasks, m.blocked_tasks>0?'yellow':''),'Blocked'],
        [v(m.failed_tasks, m.failed_tasks>0?'red':''),'Failed'],
      ].map(([val,lbl],i)=>(
        <div key={i} className="metric">
          {val}
          <div className="metric-lbl">{lbl}</div>
        </div>
      ))}
    </div>
  );
}

export function App(){
  const {
    agents,tasks,activity,approvals,metrics,automation,
    dbAvailable,apiOnline,lastPoll,isLoading,refresh,
  } = useOfficeData();

  const [theme,setTheme]         = useState('dark');
  const [activeTab,setTab]       = useState('activity');
  const [panelOpen,setPanelOpen] = useState(true);
  const [company,setCompany]     = useState(null);
  const [statusF,setStatusF]     = useState(null);
  const [showFilters,setShowFilters]=useState(false);
  const [modalAgent,setModalAgent] = useState(null);

  useEffect(()=>{document.documentElement.setAttribute('data-theme',theme)},[theme]);

  const pendingCount = (approvals?.approvals||[]).length;

  const handleSelect = (agent)=>{
    setModalAgent(agent);
  };

  const filteredAgents = agents.filter(a=>{
    if(company && !a.brand?.includes(company) && !a.division?.includes(company)) return false;
    if(statusF && a.current_status!==statusF) return false;
    return true;
  });

  return (
    <div className="app">
      {/* Topbar */}
      <div className="topbar">
        <div className="tb-logo">
          <svg width="24" height="24" viewBox="0 0 8 8" style={{imageRendering:'pixelated'}}>
            <rect width="8" height="8" rx="2" fill="#0f1a10"/>
            <rect x="1" y="1" width="2" height="2" fill="#2E6B30"/>
            <rect x="4" y="1" width="2" height="2" fill="#2E6B30"/>
            <rect x="1" y="4" width="2" height="2" fill="#B8824A"/>
            <rect x="4" y="4" width="2" height="2" fill="#2E6B30"/>
            <rect x="1" y="7" width="2" height="1" fill="#2E6B30"/>
            <rect x="4" y="7" width="2" height="1" fill="#B8824A"/>
          </svg>
          Scottish Group Companies HQ
          <span className="tb-badge">LIVE</span>
        </div>

        <div className="tb-sep"/>

        {/* Connection */}
        <div className="tb-stat">
          <div className={`tb-dot ${apiOnline?'green':'red'}`}/>
          <span>{apiOnline?'Connected':'Offline'}</span>
        </div>

        {/* Active agents */}
        <div className="tb-stat">
          <div className={`tb-dot ${(metrics?.active_agents||0)>0?'blue':''}`} style={{background:metrics?.active_agents>0?'#3b82f6':'#3d4a5c'}}/>
          <strong>{metrics?.active_agents??'—'}</strong><span>active</span>
        </div>

        {/* Approvals bell */}
        {pendingCount>0 && (
          <div className="tb-stat" style={{cursor:'pointer',color:'#fb923c'}}
            onClick={()=>{setTab('approvals');if(!panelOpen)setPanelOpen(true)}}>
            <div className="tb-dot yellow"/>
            <strong>{pendingCount}</strong><span>approval{pendingCount>1?'s':''}</span>
          </div>
        )}

        <div className="tb-sep"/>

        {/* Filters toggle */}
        <button className={`tb-btn ${showFilters?'active':''}`}
          onClick={()=>setShowFilters(f=>!f)} title="Filters">⚙</button>

        <div className="tb-right">
          <Clock/>
          <button className="tb-btn" onClick={refresh} title="Refresh">↻</button>
          <button className="tb-btn"
            onClick={()=>setTheme(t=>t==='dark'?'light':'dark')}
            title="Toggle theme">
            {theme==='dark'?'☀️':'🌙'}
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="main">
        {/* Office + controls */}
        <div style={{flex:1,position:'relative',display:'flex',flexDirection:'column',overflow:'hidden',minHeight:0}}>
          {/* Filter bar */}
          {showFilters && (
            <div className="filter-bar" style={{position:'relative',top:'auto',left:'auto',margin:'6px 8px',alignSelf:'flex-start'}}>
              {COMPANY_FILTERS.map(f=>(
                <button key={f.label} className={`filter-chip ${company===f.value?'active':''}`}
                  onClick={()=>setCompany(f.value)}>{f.label}</button>
              ))}
              <div className="filter-div"/>
              {STATUS_FILTERS.map(f=>(
                <button key={f.label} className={`filter-chip ${statusF===f.value?'active':''}`}
                  onClick={()=>setStatusF(f.value)}>{f.label}</button>
              ))}
            </div>
          )}

          {/* Canvas */}
          <div style={{flex:1,display:'flex',flexDirection:'column',position:'relative',minHeight:0}}>
            {isLoading ? (
              <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100%',
                flexDirection:'column',gap:12}}>
                <div className="spin"/>
                <div style={{fontSize:'.8rem',color:'var(--txt-muted)'}}>Loading Scottish Group HQ…</div>
              </div>
            ) : (
              <OfficeCanvas
                agents={filteredAgents}
                selectedAgent={modalAgent}
                onSelectAgent={handleSelect}
                filterStatus={statusF}
              />
            )}

            {lastPoll && (
              <div style={{position:'absolute',bottom:48,left:8,fontSize:'.58rem',color:'rgba(100,120,160,.35)'}}>
                Updated {lastPoll.toLocaleTimeString()}
              </div>
            )}
          </div>

          <MetricsBar metrics={metrics}/>
        </div>

        {/* Collapsible side panel */}
        <div style={{position:'relative',display:'flex'}}>
          {/* Toggle button */}
          <button
            className={`panel-toggle ${panelOpen?'':'collapsed'}`}
            style={{position:'relative',right:'auto',top:'auto',transform:'none',
              alignSelf:'center',flexShrink:0}}
            onClick={()=>setPanelOpen(o=>!o)}
          >
            {panelOpen?'›':'‹'}
          </button>

          <div className={`panel ${panelOpen?'':'collapsed'}`}>
            {panelOpen && (
              <>
                <div className="panel-tabs">
                  {TABS.map(t=>(
                    <button key={t.id} className={`ptab ${activeTab===t.id?'active':''}`}
                      onClick={()=>setTab(t.id)}>
                      {t.id==='approvals' && pendingCount>0 ? `${t.label}(${pendingCount})` : t.label}
                    </button>
                  ))}
                </div>
                <div className="panel-body">
                  {activeTab==='activity'   && <ActivityFeed events={activity} dbAvailable={dbAvailable} isLoading={isLoading}/>}
                  {activeTab==='agents'     && <AgentsPanel agents={filteredAgents} onSelect={setModalAgent}/>}
                  {activeTab==='tasks'      && <TasksPanel tasks={tasks} dbAvailable={dbAvailable}/>}
                  {activeTab==='approvals'  && <ApprovalPanel approvals={approvals?.approvals||[]} superseded={approvals?.superseded||[]} dbAvailable={dbAvailable}/>}
                  {activeTab==='brain' && <CompanyBrain/>}
                  {activeTab==='automation' && <AutomationPanel automation={automation}/>}
                  {activeTab==='automations' && <AutomationsPanel/>}
                  {activeTab==='ai' && <AITasksPanel/>}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Global agent detail modal (opens from canvas OR agents list) */}
      {modalAgent && (
        <AgentDetailModal agent={modalAgent} onClose={()=>setModalAgent(null)}/>
      )}
    </div>
  );
}
