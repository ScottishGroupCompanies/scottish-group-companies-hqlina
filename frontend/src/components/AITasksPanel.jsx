/** AI Tasks Panel — visual timeline of what each agent did, when, with which model */
import { useState, useEffect } from 'react';

const TYPE_COLOR = {
  blog:   { bg: 'rgba(184,130,74,.12)',  border: '#B8824A', text: '#B8824A' },
  social: { bg: 'rgba(59,130,246,.10)',  border: '#3b82f6', text: '#60a5fa' },
};

const PLATFORM_COLOR = {
  Facebook:  '#1877f2',
  Instagram: '#e1306c',
  Pinterest: '#e60023',
  X:         '#000000',
};

function rel(iso) {
  if (!iso) return null;
  const d = Date.now() - new Date(iso).getTime();
  const m = Math.floor(d / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function isToday(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  const today = new Date();
  return d.getFullYear() === today.getFullYear() &&
         d.getMonth() === today.getMonth() &&
         d.getDate() === today.getDate();
}

export function AITasksPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const fetchData = () => apiFetchJSON('/ai-tasks')
      .then(r => r.ok ? r.json() : Promise.reject(r.statusText))
      .then(d => { if (!cancelled) { setData(d); setError(null); }})
      .catch(e => { if (!cancelled) setError(String(e)); });
    fetchData();
    const iv = setInterval(fetchData, 8000);
    return () => { cancelled = true; clearInterval(iv); };
  }, []);

  if (error) return <div className="empty"><div className="empty-title">⚡ Could not load AI tasks</div><div className="empty-sub">{error}</div></div>;
  if (!data) return <div className="empty"><div className="spin"/></div>;

  const { model, crons, blog_tasks, social_posts, days } = data;

  // Build a single chronological timeline
  const timeline = [];
  for (const t of blog_tasks) {
    timeline.push({
      type: t.type,
      title: t.title,
      when: t.completed_at_iso,
      assignee: t.assignee,
      task_id: t.id,
    });
  }
  for (const p of social_posts) {
    timeline.push({
      type: 'social',
      title: `${p.platform}: ${p.topic || '(no topic)'}`,
      when: p.date ? `${p.date}T12:00:00` : null,
      platform: p.platform,
      url: p.url,
      image: p.image,
    });
  }
  // Sort by date desc
  timeline.sort((a, b) => (b.when || '').localeCompare(a.when || ''));

  return (
    <div>
      {/* MODEL BANNER */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(118,185,0,.12), rgba(46,107,48,.12))',
        border: '1px solid rgba(118,185,0,.4)',
        borderRadius: 8,
        padding: '12px 14px',
        marginBottom: 14,
      }}>
        <div style={{fontSize:'.6rem', textTransform:'uppercase', letterSpacing:'.08em', color:'#76b900', fontWeight:700, marginBottom:4}}>
          AI Model Active
        </div>
        <div style={{fontSize:'.95rem', color:'var(--txt)', fontWeight:700, lineHeight:1.2}}>
          {model.model}
        </div>
        <div style={{fontSize:'.65rem', color:'var(--txt-muted)', marginTop:3}}>
          Provider: <code style={{background:'var(--bg)', padding:'1px 5px', borderRadius:3}}>{model.provider}</code>
          <span style={{marginLeft:8}}>· runs all daily crons</span>
        </div>
      </div>

      {/* CRONS SCHEDULE */}
      <div className="section-lbl">Cron Schedule ({crons.length} active)</div>
      {crons.map(c => (
        <div key={c.id} style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)',
          borderLeft: `3px solid ${c.name.includes('Morning') ? '#f59e0b' : '#8b5cf6'}`,
          borderRadius:6, padding:'8px 10px', marginBottom:6, fontSize:'.7rem',
        }}>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:3}}>
            <span style={{fontWeight:700, color:'var(--txt)'}}>
              {c.name.includes('Morning') ? '🌅' : '🌆'} {c.name}
            </span>
            <code style={{fontSize:'.55rem', color:'var(--txt-muted)', background:'var(--bg)', padding:'1px 4px', borderRadius:3}}>
              {c.schedule}
            </code>
          </div>
          <div style={{color:'var(--txt-muted)', fontSize:'.6rem', lineHeight:1.4}}>
            <div>{c.schedule_human}</div>
            <div style={{marginTop:2}}>
              🤖 {c.model}
            </div>
            {c.skills?.length > 0 && (
              <div style={{marginTop:2}}>
                🎯 {c.skills.join(', ')}
              </div>
            )}
          </div>
        </div>
      ))}

      {/* 7-DAY TIMELINE */}
      <div className="section-lbl" style={{marginTop:14}}>Last 7 Days</div>
      {days.slice().reverse().map(day => {
        const dayTasks = timeline.filter(t => {
          if (!t.when) return false;
          return t.when.startsWith(day);
        });
        return (
          <div key={day} style={{
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius:6, padding:'8px 10px', marginBottom:6, fontSize:'.7rem',
          }}>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: dayTasks.length > 0 ? 6 : 0}}>
              <span style={{fontWeight:700, color: isToday(day) ? '#76b900' : 'var(--txt-sec)'}}>
                {isToday(day) ? '📅 Today' : '📆'} {new Date(day + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
              </span>
              <span style={{fontSize:'.6rem', color:'var(--txt-muted)'}}>
                {dayTasks.length} task{dayTasks.length === 1 ? '' : 's'}
              </span>
            </div>
            {dayTasks.length > 0 && (
              <div style={{borderTop:'1px solid var(--border)', paddingTop:6}}>
                {dayTasks.map((t, i) => {
                  const tc = TYPE_COLOR[t.type] || TYPE_COLOR.blog;
                  return (
                    <div key={i} style={{
                      background: tc.bg,
                      borderLeft: `3px solid ${tc.border}`,
                      padding:'4px 8px',
                      borderRadius:4,
                      marginBottom:3,
                      fontSize:'.65rem',
                    }}>
                      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
                        <span style={{color: tc.text, fontWeight:600, textTransform:'uppercase', letterSpacing:'.04em', fontSize:'.55rem'}}>
                          {t.type === 'blog' ? '📝' : '📱'} {t.type}
                        </span>
                        <span style={{color:'var(--txt-muted)', fontSize:'.55rem'}}>{rel(t.when)}</span>
                      </div>
                      <div style={{color:'var(--txt)', marginTop:2, lineHeight:1.3}}>
                        {t.title}
                      </div>
                      {t.assignee && (
                        <div style={{color:'var(--txt-muted)', fontSize:'.55rem', marginTop:1}}>
                          👤 {t.assignee}
                        </div>
                      )}
                      {t.platform && (
                        <div style={{marginTop:3, display:'flex', gap:4, alignItems:'center'}}>
                          <span style={{
                            display:'inline-block', width:6, height:6, borderRadius:3,
                            background: PLATFORM_COLOR[t.platform] || '#666',
                          }}/>
                          <span style={{color:'var(--txt-sec)', fontSize:'.6rem'}}>{t.platform}</span>
                          {t.url && (
                            <a href={t.url} target="_blank" rel="noreferrer"
                              style={{color:'var(--gold)', textDecoration:'none', fontSize:'.55rem', marginLeft:4}}>
                              🔗 view
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      <div style={{fontSize:'.55rem', color:'var(--txt-muted)', marginTop:8, textAlign:'right'}}>
        Updated: {new Date(data.generated_at).toLocaleTimeString()}
      </div>
    </div>
  );
}
