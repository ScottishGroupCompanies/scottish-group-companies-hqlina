import { useEffect, useState } from 'react';
import { Api } from '../lib/api.js';
import EmptyState from '../components/EmptyState.jsx';
import { relTime } from '../lib/format.js';

/**
 * Automations — shows every cron job the canonical backend exposes.
 * Operational controls (pause / run now / edit schedule) are rendered but
 * disabled because the FastAPI backend has no POST endpoints.
 */
export default function AutomationsView() {
  const [allData, setAllData] = useState(null);
  const [cronHealth, setCronHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [a, ch] = await Promise.all([Api.automationsAll(), Api.cronHealth()]);
      if (alive) {
        setAllData(a);
        setCronHealth(ch);
        setLoading(false);
      }
    };
    load();
    const id = setInterval(load, 30000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const crons = allData?.all_crons || allData?.cron_summary || [];
  const social = allData?.social;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
      <header className="section-head">
        <div>
          <h2>Automations</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: 4 }}>
            {crons.length} cron jobs · {crons.filter(c => c.last_status !== 'error').length} healthy
          </div>
        </div>
      </header>

      {/* Cron health badge */}
      {cronHealth && (
        <section className="card" style={{ background: cronHealth.status === 'ok' ? 'var(--ok-soft)' : 'var(--warn-soft)', borderColor: 'rgba(0,0,0,.05)' }}>
          <strong>Cron health:</strong> {cronHealth.status} ({cronHealth.jobs?.length ?? 0} jobs in latest run)
        </section>
      )}

      {/* Social platforms */}
      {social && (
        <section>
          <h3 className="label-eyebrow" style={{ margin: '0 0 8px 0' }}>Publishing platforms</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 'var(--sp-3)' }}>
            {Object.entries(social.platforms || {}).map(([name, p]) => (
              <div key={name} className="card" style={{ borderLeft: `4px solid ${p.color}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{name}</strong>
                  <span style={{
                    fontSize: 10, fontWeight: 700, letterSpacing: '.04em',
                    padding: '2px 8px', borderRadius: 4,
                    background: p.status === 'active' ? 'var(--ok-soft)' : 'var(--danger-soft)',
                    color: p.status === 'active' ? 'var(--ok)' : 'var(--danger)',
                  }}>{p.status?.toUpperCase()}</span>
                </div>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 6 }}>
                  {p.note || 'No note'}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Cron jobs */}
      <section>
        <h3 className="label-eyebrow" style={{ margin: '0 0 8px 0' }}>Cron jobs · {crons.length}</h3>
        {crons.length === 0 ? (
          loading ? <EmptyState icon="⌚" title="Loading…" /> : <EmptyState icon="⌚" title="No cron jobs" />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 'var(--sp-3)' }}>
            {crons.map(c => {
              const ok = c.last_status === 'ok';
              const err = c.last_status === 'error' || c.last_status === 'failed' || c.last_status === 'auth_failed';
              const accent = err ? 'var(--danger)' : ok ? 'var(--ok)' : 'var(--text-muted)';
              return (
                <article key={c.id} className="card" style={{ borderTop: `3px solid ${accent}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{c.name}</div>
                      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                        {c.id} · {c.schedule}
                      </div>
                    </div>
                    <span style={{
                      fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4,
                      background: ok ? 'var(--ok-soft)' : err ? 'var(--danger-soft)' : 'var(--neutral-soft)',
                      color: ok ? 'var(--ok)' : err ? 'var(--danger)' : 'var(--text-muted)',
                      textTransform: 'uppercase', letterSpacing: '.04em',
                    }}>{c.last_status || 'unknown'}</span>
                  </div>
                  {(c.model || c.provider) && (
                    <div style={{ marginTop: 8, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      {c.provider}/{c.model}
                    </div>
                  )}
                  <div style={{ marginTop: 8, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                    Last run: {c.last_run || '—'}
                    {c.last_error && <span style={{ color: 'var(--danger)' }}> · {c.last_error}</span>}
                  </div>
                  {c.skills && c.skills.length > 0 && (
                    <div style={{ marginTop: 8, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                      Skills: {c.skills.join(', ')}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
                    <button type="button" disabled title="Backend connection required">Pause</button>
                    <button type="button" disabled title="Backend connection required">Run now</button>
                    <button type="button" disabled title="Backend connection required">Edit schedule</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent posts log */}
      {social?.last_10_posts?.length > 0 && (
        <section className="card">
          <h3 style={{ margin: '0 0 8px 0', fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
            Recent posts
          </h3>
          <pre style={{
            background: 'var(--bg-subtle)',
            borderRadius: 'var(--radius-sm)',
            padding: 12,
            fontSize: 11,
            fontFamily: 'var(--font-mono)',
            overflow: 'auto',
            maxHeight: 240,
            margin: 0,
          }}>{social.last_10_posts.join('\n')}</pre>
        </section>
      )}
    </div>
  );
}