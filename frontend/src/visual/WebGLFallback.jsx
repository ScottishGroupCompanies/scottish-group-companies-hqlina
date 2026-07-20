/**
 * WebGLFallback — shown when WebGL is unavailable or on narrow screens.
 * Falls back to the existing Agent Grid (not a blank page).
 */
import StatusBadge from '../components/StatusBadge.jsx';

const STATUS_COLOR = { WORKING:'#3b82f6', IDLE:'#475569', BLOCKED:'#f59e0b', FAILED:'#ef4444', NEEDS_APPROVAL:'#f59e0b', SCHEDULED:'#6366f1' };

export default function WebGLFallback({ agents, teams, onSelectAgent }) {
  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', background:'#050b18', color:'#e2e8f0', overflow:'auto', padding:24 }}>
      <div style={{ textAlign:'center', marginBottom:20 }}>
        <div style={{ fontSize:11, letterSpacing:'.14em', textTransform:'uppercase', color:'#3b82f6', marginBottom:8 }}>
          SGC Neural Operations Center · Compatibility Mode
        </div>
        <div style={{ fontSize:13, color:'#64748b' }}>
          WebGL not available — showing agent grid fallback
        </div>
      </div>

      <section style={{ marginBottom:24 }}>
        <div style={{ fontSize:10, letterSpacing:'.1em', textTransform:'uppercase', color:'#334155', marginBottom:10 }}>
          Primary Agents
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))', gap:10 }}>
          {(agents||[]).map(a => (
            <button key={a.profile_id} onClick={() => onSelectAgent?.(a)} style={{
              background:'#0f1e35', border:'1px solid #1e3a5f', borderRadius:10,
              padding:'12px 14px', cursor:'pointer', textAlign:'left', color:'#e2e8f0',
              display:'flex', alignItems:'center', gap:10,
            }}>
              <div style={{
                width:32, height:32, borderRadius:'50%',
                background: STATUS_COLOR[a.current_status] || '#1e3a5f',
                display:'flex', alignItems:'center', justifyContent:'center',
                fontSize:12, fontWeight:700, flexShrink:0,
              }}>
                {a.display_name?.slice(0,2).toUpperCase()}
              </div>
              <div style={{ minWidth:0 }}>
                <div style={{ fontSize:12, fontWeight:600, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                  {a.display_name}
                </div>
                <div style={{ fontSize:10, color:'#64748b' }}>{a.current_status}</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {(teams?.teams||[]).map(t => (
        <section key={t.id} style={{ marginBottom:20 }}>
          <div style={{ fontSize:10, letterSpacing:'.1em', textTransform:'uppercase', color:'#334155', marginBottom:10 }}>
            {t.display_name}
          </div>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            {(t.workers||[]).map(w => (
              <div key={w.id} style={{
                background:'#0f1e35', border:`1px solid ${STATUS_COLOR[w.status?.toUpperCase()] || '#1e3a5f'}`,
                borderRadius:8, padding:'8px 12px', fontSize:11,
              }}>
                <span style={{ marginRight:6 }}>{w.icon}</span>
                {w.display_name}
                <span style={{ marginLeft:6, color:'#475569' }}>{w.status}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
