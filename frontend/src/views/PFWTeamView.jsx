/**
 * PFWTeamView.jsx
 * Picture Framing Workshop — Content & Publishing Team
 * Matches the SSGPipelineTeamView design and capabilities.
 */
import { useEffect, useState, useCallback } from 'react';

const API = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

function fmt(iso) {
  if (!iso) return '—';
  const d = new Date(typeof iso === 'number' ? iso * 1000 : iso);
  if (isNaN(d)) return String(iso).slice(0, 16);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
}

const STATUS_STYLE = {
  working:          { bg: '#dbeafe', fg: '#1d4ed8', label: 'Working' },
  waiting_approval: { bg: '#fef9c3', fg: '#b45309', label: 'Waiting for approval' },
  idle:             { bg: '#f1f5f9', fg: '#64748b', label: 'Idle' },
  scheduled:        { bg: '#eff6ff', fg: '#3b82f6', label: 'Scheduled' },
  blocked:          { bg: '#fff7ed', fg: '#c2410c', label: 'Blocked' },
  failed:           { bg: '#fee2e2', fg: '#dc2626', label: 'Failed' },
};

function StatusBadge({ status, small }) {
  const { bg, fg, label } = STATUS_STYLE[status] || { bg: '#f1f5f9', fg: '#94a3b8', label: status || '—' };
  return (
    <span style={{
      background: bg, color: fg,
      padding: small ? '2px 8px' : '3px 10px',
      borderRadius: 20, fontSize: small ? 11 : 12,
      fontWeight: 600, letterSpacing: '.02em', whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

function ModelBadge({ model }) {
  if (!model || model === '—') return <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>—</span>;
  const isHiggs = model.toLowerCase().includes('higgsfield');
  return (
    <span style={{
      background: isHiggs ? '#fef3c7' : '#f0fdf4',
      color: isHiggs ? '#92400e' : '#15803d',
      padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600,
    }}>
      {isHiggs ? '🎨 ' : '🤖 '}{model}
    </span>
  );
}

/* ── Worker Inspector Panel ─────────────────────────────────────────────── */
function WorkerPanel({ worker, onClose }) {
  return (
    <div style={{
      position: 'fixed', right: 0, top: 0, bottom: 0, width: 400,
      background: 'var(--surface,#fff)', borderLeft: '1px solid var(--border,#e2e8f0)',
      zIndex: 200, display: 'flex', flexDirection: 'column', overflow: 'hidden',
      boxShadow: '-4px 0 24px rgba(0,0,0,.08)',
    }}>
      <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--border,#e2e8f0)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>
            {worker.icon} {worker.role_type} · {worker.id}
          </div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{worker.display_name}</h3>
          <div style={{ marginTop: 8 }}><StatusBadge status={worker.status} /></div>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20 }}>✕</button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <section>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 6 }}>Identity</div>
          <div style={{ background: 'var(--surface-alt,#f8fafc)', borderRadius: 8, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13 }}>
            {[['ID', worker.id], ['Type', worker.role_type], ['Parent', worker.parent_agent_id], ['Station', worker.station], ['Cron', worker.cron_id]].map(([k, v]) => v ? (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(0,0,0,.04)', paddingBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                <span style={{ fontWeight: 500, fontFamily: k === 'Cron' || k === 'ID' ? 'monospace' : 'inherit', fontSize: k === 'Cron' ? 11 : 13 }}>{v}</span>
              </div>
            ) : null)}
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 2 }}>
              <span style={{ color: 'var(--text-muted)' }}>Model</span>
              <ModelBadge model={worker.model} />
            </div>
          </div>
        </section>

        <section>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 6 }}>Responsibility</div>
          <div style={{ background: 'var(--surface-alt,#f8fafc)', borderRadius: 8, padding: '12px 14px', fontSize: 13, lineHeight: 1.6 }}>
            {worker.responsibility}
          </div>
        </section>

        <section>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 6 }}>Activity</div>
          <div style={{ background: 'var(--surface-alt,#f8fafc)', borderRadius: 8, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13 }}>
            {[
              ['Last active',    fmt(worker.last_active_at)],
              ['Last completed', fmt(worker.last_completed_at)],
              ['Last output',    worker.last_output ? worker.last_output.slice(0, 60) : null],
              ['Next run',       fmt(worker.next_scheduled_run)],
              ['Cron status',    worker.cron_status],
              ['Error',          worker.recent_error],
            ].map(([k, v]) => v && v !== '—' ? (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(0,0,0,.04)', paddingBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                <span style={{ fontWeight: 500, maxWidth: 210, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: k === 'Error' ? '#dc2626' : 'inherit' }}>{v}</span>
              </div>
            ) : null)}
          </div>
        </section>

        {worker.status === 'blocked' && (
          <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10, padding: '12px 14px', fontSize: 13 }}>
            <div style={{ fontWeight: 700, color: '#c2410c', marginBottom: 4 }}>⚠ Blocked</div>
            <div>Pinterest OAuth is pending trial approval. This worker cannot post until the connection is established.</div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Worker Card ─────────────────────────────────────────────────────────── */
function WorkerCard({ worker, onSelect }) {
  const isActive = worker.status === 'working' || worker.status === 'waiting_approval';
  const { bg: sBg, fg: sFg } = STATUS_STYLE[worker.status] || STATUS_STYLE.idle;

  return (
    <div onClick={() => onSelect(worker)} style={{
      background: 'var(--surface,#fff)',
      border: `1.5px solid ${isActive ? '#93c5fd' : worker.status === 'blocked' ? '#fed7aa' : 'var(--border,#e2e8f0)'}`,
      borderRadius: 14, padding: '16px 18px', cursor: 'pointer',
      boxShadow: isActive ? '0 2px 16px rgba(59,130,246,.12)' : '0 1px 4px rgba(0,0,0,.04)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: worker.color + '22', border: `2px solid ${isActive ? worker.color : 'transparent'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
            {worker.icon}
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{worker.display_name}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>{worker.id}</div>
          </div>
        </div>
        <StatusBadge status={worker.status} small />
      </div>

      <div style={{ fontSize: 12, color: 'var(--text-secondary,#475569)', lineHeight: 1.5, marginBottom: 10 }}>
        {worker.responsibility.slice(0, 95)}{worker.responsibility.length > 95 ? '…' : ''}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        <ModelBadge model={worker.model} />
        <span style={{ background: 'var(--surface-alt,#f1f5f9)', padding: '2px 8px', borderRadius: 10, fontSize: 11, color: 'var(--text-muted)' }}>
          {worker.station}
        </span>
      </div>

      {worker.next_scheduled_run && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          Next: {fmt(worker.next_scheduled_run)}
        </div>
      )}
      {worker.last_output && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
          Last: {String(worker.last_output).slice(0, 55)}
        </div>
      )}
    </div>
  );
}

/* ── Studio Map ─────────────────────────────────────────────────────────── */
const PFW_STATIONS = [
  { id: 'pfwks-seo-creator',    x: '20%', y: 80,  label: 'SEO Writing' },
  { id: 'pfwks-hero-generator', x: '50%', y: 80,  label: 'Hero Image Studio' },
  { id: 'pfwks-video-producer', x: '80%', y: 80,  label: 'Video Production' },
  { id: 'pfwks-fb-poster',      x: '20%', y: 230, label: 'Facebook Publishing' },
  { id: 'pfwks-ig-poster',      x: '50%', y: 230, label: 'Instagram Publishing' },
  { id: 'pfwks-pin-poster',     x: '80%', y: 230, label: 'Pinterest Publishing' },
];

function StudioMap({ workers, onSelectWorker }) {
  const byId = Object.fromEntries((workers || []).map(w => [w.id, w]));
  return (
    <div style={{ position: 'relative', height: 360, background: 'linear-gradient(135deg, #f8fafc 0%, #f5f3ff 100%)', borderRadius: 16, border: '1px solid var(--border,#e2e8f0)', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 14, left: 20, fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '.08em', textTransform: 'uppercase' }}>
        PFW Content Studio
      </div>
      {PFW_STATIONS.map(st => {
        const worker = byId[st.id];
        if (!worker) return null;
        const { bg, fg } = STATUS_STYLE[worker.status] || STATUS_STYLE.idle;
        const isActive = worker.status === 'working' || worker.status === 'waiting_approval';
        return (
          <div key={st.id} onClick={() => onSelectWorker(worker)} style={{
            position: 'absolute', left: st.x, top: st.y,
            transform: 'translateX(-50%)', cursor: 'pointer',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
          }}>
            <div style={{
              width: 52, height: 52, borderRadius: 14,
              background: isActive ? bg : '#fff',
              border: `2px solid ${isActive ? fg : '#e2e8f0'}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22,
              boxShadow: isActive ? `0 0 0 4px ${bg}` : '0 2px 8px rgba(0,0,0,.06)',
            }}>{worker.icon}</div>
            <div style={{ fontSize: 10, fontWeight: 600, color: isActive ? fg : 'var(--text-muted)', textAlign: 'center', maxWidth: 80, lineHeight: 1.3 }}>
              {worker.display_name}
            </div>
            {worker.status === 'blocked' && <div style={{ fontSize: 9, background: '#c2410c', color: '#fff', borderRadius: 10, padding: '1px 6px', fontWeight: 700 }}>Blocked</div>}
            {isActive && <div style={{ fontSize: 9, background: fg, color: '#fff', borderRadius: 10, padding: '1px 6px', fontWeight: 700 }}>Active</div>}
          </div>
        );
      })}
    </div>
  );
}

/* ── Main View ──────────────────────────────────────────────────────────── */
export default function PFWTeamView() {
  const [team, setTeam]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState(null);
  const [selected, setSelected]   = useState(null);
  const [statusFilter, setFilter] = useState('all');
  const [studioView, setStudio]   = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API}/api/pipeline-teams/pfw-content-publishing`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setTeam(await r.json()); setError(null);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); const id = setInterval(load, 10000); return () => clearInterval(id); }, [load]);

  if (loading) return <div style={{ padding: 40, color: 'var(--text-muted)' }}>Loading PFW Content Team…</div>;
  if (error)   return <div style={{ padding: 40, color: '#dc2626' }}>Error: {error}</div>;
  if (!team)   return null;

  const filtered = statusFilter === 'all' ? team.workers : team.workers.filter(w => w.status === statusFilter);

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      {selected && <WorkerPanel worker={selected} onClose={() => setSelected(null)} />}

      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22 }}>Picture Framing Workshop</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>
            Content & Publishing Team · picture-framing-brand-lead
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setStudio(v => !v)} style={{
            padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
            background: studioView ? '#dbeafe' : 'var(--surface-alt,#f1f5f9)',
            border: '1px solid var(--border,#e2e8f0)', cursor: 'pointer',
            color: studioView ? '#1d4ed8' : 'inherit',
          }}>{studioView ? 'Grid view' : 'Studio view'}</button>
          <button onClick={load} style={{ padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, background: 'var(--surface-alt,#f1f5f9)', border: '1px solid var(--border,#e2e8f0)', cursor: 'pointer' }}>↻ Refresh</button>
        </div>
      </header>

      {/* Status banner */}
      <div style={{
        background: 'linear-gradient(135deg, #4c1d95 0%, #1e1b4b 100%)',
        color: '#fff', borderRadius: 16, padding: '18px 24px',
        display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center',
        marginBottom: 24, boxShadow: '0 4px 20px rgba(0,0,0,.15)',
      }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,.5)', textTransform: 'uppercase', letterSpacing: '.1em', marginBottom: 4 }}>
            Content & Publishing Pipeline
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>
            {team.active_worker ? `${team.workers.find(w => w.id === team.active_worker)?.display_name} working` : 'No active worker'}
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,.6)' }}>
            {team.site_url} · {team.worker_count} workers
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          {[
            ['Scheduled', team.status_counts.scheduled ?? 0],
            ['Blocked', team.status_counts.blocked ?? 0],
            ['Idle', team.status_counts.idle ?? 0],
          ].map(([k, v]) => (
            <div key={k} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,.45)', marginBottom: 2 }}>{k}</div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <ModelBadge model={team.model_text} />
          <ModelBadge model={team.model_image} />
        </div>
      </div>

      {/* Workflows row */}
      {team.workflows?.length > 0 && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
          {team.workflows.map(wf => (
            <div key={wf.name} style={{ background: 'var(--surface,#fff)', border: '1px solid var(--border,#e2e8f0)', borderRadius: 10, padding: '10px 14px', fontSize: 12, minWidth: 140 }}>
              <div style={{ fontWeight: 700, marginBottom: 2 }}>{wf.name}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Next: {fmt(wf.next_run)}</div>
              <div style={{ fontSize: 11, color: wf.status === 'Healthy' ? '#15803d' : '#b45309', fontWeight: 600, marginTop: 2 }}>{wf.status}</div>
            </div>
          ))}
        </div>
      )}

      {/* Counters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        {[
          { label: 'Workers', value: team.worker_count, color: '#1e293b' },
          { label: 'Scheduled', value: team.status_counts.scheduled ?? 0, color: '#3b82f6' },
          { label: 'Blocked', value: team.status_counts.blocked ?? 0, color: '#c2410c' },
          { label: 'Idle', value: team.status_counts.idle ?? 0, color: '#64748b' },
          { label: 'Failed', value: team.status_counts.failed ?? 0, color: '#dc2626' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: 'var(--surface,#fff)', border: '1px solid var(--border,#e2e8f0)', borderRadius: 10, padding: '10px 16px', textAlign: 'center', minWidth: 90 }}>
            <div style={{ fontSize: 22, fontWeight: 800, color }}>{value}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</div>
          </div>
        ))}
      </div>

      {studioView ? (
        <StudioMap workers={team.workers} onSelectWorker={w => setSelected(w)} />
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            {['all','working','waiting_approval','scheduled','blocked','idle','failed'].map(s => (
              <button key={s} onClick={() => setFilter(s)} style={{
                padding: '5px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                background: statusFilter === s ? '#4c1d95' : 'var(--surface-alt,#f1f5f9)',
                color: statusFilter === s ? '#fff' : 'var(--text-muted)',
                border: '1px solid var(--border,#e2e8f0)', cursor: 'pointer',
              }}>
                {s === 'all' ? 'All' : s === 'waiting_approval' ? 'Waiting' : s.charAt(0).toUpperCase() + s.slice(1)}
                {s !== 'all' && team.status_counts[s] != null && <span style={{ marginLeft: 4, opacity: .7 }}>({team.status_counts[s]})</span>}
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 14 }}>
            {filtered.map(w => <WorkerCard key={w.id} worker={w} onSelect={setSelected} />)}
          </div>
          {filtered.length === 0 && <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>No workers match this filter.</div>}
        </>
      )}
    </div>
  );
}
