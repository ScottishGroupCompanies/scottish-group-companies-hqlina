/**
 * AIHeadquarters.jsx — Phase H canonical HQ experience.
 * Single entry point replacing HQSceneView, HQSimulatorView, MissionControlView.
 *
 * H.1: Routing stub — navigation consolidated, legacy routes removed.
 * H.2: Full implementation with premium isometric image + hotspots + live data.
 *
 * Data: useHQViewModel (unchanged from Phase G — live/stale/offline/demo intact)
 * Visual: /public/hq-scenes/full-hq/headquarters.webp (added in H.2)
 */
import { useState } from 'react';
import { useHQViewModel } from '../data/useHQViewModel.js';
import ConnectionBar from '../scene/ConnectionBar.jsx';

export default function AIHeadquarters({ onExit }) {
  const { viewModel, connStatus, lastUpdated, mode, setMode, error } =
    useHQViewModel();
  const [demoStep, setDemoStep] = useState(-1);

  const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  const counters = viewModel?.counters || {};

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      background: '#050b18',
      display: 'flex', flexDirection: 'column',
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      {/* Connection bar — unchanged from Phase G */}
      <ConnectionBar
        connStatus={connStatus}
        lastUpdated={lastUpdated}
        apiBase={apiBase}
        mode={mode}
        error={error}
        onRefresh={() => {}}
        onToggleMode={() => setMode(m => m === 'demo' ? 'live' : 'demo')}
      />

      {/* Placeholder — replaced in H.2 with full premium scene */}
      <div style={{
        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexDirection: 'column', gap: 16, color: '#475569',
      }}>
        <div style={{ fontSize: 11, letterSpacing: '.12em', color: '#1e3a5f' }}>
          PHASE H.2 — HEADQUARTERS SCENE LOADING
        </div>
        <div style={{ display: 'flex', gap: 16, fontSize: 11 }}>
          {[
            { label: 'Working',  value: counters.working    ?? 0, color: '#22c55e' },
            { label: 'Approval', value: counters.needsApproval ?? 0, color: '#f59e0b' },
            { label: 'Blocked',  value: counters.blocked    ?? 0, color: '#ef4444' },
            { label: 'Active',   value: counters.active_primary_agents ?? 0, color: '#3b82f6' },
          ].map(p => (
            <div key={p.label} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '4px 12px', borderRadius: 6,
              background: 'rgba(5,11,24,.85)', border: `1px solid ${p.color}33`,
            }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: p.color }}>{p.value}</span>
              <span style={{ color: '#64748b' }}>{p.label}</span>
            </div>
          ))}
        </div>
        <button
          onClick={onExit}
          style={{
            marginTop: 8, padding: '6px 16px',
            background: 'transparent', border: '1px solid #1e3a5f',
            borderRadius: 6, color: '#475569', fontSize: 11, cursor: 'pointer',
          }}
        >
          ← Back to Overview
        </button>
      </div>
    </div>
  );
}
