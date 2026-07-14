/** V3 Agents Panel — visual team roster grouped by brand/company
 * - Big pixel avatars via AgentAvatar
 * - Grouped by brand with header
 * - Click to open detail modal
 * - Color-coded by brand
 * - Status badge
 */
import { useState, useMemo } from 'react';
import { AgentAvatar } from './AgentAvatar.jsx';
import { StatusBadge } from './AgentDetailPanel.jsx';

const STATUS_RING = {
  IDLE:    'rgba(100,116,139,.4)',
  INBOX:   'rgba(100,116,139,.4)',
  WORKING: 'rgba(34,197,94,.9)',
  PLANNING:'rgba(129,140,248,.9)',
  COLLABORATING:'rgba(45,212,191,.9)',
  QA_REVIEW:'rgba(168,85,247,.9)',
  BLOCKED: 'rgba(245,158,11,.9)',
  FAILED:  'rgba(239,68,68,.9)',
};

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

export function AgentsPanel({ agents=[], onSelect }) {
  const [filter, setFilter] = useState('all');

  const handleClick = (agent) => {
    if (onSelect) onSelect(agent);
  };

  // Group agents by brand, preserving "Scottish Group Companies" first, then brand leads, then shared
  const groups = useMemo(() => {
    const order = [
      'Scottish Group Companies',
      'Scottish Stained Glass',
      'Scottish Window Film',
      'Scottish Home Improvements',
      'Picture Framing Workshop',
      'Shared — assigned per task',
    ];
    const byBrand = {};
    for (const a of agents) {
      const brand = a.brand || 'Other';
      (byBrand[brand] = byBrand[brand] || []).push(a);
    }
    const sorted = [];
    for (const brand of order) {
      if (byBrand[brand]) {
        sorted.push({ brand, agents: byBrand[brand] });
        delete byBrand[brand];
      }
    }
    for (const brand of Object.keys(byBrand)) {
      sorted.push({ brand, agents: byBrand[brand] });
    }
    return sorted;
  }, [agents]);

  const brandList = useMemo(() => {
    return ['all', ...new Set(agents.map(a => a.brand).filter(Boolean))];
  }, [agents]);

  const filteredGroups = useMemo(() => {
    if (filter === 'all') return groups;
    return groups
      .map(g => ({ ...g, agents: g.agents.filter(a => a.brand === filter) }))
      .filter(g => g.agents.length > 0);
  }, [groups, filter]);

  if(!agents.length) return <div className="empty"><div className="spin"/></div>;

  return (
    <div>
      {/* Brand filter pills */}
      <div style={{
        display:'flex', flexWrap:'wrap', gap:4, marginBottom:12, padding:'0 2px',
      }}>
        {brandList.map(b => (
          <button key={b}
            onClick={()=>setFilter(b)}
            style={{
              fontSize:'.6rem', padding:'4px 8px', borderRadius:10,
              border: filter===b ? '1px solid var(--gold)' : '1px solid var(--border)',
              background: filter===b ? 'rgba(184,130,74,.15)' : 'transparent',
              color: filter===b ? 'var(--gold)' : 'var(--txt-muted)',
              cursor:'pointer', fontWeight:600, letterSpacing:'.04em',
              textTransform:'uppercase',
            }}>
            {b === 'all' ? 'All' : b.split('—')[0].trim()}
          </button>
        ))}
      </div>

      {/* Roster grouped by brand */}
      {filteredGroups.map((g, gi) => (
        <div key={gi} style={{marginBottom:14}}>
          <div className="section-lbl" style={{display:'flex', alignItems:'center', gap:6}}>
            <span style={{
              display:'inline-block', width:8, height:8, borderRadius:2,
              background: g.agents[0]?.color || '#4a5568',
            }}/>
            {g.brand}
            <span style={{marginLeft:'auto', color:'var(--txt-muted)', fontWeight:400}}>
              {g.agents.length}
            </span>
          </div>
          {g.agents.map(a => (
            <div key={a.profile_id}
              onClick={()=>handleClick(a)}
              className="agent-row"
              style={{
                cursor:'pointer',
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderLeftWidth: 3,
                borderLeftColor: a.color,
                borderRadius:6,
                padding:'10px 12px',
                marginBottom:6,
                display:'flex', gap:10, alignItems:'center',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={e=>{
                e.currentTarget.style.background = 'rgba(184,130,74,.08)';
              }}
              onMouseLeave={e=>{
                e.currentTarget.style.background = 'var(--bg-card)';
              }}
            >
              {/* Pixel avatar */}
              <div style={{
                flexShrink:0,
                borderRadius:4,
                boxShadow: `0 0 0 2px ${STATUS_RING[a.current_status] || STATUS_RING.IDLE}`,
                transition: 'box-shadow 0.3s',
              }}>
                <AgentAvatar slug={a.avatar_slug} size={36}/>
              </div>

              {/* Name + role + task */}
              <div style={{flex:1, minWidth:0}}>
                <div style={{
                  fontSize:'.78rem', fontWeight:700, color:'var(--txt)',
                  whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis',
                }}>
                  {a.display_name}
                </div>
                <div style={{
                  fontSize:'.6rem', color:'var(--txt-muted)',
                  textTransform:'uppercase', letterSpacing:'.05em',
                }}>
                  {a.role}{a.division ? ` · ${a.division}` : ''}
                </div>
                {a.current_task_title ? (
                  <div style={{
                    fontSize:'.63rem', color:'var(--txt-sec)', marginTop:3,
                    whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis',
                  }}>
                    ↳ {a.current_task_title}
                  </div>
                ) : (
                  <div style={{fontSize:'.6rem', color:'var(--txt-muted)', marginTop:3, fontStyle:'italic'}}>
                    no active task
                  </div>
                )}
              </div>

              {/* Status badge */}
              <div style={{display:'flex', flexDirection:'column', alignItems:'flex-end', gap:2}}>
                <StatusBadge status={a.current_status}/>
                {a.completed_tasks > 0 && (
                  <span style={{fontSize:'.55rem', color:'var(--txt-muted)'}}>
                    ✓{a.completed_tasks}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function AgentDetailModal({ agent, onClose }) {
  return (
    <div onClick={onClose}
      style={{
        position:'fixed', inset:0, zIndex:1000,
        background:'rgba(0,0,0,.65)', backdropFilter:'blur(4px)',
        display:'flex', alignItems:'center', justifyContent:'center',
        animation:'fadeIn .15s ease',
      }}>
      <div onClick={e=>e.stopPropagation()}
        style={{
          background:'var(--bg)', border:'1px solid var(--border)',
          borderRadius:10, padding:20, maxWidth:380, width:'90%',
          borderTop: `4px solid ${agent.color}`,
          boxShadow:'0 20px 60px rgba(0,0,0,.5)',
          animation:'slideUp .2s ease',
        }}>
        {/* Header */}
        <div style={{display:'flex', gap:14, alignItems:'center', marginBottom:14}}>
          <div style={{
            borderRadius:6,
            boxShadow: `0 0 0 3px ${STATUS_RING[agent.current_status] || STATUS_RING.IDLE}`,
          }}>
            <AgentAvatar slug={agent.avatar_slug} size={64}/>
          </div>
          <div style={{flex:1}}>
            <div style={{fontSize:'1.05rem', fontWeight:700, color:'var(--txt)', lineHeight:1.2}}>
              {agent.display_name}
            </div>
            <div style={{fontSize:'.7rem', color:agent.color, fontWeight:600, textTransform:'uppercase', letterSpacing:'.05em', marginTop:3}}>
              {agent.role}
            </div>
            <div style={{fontSize:'.65rem', color:'var(--txt-muted)', marginTop:2}}>
              {agent.brand}{agent.division ? ` · ${agent.division}` : ''}
            </div>
          </div>
          <button onClick={onClose} style={{
            background:'transparent', border:'none', color:'var(--txt-muted)',
            fontSize:'1.2rem', cursor:'pointer', padding:0, lineHeight:1,
          }}>✕</button>
        </div>

        {/* Status row */}
        <div style={{
          display:'flex', alignItems:'center', justifyContent:'space-between',
          padding:'10px 12px', background:'var(--bg-card)',
          borderRadius:6, marginBottom:10,
        }}>
          <span style={{fontSize:'.7rem', color:'var(--txt-muted)', textTransform:'uppercase', letterSpacing:'.05em'}}>
            Current Status
          </span>
          <StatusBadge status={agent.current_status}/>
        </div>

        {/* Detail rows */}
        <DetailRow label="Profile ID" value={agent.profile_id} mono/>
        <DetailRow label="Brand" value={agent.brand}/>
        {agent.division && <DetailRow label="Division" value={agent.division}/>}

        {agent.current_task_title && (
          <>
            <div className="section-lbl" style={{marginTop:10}}>Current Task</div>
            <div style={{
              fontSize:'.75rem', color:'var(--txt-sec)', padding:'8px 10px',
              background:'var(--bg-card)', borderRadius:6, lineHeight:1.4,
            }}>
              {agent.current_task_title}
            </div>
            {agent.current_task_id && (
              <div style={{fontSize:'.6rem', color:'var(--txt-muted)', marginTop:3, fontFamily:'monospace'}}>
                {agent.current_task_id}
              </div>
            )}
          </>
        )}

        {/* Stats row */}
        <div style={{display:'flex', gap:8, marginTop:14}}>
          <Stat label="Completed" value={agent.completed_tasks || 0}/>
          <Stat label="Pending Approval" value={agent.waiting_for_approval ? 'YES' : 'no'}
                highlight={agent.waiting_for_approval}/>
          <Stat label="Last Activity" value={rel(agent.last_activity) || '—'}/>
        </div>

        {agent.error_state && (
          <div style={{
            marginTop:12, padding:'8px 10px', background:'rgba(239,68,68,.1)',
            border:'1px solid rgba(239,68,68,.3)', borderRadius:6,
            fontSize:'.7rem', color:'#fca5a5',
          }}>
            ❌ {agent.error_state}
          </div>
        )}
      </div>
    </div>
  );
}

function DetailRow({ label, value, mono=false }) {
  return (
    <div style={{
      display:'flex', justifyContent:'space-between', alignItems:'center',
      padding:'5px 0', borderBottom:'1px solid var(--border)',
      fontSize:'.7rem',
    }}>
      <span style={{color:'var(--txt-muted)', textTransform:'uppercase', letterSpacing:'.04em', fontSize:'.6rem'}}>
        {label}
      </span>
      <span style={{
        color:'var(--txt-sec)',
        fontFamily: mono ? 'monospace' : 'inherit',
      }}>{value}</span>
    </div>
  );
}

function Stat({ label, value, highlight=false }) {
  return (
    <div style={{
      flex:1, padding:'8px 6px', background:'var(--bg-card)',
      borderRadius:6, textAlign:'center',
      border: highlight ? '1px solid var(--gold)' : '1px solid var(--border)',
    }}>
      <div style={{
        fontSize:'.85rem', fontWeight:700,
        color: highlight ? 'var(--gold)' : 'var(--txt)',
      }}>{value}</div>
      <div style={{
        fontSize:'.55rem', color:'var(--txt-muted)',
        textTransform:'uppercase', letterSpacing:'.05em', marginTop:2,
      }}>{label}</div>
    </div>
  );
}
