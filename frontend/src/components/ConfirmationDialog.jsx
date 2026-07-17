export default function ConfirmationDialog({ open, title, body, confirmLabel = 'Confirm', danger = false, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" style={{
      position: 'fixed', inset: 0,
      background: 'rgba(15,23,42,.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 200,
    }}>
      <div style={{
        background: 'var(--bg-elevated)',
        borderRadius: 'var(--radius-lg)',
        width: 400, maxWidth: '92vw',
        boxShadow: 'var(--shadow-xl)',
        padding: 'var(--sp-5)',
      }}>
        <h3 style={{ margin: '0 0 8px 0', fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>{title}</h3>
        <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', lineHeight: 1.45 }}>{body}</div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" onClick={onCancel}>Cancel</button>
          <button
            type="button"
            onClick={onConfirm}
            style={danger ? {
              background: 'var(--danger)', color: '#fff', borderColor: 'var(--danger)',
            } : { background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)' }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}