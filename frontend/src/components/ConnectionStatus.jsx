import { relTime } from '../lib/format.js';

export default function ConnectionStatus({ apiOnline, dbAvailable, lastPoll, freshnessStatus = 'UNAVAILABLE', snapshotGeneratedAt = null }) {
  const status = freshnessStatus || (apiOnline && dbAvailable ? 'LIVE' : 'UNAVAILABLE');
  const ok = status === 'LIVE';
  const stale = status === 'STALE';
  const dot = ok ? 'var(--ok)' : stale ? 'var(--warn)' : 'var(--danger)';
  const label = status === 'LIVE' ? 'LIVE' : status === 'STALE' ? 'STALE' : 'UNAVAILABLE';
  const sourceTime = snapshotGeneratedAt ? new Date(snapshotGeneratedAt) : lastPoll;
  return (
    <div title={sourceTime ? `Snapshot generated ${sourceTime.toISOString()}` : 'No valid snapshot'} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 12px', background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 999, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: dot, boxShadow: ok ? '0 0 0 4px rgba(16,185,129,.18)' : 'none', animation: ok ? 'pulse 2.4s ease-in-out infinite' : 'none' }} />
      <span style={{ color: ok ? 'var(--text)' : dot, fontWeight: 700 }}>{label}</span>
      {sourceTime && <><span style={{ color: 'var(--text-faint)' }}>·</span><span>{relTime(sourceTime)}</span></>}
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.55}}`}</style>
    </div>
  );
}
