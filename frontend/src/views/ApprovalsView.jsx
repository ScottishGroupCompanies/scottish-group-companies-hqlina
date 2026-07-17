import { useState } from 'react';
import EmptyState from '../components/EmptyState.jsx';
import ConfirmationDialog from '../components/ConfirmationDialog.jsx';
import { relTime } from '../lib/format.js';

export default function ApprovalsView({ approvals, superseded = [], dbAvailable, onSelectAgent }) {
  const [confirm, setConfirm] = useState(null);

  const list = approvals?.approvals || approvals || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
      <header className="section-head">
        <div>
          <h2>Approvals</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: 4 }}>
            Items genuinely waiting on a human decision. No fake buttons.
          </div>
        </div>
      </header>

      {!dbAvailable && (
        <div className="card" style={{ background: 'var(--danger-soft)', borderColor: 'rgba(239,68,68,.3)' }}>
          <strong>Database unavailable.</strong> Approvals may be stale.
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState icon="✓" title="No approvals pending" sub="Nothing requires your decision right now. Superseded items (approved in chat, etc.) are listed below for reference." />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 'var(--sp-3)' }}>
          {list.map((a, i) => (
            <article key={a.task_id || i} className="card" style={{ borderLeft: '4px solid var(--warn)' }}>
              <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 600, color: 'var(--text)', marginBottom: 8 }}>
                {a.title || a.task_id}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginBottom: 12 }}>
                {a.assignee && <code style={{ fontFamily: 'var(--font-mono)' }}>{a.assignee}</code>}
                {a.company && <span>· {a.company}</span>}
                {a.reason && <span>· {a.reason}</span>}
                {a.submitted_at && <span>· {relTime(a.submitted_at)}</span>}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" disabled title="Backend connection required">
                  Approve
                </button>
                <button type="button" disabled title="Backend connection required">
                  Reject
                </button>
                {a.output_file && (
                  <a href={a.output_file} target="_blank" rel="noreferrer" style={{ marginLeft: 'auto', fontSize: 'var(--fs-xs)' }}>
                    View output →
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {superseded.length > 0 && (
        <details style={{ marginTop: 'var(--sp-3)' }}>
          <summary style={{ cursor: 'pointer', color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
            Superseded ({superseded.length})
          </summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
            {superseded.slice(0, 20).map((a, i) => (
              <div key={i} style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', padding: '4px 0' }}>
                <code style={{ fontFamily: 'var(--font-mono)' }}>{a.task_id || a.id}</code> — approved in chat · {relTime(a.blocked_at)}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}