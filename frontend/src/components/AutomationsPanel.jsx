/** Automations Panel — shows all crons + social media platforms by company */
import { useState, useEffect } from 'react';

const PLATFORM_COLORS = {
  facebook: '#1877f2', instagram: '#e1306c', pinterest: '#e60023',
  x: '#000000', instagram_pending: '#e1306c',
};
const PLATFORM_LABELS = {
  facebook: 'Facebook', instagram: 'Instagram', pinterest: 'Pinterest', x: 'X (Twitter)',
};
const STATUS_COLORS = {
  active: '#4ade80', trial_pending: '#f59e0b', not_setup: '#94a3b8', failed: '#ef4444',
};

export function AutomationsPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const fetchData = () => fetch('/api/automations/all')
      .then(r => r.ok ? r.json() : Promise.reject(r.statusText))
      .then(d => { if (!cancelled) { setData(d); setError(null); }})
      .catch(e => { if (!cancelled) setError(String(e)); });
    fetchData();
    const iv = setInterval(fetchData, 8000);
    return () => { cancelled = true; clearInterval(iv); };
  }, []);

  if (error) return <div className="empty"><div className="empty-title">⚡ Could not load automations</div><div className="empty-sub">{error}</div></div>;
  if (!data) return <div className="empty"><div className="spin"/></div>;

  const { blog, social, all_crons } = data;
  const platforms = Object.entries(social.platforms || {});

  return (
    <div>
      {/* CRONS */}
      <div className="section-lbl">Active Crons ({all_crons.length})</div>
      {all_crons.map(c => (
        <div key={c.id} style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)',
          borderRadius:6, padding:'8px 10px', marginBottom:6, fontSize:'.7rem',
        }}>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:3}}>
            <span style={{fontWeight:700, color:'var(--txt)'}}>{c.name}</span>
            <span style={{
              fontSize:'.6rem', padding:'2px 6px', borderRadius:3, fontWeight:700,
              background: 'rgba(74,222,128,.15)', color:'#4ade80', border:'1px solid rgba(74,222,128,.3)',
            }}>ACTIVE</span>
          </div>
          <div style={{color:'var(--txt-muted)'}}>
            <span style={{fontFamily:'monospace', fontSize:'.6rem'}}>{c.schedule}</span>
            {c.skills?.length > 0 && (
              <span style={{marginLeft:8}}>· skills: {c.skills.join(', ')}</span>
            )}
          </div>
        </div>
      ))}

      {/* BLOG AUTOMATION */}
      <div className="section-lbl" style={{marginTop:14}}>Blog Automation</div>
      <div style={{
        background: blog.production_live ? 'rgba(74,222,128,.08)' : 'rgba(245,158,11,.08)',
        border: `1px solid ${blog.production_live ? 'rgba(74,222,128,.3)' : 'rgba(245,158,11,.3)'}`,
        borderRadius:6, padding:'10px 12px', marginBottom:6,
      }}>
        <div style={{fontSize:'.7rem', fontWeight:700, color: blog.production_live ? '#4ade80' : '#f59e0b', marginBottom:4}}>
          {blog.production_live ? '✅' : '⚪'} {blog.production_live ? 'LIVE IN PRODUCTION' : 'NOT YET PUBLISHED'}
        </div>
        <div style={{fontSize:'.72rem', color:'var(--txt-sec)', marginBottom:4}}>
          {blog.article_title || 'No article published yet'}
        </div>
        {blog.production_url && (
          <a href={blog.production_url} target="_blank" rel="noreferrer"
            style={{fontSize:'.65rem', color:'var(--gold)', textDecoration:'underline'}}>
            🔗 {blog.production_url}
          </a>
        )}
        {blog.primary_keyword && (
          <div style={{fontSize:'.6rem', color:'var(--txt-muted)', marginTop:4}}>
            Keyword: {blog.primary_keyword}
          </div>
        )}
      </div>

      {/* SOCIAL MEDIA PLATFORMS */}
      <div className="section-lbl" style={{marginTop:14}}>Social Media Automation</div>
      <div style={{
        background:'var(--bg-card)', border:'1px solid var(--border)',
        borderRadius:6, padding:'8px 10px', marginBottom:6,
        fontSize:'.7rem',
      }}>
        <div style={{marginBottom:6}}>
          <span style={{color:'var(--txt-muted)'}}>Cron: </span>
          <span style={{fontFamily:'monospace', fontSize:'.6rem', color:'var(--txt)'}}>{social.cron?.id}</span>
        </div>
        <div style={{marginBottom:6, color:'var(--txt-muted)', fontSize:'.6rem'}}>
          {social.cron?.schedule_human}
        </div>
        <div style={{marginBottom:8}}>
          <span style={{color:'var(--txt-muted)'}}>Skill: </span>
          <code style={{fontSize:'.6rem', background:'var(--bg)', padding:'1px 4px', borderRadius:3}}>
            {social.cron?.skill}
          </code>
        </div>
      </div>

      {platforms.map(([name, p]) => {
        const color = p.color || PLATFORM_COLORS[name] || '#666';
        const status = p.status || 'unknown';
        const sc = STATUS_COLORS[status] || '#94a3b8';
        return (
          <div key={name} style={{
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderLeft: `3px solid ${color}`,
            borderRadius:6, padding:'10px 12px', marginBottom:6,
            display:'flex', alignItems:'center', gap:10,
          }}>
            <div style={{
              width:30, height:30, borderRadius:6, background: color,
              display:'flex', alignItems:'center', justifyContent:'center',
              fontSize:'.7rem', fontWeight:700, color:'#fff', flexShrink:0,
            }}>
              {PLATFORM_LABELS[name]?.[0] || name[0].toUpperCase()}
            </div>
            <div style={{flex:1, minWidth:0}}>
              <div style={{fontSize:'.75rem', fontWeight:700, color:'var(--txt)'}}>
                {PLATFORM_LABELS[name] || name}
              </div>
              <div style={{
                fontSize:'.6rem', color: sc, fontWeight:700, textTransform:'uppercase',
                letterSpacing:'.04em', marginTop:2,
              }}>
                ● {status.replace('_', ' ')}
              </div>
              {p.note && (
                <div style={{fontSize:'.6rem', color:'var(--txt-muted)', marginTop:3}}>
                  {p.note}
                </div>
              )}
            </div>
            {p.app_id && (
              <div style={{fontSize:'.55rem', color:'var(--txt-muted)', fontFamily:'monospace'}}>
                app:{p.app_id}
              </div>
            )}
          </div>
        );
      })}

      {/* RECENT POSTS LOG */}
      {social.last_10_posts?.length > 0 && (
        <>
          <div className="section-lbl" style={{marginTop:14}}>Recent Posts</div>
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius:6, padding:'6px 10px', marginBottom:6, fontSize:'.6rem',
            fontFamily:'monospace', maxHeight:200, overflowY:'auto',
          }}>
            {social.last_10_posts.map((line, i) => (
              <div key={i} style={{padding:'2px 0', color:'var(--txt-sec)', borderBottom:'1px solid var(--border)'}}>
                {line}
              </div>
            ))}
          </div>
        </>
      )}

      <div style={{fontSize:'.55rem', color:'var(--txt-muted)', marginTop:8, textAlign:'right'}}>
        Updated: {new Date(data.generated_at).toLocaleTimeString()}
      </div>
    </div>
  );
}
