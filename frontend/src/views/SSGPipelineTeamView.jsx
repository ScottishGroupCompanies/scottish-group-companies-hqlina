/**
 * SSGPipelineTeamView.jsx
 * Scottish Stained Glass Classes — SEO Blog Team
 *
 * Shows the parent orchestrator card + 9 pipeline worker cards.
 * Derives status from real workflow-state. No mock data.
 */
import { useEffect, useState, useCallback } from 'react';

const API = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

/* ── Helpers ──────────────────────────────────────────────────────────── */

function fmt(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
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
  const { bg, fg, label } = STATUS_STYLE[status] || { bg: '#f1f5f9', fg: '#94a3b8', label: status };
  return (
    <span style={{
      background: bg, color: fg,
      padding: small ? '2px 8px' : '3px 10px',
      borderRadius: 20, fontSize: small ? 11 : 12,
      fontWeight: 600, letterSpacing: '.02em',
      whiteSpace: 'nowrap',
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
      padding: '2px 8px', borderRadius: 12,
      fontSize: 11, fontWeight: 600, letterSpacing: '.02em',
    }}>
      {isHiggs ? '🎨 ' : '🤖 '}{model}
    </span>
  );
}

/* ── Orchestrator Inspector Panel ─────────────────────────────────────── */

function OrchestratorPanel({ team, onClose, onAction }) {
  const arts = team.artifacts || {};

  return (
    <div style={{
      position: 'fixed', right: 0, top: 0, bottom: 0, width: 420,
      background: 'var(--surface, #fff)', borderLeft: '1px solid var(--border, #e2e8f0)',
      zIndex: 200, display: 'flex', flexDirection: 'column', overflow: 'hidden',
      boxShadow: '-4px 0 24px rgba(0,0,0,.08)',
    }}>
      <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--border, #e2e8f0)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '.08em', textTransform: 'uppercase', marginBottom: 4 }}>
            Pipeline Orchestrator · ssg-classes
          </div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Scottish Stained Glass Classes</h3>
          <div style={{ marginTop: 6 }}>
            <StatusBadge status={
              team.current_stage === 'Ready for manual publish' ? 'waiting_approval' :
              team.current_stage === 'Failed' ? 'failed' : 'scheduled'
            } />
          </div>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: 'var(--text-muted)' }}>✕</button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
        {/* Schedule */}
        <section style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 8 }}>Schedule</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {[
              ['Cron', team.cron_schedule],
              ['Timezone', team.timezone],
              ['Runs', team.schedule_label],
              ['Next run', fmt(team.next_scheduled_run)],
            ].map(([k, v]) => (
              <div key={k} style={{ background: 'var(--surface-alt, #f8fafc)', borderRadius: 8, padding: '8px 12px' }}>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>{k}</div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{v || '—'}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Current workflow */}
        <section style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 8 }}>Current workflow</div>
          <div style={{ background: 'var(--surface-alt, #f8fafc)', borderRadius: 8, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[
              ['Workflow ID', team.current_workflow_id],
              ['Article', team.current_article],
              ['Keyword', team.primary_keyword],
              ['Stage', team.current_stage],
              ['Approval', team.approval_status],
              ['SEO QA', team.seo_qa_status],
              ['Editorial QA', team.editorial_qa_status],
              ['Hero image', team.hero_image_status],
              ['Commit', team.git_commit ? team.git_commit.slice(0, 12) : null],
              ['Live URL', team.live_url],
              ['Auto-publish', String(team.auto_publish)],
            ].map(([k, v]) => v ? (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, borderBottom: '1px solid rgba(0,0,0,.04)', paddingBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                <span style={{ fontWeight: 500, textAlign: 'right', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v}</span>
              </div>
            ) : null)}
          </div>
        </section>

        {/* Lock + lessons */}
        <section style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 8 }}>System</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {[
              ['Lock', team.lock?.locked ? `Held: ${team.lock.workflow_id}` : 'Free'],
              ['Lessons', `${team.lessons_active} rules active`],
              ['Workers', `${team.worker_count} pipeline workers`],
              ['Model (text)', team.model_text],
              ['Model (image)', team.model_image],
            ].map(([k, v]) => (
              <div key={k} style={{ background: 'var(--surface-alt, #f8fafc)', borderRadius: 8, padding: '8px 12px' }}>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>{k}</div>
                <div style={{ fontSize: 12, fontWeight: 600 }}>{v}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Warnings */}
        {team.warnings?.length > 0 && (
          <section style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 8 }}>Warnings</div>
            {team.warnings.map((w, i) => (
              <div key={i} style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '10px 14px', marginBottom: 6, fontSize: 12 }}>
                <div style={{ fontWeight: 600, marginBottom: 2 }}>{w.stage}</div>
                <div style={{ color: '#92400e' }}>{w.warning}</div>
                {w.resolved && <div style={{ color: '#059669', marginTop: 4 }}>✓ Resolved</div>}
              </div>
            ))}
          </section>
        )}
      </div>

      {/* Actions */}
      <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border, #e2e8f0)', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {team.actions?.map(action => (
          <button key={action} onClick={() => onAction(action)} style={{
            padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
            background: action === 'Mark as Published Manually' ? '#15803d' :
                        action === 'Approve' ? '#1d4ed8' :
                        action === 'Reject with Feedback' ? '#dc2626' : 'var(--surface-alt, #f1f5f9)',
            color: ['Mark as Published Manually', 'Approve', 'Reject with Feedback'].includes(action) ? '#fff' : 'inherit',
            border: '1px solid var(--border, #e2e8f0)',
            cursor: 'pointer',
          }}>{action}</button>
        ))}
      </div>
    </div>
  );
}

/* ── Worker Inspector Panel ───────────────────────────────────────────── */

function WorkerPanel({ worker, team, onClose }) {
  return (
    <div style={{
      position: 'fixed', right: 0, top: 0, bottom: 0, width: 400,
      background: 'var(--surface, #fff)', borderLeft: '1px solid var(--border, #e2e8f0)',
      zIndex: 200, display: 'flex', flexDirection: 'column', overflow: 'hidden',
      boxShadow: '-4px 0 24px rgba(0,0,0,.08)',
    }}>
      <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--border, #e2e8f0)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '.06em', textTransform: 'uppercase', marginBottom: 4 }}>
            {worker.icon} Pipeline Worker · {worker.role_type}
          </div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{worker.display_name}</h3>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{worker.id}</div>
          <div style={{ marginTop: 8 }}><StatusBadge status={worker.status} /></div>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: 'var(--text-muted)' }}>✕</button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <section>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 6 }}>Identity</div>
          <div style={{ background: 'var(--surface-alt, #f8fafc)', borderRadius: 8, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13 }}>
            {[
              ['ID', worker.id],
              ['Type', worker.role_type],
              ['Parent', worker.parent_agent_id],
              ['Station', worker.station],
              ['Model', null],
            ].map(([k, v]) => k === 'Model' ? (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(0,0,0,.04)', paddingBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                <ModelBadge model={worker.model} />
              </div>
            ) : (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(0,0,0,.04)', paddingBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                <span style={{ fontWeight: 500 }}>{v}</span>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 6 }}>Responsibility</div>
          <div style={{ background: 'var(--surface-alt, #f8fafc)', borderRadius: 8, padding: '12px 14px', fontSize: 13, lineHeight: 1.6 }}>
            {worker.responsibility}
          </div>
        </section>

        <section>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 6 }}>Stage ownership</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {(worker.owns_stages || []).map(s => (
              <span key={s} style={{
                padding: '3px 10px', borderRadius: 14, fontSize: 11, fontWeight: 600,
                background: team.current_stage === s ? '#dbeafe' : 'var(--surface-alt, #f1f5f9)',
                color: team.current_stage === s ? '#1d4ed8' : 'var(--text-muted)',
                border: team.current_stage === s ? '1px solid #93c5fd' : '1px solid transparent',
              }}>{s}</span>
            ))}
          </div>
        </section>

        <section>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: 6 }}>Activity</div>
          <div style={{ background: 'var(--surface-alt, #f8fafc)', borderRadius: 8, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13 }}>
            {[
              ['Workflow', worker.current_workflow_id],
              ['Article', worker.current_article],
              ['Current stage', worker.current_stage],
              ['Last active', fmt(worker.last_active_at)],
              ['Last completed', fmt(worker.last_completed_at)],
              ['Last output', worker.last_output ? '📄 Available' : null],
              ['Error', worker.recent_error],
            ].map(([k, v]) => v ? (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(0,0,0,.04)', paddingBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                <span style={{ fontWeight: 500, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v}</span>
              </div>
            ) : null)}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ── Studio / Workspace Visual ────────────────────────────────────────── */

const STATIONS = [
  { id: 'ssg-classes-orchestrator',   x: '50%', y: 60,  label: 'Pipeline Director' },
  { id: 'ssg-classes-keyword-research', x: '10%', y: 200, label: 'Keyword Research' },
  { id: 'ssg-classes-content-strategist', x: '30%', y: 200, label: 'Content Strategy' },
  { id: 'ssg-classes-blog-writer',    x: '50%', y: 200, label: 'Writing Desk' },
  { id: 'ssg-classes-hero-image',     x: '70%', y: 200, label: 'Image Studio' },
  { id: 'ssg-classes-seo-qa',         x: '90%', y: 200, label: 'SEO Review' },
  { id: 'ssg-classes-editorial-qa',   x: '30%', y: 340, label: 'Editorial Review' },
  { id: 'ssg-classes-blog-publisher', x: '55%', y: 340, label: 'Publishing Desk' },
  { id: 'ssg-classes-reporting',      x: '80%', y: 340, label: 'Reporting Desk' },
];

function StudioMap({ workers, currentStage, onSelectWorker }) {
  const byId = Object.fromEntries((workers || []).map(w => [w.id, w]));

  return (
    <div style={{ position: 'relative', height: 420, background: 'linear-gradient(135deg, #f8fafc 0%, #f0f4ff 100%)', borderRadius: 16, border: '1px solid var(--border, #e2e8f0)', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 14, left: 20, fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '.08em', textTransform: 'uppercase' }}>
        SSG Classes Content Studio
      </div>

      {STATIONS.map(st => {
        const worker = byId[st.id];
        if (!worker) return null;
        const { bg, fg } = STATUS_STYLE[worker.status] || STATUS_STYLE.idle;
        const isActive = worker.status === 'working' || worker.status === 'waiting_approval';

        return (
          <div key={st.id} onClick={() => onSelectWorker(worker)}
            style={{
              position: 'absolute',
              left: st.x, top: st.y,
              transform: 'translateX(-50%)',
              cursor: 'pointer',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
              transition: 'all .2s',
            }}
          >
            <div style={{
              width: 52, height: 52, borderRadius: 14,
              background: isActive ? bg : '#fff',
              border: `2px solid ${isActive ? fg : '#e2e8f0'}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 22,
              boxShadow: isActive ? `0 0 0 4px ${bg}` : '0 2px 8px rgba(0,0,0,.06)',
              transition: 'all .3s',
            }}>
              {worker.icon}
            </div>
            <div style={{ fontSize: 10, fontWeight: 600, color: isActive ? fg : 'var(--text-muted)', textAlign: 'center', maxWidth: 80, lineHeight: 1.3 }}>
              {worker.display_name}
            </div>
            {isActive && (
              <div style={{ fontSize: 9, background: fg, color: '#fff', borderRadius: 10, padding: '1px 6px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                {worker.status === 'waiting_approval' ? 'Awaiting approval' : 'Active'}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ── Worker Card ──────────────────────────────────────────────────────── */

function WorkerCard({ worker, team, onSelect }) {
  const isActive = worker.status === 'working' || worker.status === 'waiting_approval';

  return (
    <div onClick={() => onSelect(worker)} style={{
      background: 'var(--surface, #fff)',
      border: `1.5px solid ${isActive ? '#93c5fd' : 'var(--border, #e2e8f0)'}`,
      borderRadius: 14, padding: '16px 18px', cursor: 'pointer',
      transition: 'all .18s',
      boxShadow: isActive ? '0 2px 16px rgba(59,130,246,.12)' : '0 1px 4px rgba(0,0,0,.04)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 22 }}>{worker.icon}</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{worker.display_name}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>{worker.id}</div>
          </div>
        </div>
        <StatusBadge status={worker.status} small />
      </div>

      <div style={{ fontSize: 12, color: 'var(--text-secondary, #475569)', lineHeight: 1.5, marginBottom: 10 }}>
        {worker.responsibility.slice(0, 100)}{worker.responsibility.length > 100 ? '…' : ''}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        <ModelBadge model={worker.model} />
        <span style={{ background: 'var(--surface-alt, #f1f5f9)', padding: '2px 8px', borderRadius: 10, fontSize: 11, color: 'var(--text-muted)' }}>
          {worker.station}
        </span>
      </div>

      {worker.current_stage && (
        <div style={{ fontSize: 11, color: '#1d4ed8', fontWeight: 600 }}>
          ▶ {worker.current_stage}
        </div>
      )}
      {worker.current_article && !worker.current_stage && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          Last: {worker.current_article.slice(0, 50)}
        </div>
      )}
      {worker.last_active_at && (
        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
          Last active {fmt(worker.last_active_at)}
        </div>
      )}
    </div>
  );
}

/* ── Main View ────────────────────────────────────────────────────────── */

export default function SSGPipelineTeamView() {
  const [team, setTeam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedWorker, setSelectedWorker] = useState(null);
  const [showOrchestrator, setShowOrchestrator] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [studioView, setStudioView] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API}/api/pipeline-teams/ssg-classes-seo-blog`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setTeam(await r.json());
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); const id = setInterval(load, 10000); return () => clearInterval(id); }, [load]);

  const handleAction = async (action) => {
    if (action === 'Mark as Published Manually') {
      // Write action disabled in Phase G read-only slice — requires server-side proxy (Phase G.2+).
      alert('Write actions are disabled in read-only mode. This will be enabled after proxy integration.');
      return;
    }
    // Other actions surface info / links
  };

  if (loading) return <div style={{ padding: 40, color: 'var(--text-muted)' }}>Loading SSG Pipeline Team…</div>;
  if (error) return <div style={{ padding: 40, color: '#dc2626' }}>Error loading pipeline team: {error}</div>;
  if (!team) return null;

  const filteredWorkers = statusFilter === 'all'
    ? team.workers
    : team.workers.filter(w => w.status === statusFilter);

  const activeWorkers = team.workers.filter(w => w.status === 'working' || w.status === 'waiting_approval').length;

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      {/* Overlays */}
      {showOrchestrator && (
        <OrchestratorPanel
          team={team}
          onClose={() => setShowOrchestrator(false)}
          onAction={handleAction}
        />
      )}
      {selectedWorker && !showOrchestrator && (
        <WorkerPanel
          worker={selectedWorker}
          team={team}
          onClose={() => setSelectedWorker(null)}
        />
      )}

      {/* Header */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22 }}>Scottish Stained Glass Classes</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>
            SEO Blog Pipeline · ssg-classes · {team.schedule_label}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={() => setStudioView(v => !v)} style={{
            padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
            background: studioView ? '#dbeafe' : 'var(--surface-alt, #f1f5f9)',
            border: '1px solid var(--border, #e2e8f0)', cursor: 'pointer',
            color: studioView ? '#1d4ed8' : 'inherit',
          }}>
            {studioView ? 'Grid view' : 'Studio view'}
          </button>
          <button onClick={load} style={{ padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, background: 'var(--surface-alt, #f1f5f9)', border: '1px solid var(--border, #e2e8f0)', cursor: 'pointer' }}>
            ↻ Refresh
          </button>
        </div>
      </header>

      {/* Status banner */}
      <div onClick={() => setShowOrchestrator(true)} style={{
        background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
        color: '#fff', borderRadius: 16, padding: '18px 24px',
        display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center',
        marginBottom: 24, cursor: 'pointer',
        boxShadow: '0 4px 20px rgba(0,0,0,.15)',
      }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,.5)', textTransform: 'uppercase', letterSpacing: '.1em', marginBottom: 4 }}>
            {team.current_workflow_id} · {team.current_stage}
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>
            {team.current_article || 'No active article'}
          </div>
          {team.primary_keyword && (
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.6)' }}>
              🔑 {team.primary_keyword}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          {[
            ['Stage', team.current_stage],
            ['Active worker', team.active_worker ? team.workers.find(w => w.id === team.active_worker)?.display_name : '—'],
            ['Lock', team.lock?.locked ? '🔒 Held' : '🔓 Free'],
            ['Next run', team.lock?.locked ? 'In progress' : fmt(team.next_scheduled_run)],
            ['Auto-publish', String(team.auto_publish)],
          ].map(([k, v]) => (
            <div key={k} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,.45)', marginBottom: 2 }}>{k}</div>
              <div style={{ fontSize: 12, fontWeight: 700 }}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <ModelBadge model={team.model_text} />
          <ModelBadge model={team.model_image} />
        </div>
      </div>

      {/* Counters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        {[
          { label: 'Pipeline workers', value: team.worker_count, color: '#1e293b' },
          { label: 'Working / Waiting', value: team.status_counts.working ?? 0 + (team.status_counts.waiting_approval ?? 0), color: '#1d4ed8' },
          { label: 'Waiting approval', value: team.status_counts.waiting_approval ?? 0, color: '#b45309' },
          { label: 'Scheduled', value: team.status_counts.scheduled ?? 0, color: '#3b82f6' },
          { label: 'Idle', value: team.status_counts.idle ?? 0, color: '#64748b' },
          { label: 'Failed', value: team.status_counts.failed ?? 0, color: '#dc2626' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, #e2e8f0)', borderRadius: 10, padding: '10px 16px', textAlign: 'center', minWidth: 100 }}>
            <div style={{ fontSize: 24, fontWeight: 800, color }}>{value}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</div>
          </div>
        ))}
      </div>

      {/* Studio or Grid */}
      {studioView ? (
        <StudioMap workers={team.workers} currentStage={team.current_stage} onSelectWorker={w => { setSelectedWorker(w); setShowOrchestrator(false); }} />
      ) : (
        <>
          {/* Filter bar */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            {['all', 'working', 'waiting_approval', 'scheduled', 'idle', 'failed'].map(s => (
              <button key={s} onClick={() => setStatusFilter(s)} style={{
                padding: '5px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                background: statusFilter === s ? '#1e293b' : 'var(--surface-alt, #f1f5f9)',
                color: statusFilter === s ? '#fff' : 'var(--text-muted)',
                border: '1px solid var(--border, #e2e8f0)', cursor: 'pointer',
              }}>
                {s === 'all' ? 'All' : s === 'waiting_approval' ? 'Waiting for approval' : s.charAt(0).toUpperCase() + s.slice(1)}
                {s !== 'all' && team.status_counts[s] !== undefined && (
                  <span style={{ marginLeft: 4, opacity: .7 }}>({team.status_counts[s] ?? 0})</span>
                )}
              </button>
            ))}
          </div>

          {/* Worker grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 14 }}>
            {filteredWorkers.map(w => (
              <WorkerCard key={w.id} worker={w} team={team} onSelect={worker => { setSelectedWorker(worker); setShowOrchestrator(false); }} />
            ))}
          </div>

          {filteredWorkers.length === 0 && (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', fontSize: 14 }}>
              No workers match the selected filter.
            </div>
          )}
        </>
      )}
    </div>
  );
}
