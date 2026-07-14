/** V2 Side Panels — Activity, Tasks, Approvals, Automations */
import { StatusBadge } from './AgentDetailPanel.jsx';

function rel(iso){
  if(!iso) return null;
  const d = Date.now()-new Date(iso).getTime();
  const m = Math.floor(d/60000);
  if(m<1) return 'just now';
  if(m<60) return `${m}m ago`;
  const h = Math.floor(m/60);
  if(h<24) return `${h}h ago`;
  return `${Math.floor(h/24)}d ago`;
}

const KIND_COLOR = {
  created:'#38bdf8',heartbeat:'#22c55e',blocked:'#f59e0b',
  commented:'#818cf8',completed:'#4ade80',failed:'#ef4444',
};

export function ActivityFeed({ events=[], dbAvailable=true, isLoading=false }){
  if(isLoading) return <div className="empty"><div className="spin"/></div>;
  if(!dbAvailable) return <div className="db-banner">⚡ Database temporarily unavailable.</div>;
  if(!events.length) return (
    <div className="empty">
      <div className="empty-icon">📡</div>
      <div className="empty-title">No activity yet</div>
      <div className="empty-sub">Events appear here as agents work on SGC tasks.</div>
    </div>
  );
  return (
    <div>
      {events.map((ev,i)=>(
        <div key={i} className="act-item">
          <div className="act-dot" style={{background:KIND_COLOR[ev.kind]||'#4a5568'}}/>
          <div>
            <div className="act-msg">{ev.message}</div>
            <div className="act-time">{rel(ev.created_at)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ApprovalPanel({ approvals=[], superseded=[], dbAvailable=true }){
  if(!dbAvailable) return <div className="db-banner">⚡ Database unavailable</div>;

  return (
    <div>
      {/* Genuine pending approvals */}
      {approvals.length===0 ? (
        <div className="empty">
          <div className="empty-icon">✅</div>
          <div className="empty-title">No pending approvals</div>
          <div className="empty-sub">All tasks are in progress, completed, or resolved.</div>
        </div>
      ) : approvals.map((ap,i)=>(
        <div key={i} className="app-card">
          <div className="app-title">🔔 {ap.task_title}</div>
          <div className="app-reason">{ap.reason_summary}</div>
          <div className="app-agent">
            From: <strong style={{color:'#fb923c'}}>{ap.assignee_name}</strong>
            {ap.blocked_at && <span style={{marginLeft:6,color:'rgba(150,100,50,.7)'}}>· {rel(ap.blocked_at)}</span>}
          </div>
        </div>
      ))}

      {/* Superseded — informational only */}
      {superseded.length>0 && (
        <>
          <div className="section-lbl" style={{marginTop:12}}>Resolved / Superseded</div>
          {superseded.map((ap,i)=>(
            <div key={i} style={{background:'var(--bg-card)',border:'1px solid var(--border)',
              borderRadius:6,padding:'8px 10px',margin:'5px 0',opacity:.6}}>
              <div style={{fontSize:'.72rem',fontWeight:600,color:'var(--txt-sec)'}}>
                ✓ {ap.task_title}
              </div>
              <div style={{fontSize:'.65rem',color:'var(--txt-muted)',marginTop:2}}>
                {ap.reason} · {rel(ap.blocked_at)}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export function AutomationPanel({ automation }){
  if(!automation?.blog_automation) return (
    <div className="empty">
      <div className="empty-icon">🤖</div>
      <div className="empty-title">No automation data</div>
    </div>
  );
  const { main_task, child_tasks, production_url, production_live,
          article_title, primary_keyword, source_status, source_published_at } = automation.blog_automation;


  return (
    <div>
      {/* Production status — prominent */}
      {production_url && (
        <div style={{
          background:'#0a180a',border:'1px solid #1a4a1a',
          borderRadius:8,padding:'10px 12px',marginBottom:10,
        }}>
          <div style={{fontSize:'.68rem',color:'#4ade80',fontWeight:700,marginBottom:4}}>
            {production_live ? '✅ LIVE IN PRODUCTION' : '⚪ NOT YET PUBLISHED'}
          </div>
          <div style={{fontSize:'.72rem',color:'var(--txt-sec)',marginBottom:4}}>
            {article_title}
          </div>
          {production_live && (
            <a href={production_url} target="_blank" rel="noreferrer"
              className="tc-link">
              🔗 {production_url}
            </a>
          )}
          {primary_keyword && (
            <div style={{fontSize:'.63rem',color:'var(--txt-muted)',marginTop:3}}>
              Keyword: {primary_keyword}
            </div>
          )}
          {source_published_at && (
            <div style={{fontSize:'.63rem',color:'#4ade80',marginTop:2}}>
              Published: {source_published_at}
            </div>
          )}
          {source_status && (
            <div style={{fontSize:'.6rem',marginTop:2,color:'var(--txt-muted)',fontWeight:700,letterSpacing:'.06em'}}>
              FILE: {source_status}
            </div>
          )}
        </div>
      )}

      {/* Main task */}
      {main_task && (
        <>
          <div className="section-lbl">Kanban Task</div>
          <div className="task-card">
            <div className="tc-title">{main_task.title}</div>
            <div className="tc-meta">
              <StatusBadge status={main_task.status}/>
              {main_task.superseded && (
                <span style={{fontSize:'.6rem',color:'#94a3b8',background:'#1e293b',
                  padding:'2px 5px',borderRadius:3,fontWeight:600}}>
                  SUPERSEDED — Approval was given externally
                </span>
              )}
            </div>
            {main_task.last_heartbeat && (
              <div style={{fontSize:'.62rem',color:'var(--txt-muted)',marginTop:4}}>
                Last heartbeat: {new Date(main_task.last_heartbeat).toLocaleString()}
              </div>
            )}
            {main_task.error && (
              <div style={{fontSize:'.65rem',color:'#f87171',marginTop:4}}>
                ❌ {main_task.error}
              </div>
            )}
          </div>
        </>
      )}

      {/* Child tasks */}
      {child_tasks?.length>0 && (
        <>
          <div className="section-lbl">Sub-Tasks</div>
          {child_tasks.map((ct,i)=>(
            <div key={i} style={{display:'flex',justifyContent:'space-between',
              alignItems:'center',padding:'5px 0',borderBottom:'1px solid var(--border)',
              fontSize:'.7rem'}}>
              <span style={{color:'var(--txt-sec)'}}>{ct.assignee_name}</span>
              <StatusBadge status={ct.status}/>
            </div>
          ))}
        </>
      )}

      {/* Source file */}
      {source_status && (
        <>
          <div className="section-lbl" style={{marginTop:8}}>Source File</div>
          <div style={{fontSize:'.7rem',color:'var(--txt-sec)',padding:'4px 0'}}>
            📄 sports-memorabilia-framing-denver-DRAFT.md
            <span style={{marginLeft:6,fontWeight:700,
              color:source_status==='PUBLISHED'?'#4ade80':'#f59e0b'}}>
              [{source_status}]
            </span>
          </div>
        </>
      )}
    </div>
  );
}

export function TasksPanel({ tasks=[], dbAvailable=true }){
  if(!dbAvailable) return <div className="db-banner">⚡ Database unavailable</div>;
  if(!tasks.length) return (
    <div className="empty">
      <div className="empty-icon">📋</div>
      <div className="empty-title">No tasks</div>
      <div className="empty-sub">SGC tasks will appear here.</div>
    </div>
  );
  const SC = {WORKING:'#22c55e',BLOCKED:'#f59e0b',FAILED:'#ef4444',COMPLETED:'#16a34a',INBOX:'#64748b',ARCHIVED:'#374151'};
  return (
    <div>
      {tasks.slice(0,20).map((t,i)=>(
        <div key={i} className="task-card">
          <div style={{display:'flex',gap:6,alignItems:'flex-start'}}>
            <div style={{width:6,height:6,borderRadius:'50%',background:SC[t.status]||'#4a5568',
              flexShrink:0,marginTop:5}}/>
            <div style={{flex:1}}>
              <div style={{fontSize:'.77rem',fontWeight:600,color:'var(--txt)',lineHeight:1.3}}>
                {t.title}
              </div>
              <div style={{fontSize:'.63rem',color:'var(--txt-sec)',marginTop:2}}>
                {t.assignee_name}
                {t.consecutive_failures>0 && (
                  <span style={{color:'#ef4444',marginLeft:6}}>×{t.consecutive_failures} failures</span>
                )}
              </div>
              {t.created_at && (
                <div style={{fontSize:'.6rem',color:'var(--txt-muted)',marginTop:1}}>
                  {new Date(t.created_at).toLocaleDateString()}
                </div>
              )}
            </div>
            <StatusBadge status={t.status}/>
          </div>
        </div>
      ))}
    </div>
  );
}


