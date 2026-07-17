import { relTime } from '../lib/format.js';

export default function ConnectionStatus({ apiOnline, dbAvailable, lastPoll }) {
  const ok = apiOnline && dbAvailable;
  const dot = ok ? 'var(--ok)' : 'var(--danger)';
  const label = !apiOnline ? 'Disconnected'
              : !dbAvailable ? 'Backend reachable · DB unavailable'
              : 'Connected';
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 8,
      padding: '6px 12px',
      background: 'var(--bg-elevated)',
      border: '1px solid var(--border)',
      borderRadius: 999,
      fontSize: 'var(--fs-xs)',
      color: 'var(--text-muted)',
    }}>
      <span style={{
        width: 8, height: 8, borderRadius: '50%',
        background: dot,
        boxShadow: ok ? '0 0 0 4px rgba(16,185,129,.18)' : '0 0 0 4px rgba(239,68,68,.18)',
        animation: ok ? 'pulse 2.4s ease-in-out infinite' : 'none',
      }} />
      <span style={{ color: ok ? 'var(--text)' : 'var(--danger)', fontWeight: 600 }}>{label}</span>
      {lastPoll && (
        <>
          <span style={{ color: 'var(--text-faint)' }}>·</span>
          <span>updated {relTime(lastPoll)}</span>
        </>
      )}
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.55}}`}</style>
    </div>
  );
}