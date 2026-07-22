/**
 * ConnectionBar.jsx — Phase G connection status indicator.
 * Shows LIVE / LIVE — Temp Tunnel / DEMO / STALE / OFFLINE — always explicit.
 *
 * Quick Tunnel note: trycloudflare.com URLs are temporary and change on restart.
 * When the tunnel URL changes, update VITE_API_BASE_URL in .env.production.local
 * and redeploy: `vercel --prod --yes --cwd frontend`
 */
import { useState } from 'react';

const STATUS = {
  live:     { label: 'LIVE',     color: '#22c55e', dot: '#22c55e',  bg: '#052e16' },
  updating: { label: 'UPDATING', color: '#3b82f6', dot: '#60a5fa',  bg: '#0d1f3c' },
  stale:    { label: 'STALE',    color: '#f59e0b', dot: '#fbbf24',  bg: '#2d1a00' },
  offline:  { label: 'OFFLINE',  color: '#ef4444', dot: '#f87171',  bg: '#2d0a0a' },
  demo:     { label: 'DEMO',     color: '#fbbf24', dot: '#fbbf24',  bg: '#2d1e00' },
};

// Quick Tunnel detection — trycloudflare.com is temporary by definition
function isQuickTunnel(url) {
  return typeof url === 'string' && url.includes('trycloudflare.com');
}

function fmt(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function ConnectionBar({
  connStatus = 'offline',
  lastUpdated = null,
  apiBase = '',
  mode = 'live',
  error = null,
  onRefresh,
  onToggleMode,
}) {
  const [expanded, setExpanded] = useState(false);
  const quickTunnel = isQuickTunnel(apiBase);
  const s = STATUS[connStatus] || STATUS.offline;
  const pulse = connStatus === 'live' || connStatus === 'updating';

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '3px 12px 3px 8px',
      background: s.bg,
      borderBottom: `1px solid ${s.color}22`,
      fontSize: 10, fontFamily: 'Inter, system-ui, sans-serif',
      flexShrink: 0,
    }}>
      {/* Status dot */}
      <div style={{
        width: 7, height: 7, borderRadius: '50%', background: s.dot, flexShrink: 0,
        boxShadow: pulse ? `0 0 6px ${s.dot}` : 'none',
        animation: connStatus === 'updating' ? 'conn-pulse 0.9s ease-in-out infinite alternate' : 'none',
      }} />

      {/* Label */}
      <span style={{ fontWeight: 700, letterSpacing: '.1em', color: s.color }}>
        {s.label}
        {connStatus === 'live' && quickTunnel && (
          <span style={{ fontWeight: 400, letterSpacing: '.04em', opacity: 0.7, marginLeft: 4 }}>
            — Temp Tunnel
          </span>
        )}
      </span>

      {/* Mode badge (demo data warning) */}
      {mode === 'demo' && (
        <span style={{
          padding: '1px 6px', background: '#fbbf2422', border: '1px solid #fbbf2444',
          borderRadius: 4, color: '#fbbf24', fontWeight: 700, letterSpacing: '.06em',
        }}>
          Demo Data
        </span>
      )}

      {/* API target */}
      <span style={{ color: '#475569', marginLeft: 2 }}>
        {apiBase || 'same-origin'}
      </span>

      <div style={{ flex: 1 }} />

      {/* Last updated */}
      {lastUpdated && (
        <span style={{ color: '#475569' }}>
          {connStatus === 'stale' ? '⚠ stale · ' : ''}
          {fmt(lastUpdated)}
        </span>
      )}

      {/* Error snippet */}
      {error && connStatus !== 'live' && (
        <span style={{ color: '#ef4444', maxWidth: 200, overflow: 'hidden',
          textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {error}
        </span>
      )}

      {/* Retry */}
      {onRefresh && (connStatus === 'stale' || connStatus === 'offline') && (
        <button onClick={onRefresh} style={{
          padding: '2px 8px', borderRadius: 4, fontSize: 9, cursor: 'pointer',
          background: 'transparent', border: `1px solid ${s.color}55`, color: s.color,
        }}>
          ↻ Retry
        </button>
      )}

      {/* Mode toggle */}
      {onToggleMode && (
        <button onClick={onToggleMode} style={{
          padding: '2px 8px', borderRadius: 4, fontSize: 9, cursor: 'pointer',
          background: mode === 'demo' ? '#fbbf2422' : 'transparent',
          border: `1px solid ${mode === 'demo' ? '#fbbf24' : '#1e3a5f'}`,
          color: mode === 'demo' ? '#fbbf24' : '#475569',
        }}>
          {mode === 'demo' ? '▶ Switch to Live' : '⊡ Demo Mode'}
        </button>
      )}

      <style>{`
        @keyframes conn-pulse {
          from { opacity: .6; }
          to   { opacity: 1;  }
        }
      `}</style>
    </div>
  );
}
