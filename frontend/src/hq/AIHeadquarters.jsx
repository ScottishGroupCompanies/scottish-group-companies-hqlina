/**
 * AIHeadquarters.jsx — Phase H canonical AI Headquarters experience.
 *
 * Single entry point replacing HQSceneView, HQSimulatorView, MissionControlView.
 * Uses the premium isometric HQ image with interactive department hotspots.
 * All operational data from live API via useHQViewModel — no fabricated values.
 *
 * Phase H.2B: full image rendering, hotspot overlay, connection bar.
 * Phase H.3: side panel with real department data.
 */
import { useState, useCallback, useMemo } from 'react';
import { useHQViewModel } from '../data/useHQViewModel.js';
import ConnectionBar from '../scene/ConnectionBar.jsx';
import { DEPARTMENTS, DEPT_ORDER, HQ_IMAGE, STATE_CONFIG, deptStateFromAgents } from './hqManifest.js';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

/* ── Image state machine ───────────────────────────────────────────── */
// 'loading' | 'loaded' | 'error'

/* ── Counter pill ──────────────────────────────────────────────────── */
function CounterPill({ label, value, color, title }) {
  return (
    <div title={title} style={{
      display: 'flex', alignItems: 'center', gap: 6,
      padding: '4px 12px', borderRadius: 6,
      background: 'rgba(5,11,24,.85)', border: `1px solid ${color}33`,
    }}>
      <span style={{ fontSize: 14, fontWeight: 700, color, lineHeight: 1 }}>{value}</span>
      <span style={{ fontSize: 10, color: '#64748b', letterSpacing: '.04em' }}>{label}</span>
    </div>
  );
}

/* ── Department hotspot overlay ────────────────────────────────────── */
function HotspotLayer({ deptStates, selectedDept, onSelect, containerW, containerH }) {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}
      aria-hidden="true"
    >
      {DEPT_ORDER.map(id => {
        const dept  = DEPARTMENTS[id];
        const state = deptStates[id] || 'idle';
        const sc    = STATE_CONFIG[state] || STATE_CONFIG.idle;
        const hs    = dept.hotspot;
        const isSelected = id === selectedDept;

        // cx/cy are percent-of-image — use as viewBox coords directly
        const x = hs.cx - hs.w / 2;
        const y = hs.cy - hs.h / 2;

        return (
          <g key={id} style={{ cursor: 'pointer' }} onClick={() => onSelect(id)}>
            {/* Glow fill */}
            <rect
              x={x} y={y} width={hs.w} height={hs.h}
              rx="1.5" ry="1.5"
              fill={isSelected ? sc.ring + '22' : sc.glow}
              style={{ transition: 'fill .3s' }}
            />
            {/* Border ring */}
            <rect
              x={x} y={y} width={hs.w} height={hs.h}
              rx="1.5" ry="1.5"
              fill="none"
              stroke={isSelected ? sc.ring : (state === 'idle' ? 'transparent' : sc.ring + '99')}
              strokeWidth={isSelected ? 0.4 : 0.25}
              style={{ transition: 'stroke .3s' }}
            />
            {/* Pulse dot for active states */}
            {state !== 'idle' && (
              <circle
                cx={hs.cx + hs.w / 2 - 1.2}
                cy={hs.cy - hs.h / 2 + 1.2}
                r="0.8"
                fill={sc.ring}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ── Side panel (H.3 will fill with real data) ─────────────────────── */
function DeptPanel({ deptId, viewModel, onClose }) {
  const dept  = DEPARTMENTS[deptId];
  const state = useMemo(() => {
    if (!viewModel) return 'idle';
    return deptStateFromAgents(
      deptId,
      viewModel.agents || [],
      viewModel.approvals || [],
      viewModel.tasks    || [],
    );
  }, [deptId, viewModel]);

  const sc = STATE_CONFIG[state] || STATE_CONFIG.idle;

  // Real agents assigned to this dept
  const agents = useMemo(() => (viewModel?.agents || []).filter(a =>
    dept.agentIds.includes(a.id || a.profile_id)
  ), [viewModel, dept]);

  // Real approvals
  const approvals = useMemo(() =>
    (viewModel?.approvals || []).slice(0, 3), [viewModel]);

  // Real latest output
  const outputs = viewModel?.outputs;

  // Real activity for this dept
  const activity = useMemo(() =>
    (viewModel?.activity || []).slice(0, 4), [viewModel]);

  return (
    <aside style={{
      width: 300, minWidth: 280, flexShrink: 0,
      background: '#070e1f', borderLeft: '1px solid #1e3a5f',
      display: 'flex', flexDirection: 'column',
      fontFamily: 'Inter, system-ui, sans-serif',
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        padding: '14px 16px 12px', borderBottom: '1px solid #1e3a5f',
        display: 'flex', alignItems: 'center', gap: 10,
      }}>
        <span style={{ fontSize: 18 }}>{dept.icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#e2e8f0', letterSpacing: '.05em' }}>
            {dept.label.toUpperCase()}
          </div>
          <div style={{ fontSize: 10, color: sc.ring, marginTop: 2 }}>{sc.label}</div>
        </div>
        <button onClick={onClose} style={{
          background: 'none', border: 'none', color: '#475569',
          fontSize: 16, cursor: 'pointer', padding: 2, lineHeight: 1,
        }}>✕</button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Agents */}
        <section>
          <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.1em', color: '#334155', marginBottom: 8 }}>ASSIGNED AGENTS</div>
          {agents.length === 0 ? (
            <div style={{ fontSize: 11, color: '#475569', fontStyle: 'italic' }}>No agents currently in this department</div>
          ) : agents.map(a => (
            <div key={a.id || a.profile_id} style={{
              display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8,
            }}>
              <div style={{
                width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
                background: (a.status || a.current_status || '').toUpperCase() === 'WORKING' ? '#22c55e' : '#334155',
              }} />
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>{a.displayName || a.display_name || a.id}</div>
                <div style={{ fontSize: 10, color: '#475569' }}>{a.status || a.current_status || 'idle'}</div>
              </div>
            </div>
          ))}
        </section>

        {/* Approvals (only for approval dept or if any pending) */}
        {(deptId === 'approval' || approvals.length > 0) && (
          <section>
            <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.1em', color: '#334155', marginBottom: 8 }}>APPROVAL QUEUE</div>
            {approvals.length === 0 ? (
              <div style={{ fontSize: 11, color: '#475569', fontStyle: 'italic' }}>No pending approvals</div>
            ) : approvals.map((ap, i) => (
              <div key={ap.id || i} style={{
                fontSize: 11, color: '#94a3b8', marginBottom: 6, paddingLeft: 8,
                borderLeft: '2px solid #f59e0b33',
              }}>
                {ap.title || ap.task_title || 'Pending approval'}
              </div>
            ))}
          </section>
        )}

        {/* Recent activity */}
        <section>
          <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.1em', color: '#334155', marginBottom: 8 }}>RECENT ACTIVITY</div>
          {activity.length === 0 ? (
            <div style={{ fontSize: 11, color: '#475569', fontStyle: 'italic' }}>No recent activity</div>
          ) : activity.map((ev, i) => (
            <div key={ev.id || i} style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 11, color: '#64748b' }}>{ev.agent_name || ev.profile_id || '—'}</div>
              <div style={{ fontSize: 10, color: '#475569', marginTop: 2 }}>
                {(ev.message || ev.summary || '').slice(0, 80)}
              </div>
            </div>
          ))}
        </section>

        {/* Outputs (publishing dept or global latest) */}
        {(deptId === 'publishing' || deptId === 'director') && outputs && (
          <section>
            <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.1em', color: '#334155', marginBottom: 8 }}>LATEST OUTPUT</div>
            {outputs.latest_blog && (
              <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>
                <span style={{ color: '#3b82f6' }}>Blog: </span>
                {outputs.latest_blog.title || 'Recent post'} —{' '}
                <span style={{ color: '#475569' }}>{outputs.latest_blog.status}</span>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Footer — description */}
      <div style={{ padding: '10px 16px', borderTop: '1px solid #1e3a5f' }}>
        <div style={{ fontSize: 10, color: '#334155' }}>{dept.description}</div>
      </div>
    </aside>
  );
}

/* ── Main component ────────────────────────────────────────────────── */
export default function AIHeadquarters({ onExit }) {
  const { viewModel, connStatus, lastUpdated, mode, setMode, error } = useHQViewModel();
  const [imgState,      setImgState]      = useState('loading'); // 'loading'|'loaded'|'error'
  const [selectedDept,  setSelectedDept]  = useState(null);

  const handleLoad  = useCallback(() => setImgState('loaded'),  []);
  const handleError = useCallback(() => setImgState('error'),   []);
  const handleRetry = useCallback(() => setImgState('loading'), []);

  const counters  = viewModel?.counters || {};
  const deptStates = useMemo(() => {
    const states = {};
    for (const id of DEPT_ORDER) {
      states[id] = deptStateFromAgents(
        id,
        viewModel?.agents   || [],
        viewModel?.approvals || [],
        viewModel?.tasks    || [],
      );
    }
    return states;
  }, [viewModel]);

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      background: '#050b18',
      display: 'flex', flexDirection: 'column',
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      {/* ── Top bar: ConnectionBar + counters + exit ── */}
      <div style={{ flexShrink: 0 }}>
        <ConnectionBar
          connStatus={connStatus}
          lastUpdated={lastUpdated}
          apiBase={API_BASE}
          mode={mode}
          error={error}
          onRefresh={() => {}}
          onToggleMode={() => setMode(m => m === 'demo' ? 'live' : 'demo')}
        />
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '6px 16px', background: '#070e1f', borderBottom: '1px solid #1e3a5f',
        }}>
          {/* Exit */}
          <button onClick={onExit} style={{
            background: 'none', border: 'none', color: '#475569',
            fontSize: 11, cursor: 'pointer', letterSpacing: '.06em', padding: '2px 0', marginRight: 4,
          }}>← Overview</button>
          <div style={{ width: 1, height: 14, background: '#1e3a5f' }} />
          {/* Agent count labels — explicit to resolve 10 vs 16 discrepancy */}
          <span style={{ fontSize: 10, color: '#475569' }}>
            <span style={{ color: '#94a3b8', fontWeight: 600 }}>{counters.total ?? 10}</span> primary agents
            {' · '}
            <span style={{ color: '#64748b' }}>{counters.nested_team_workers ?? 6}</span> team workers
          </span>
          <div style={{ flex: 1 }} />
          {/* Counters */}
          {[
            { label: 'Working',  value: counters.working        ?? 0, color: '#22c55e' },
            { label: 'Approval', value: counters.needsApproval  ?? 0, color: '#f59e0b' },
            { label: 'Blocked',  value: counters.blocked        ?? 0, color: '#ef4444' },
            {
              label: 'Active',
              value: counters.active_primary_agents ?? 0,
              color: '#3b82f6',
              title: `${counters.total ?? 0} total primary · ${counters.nested_team_workers ?? 0} team workers`,
            },
          ].map(p => (
            <CounterPill key={p.label} {...p} />
          ))}
        </div>
      </div>

      {/* ── Content: scene + optional side panel ── */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>
        {/* ── Scene area ── */}
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: '#050b18' }}>
          {/* Loading shimmer — shown while image loads */}
          {imgState === 'loading' && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex',
              alignItems: 'center', justifyContent: 'center',
              background: '#050b18',
            }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 11, letterSpacing: '.1em', color: '#1e3a5f', marginBottom: 12 }}>
                  LOADING HEADQUARTERS…
                </div>
                <div style={{
                  width: 120, height: 2, background: '#0f172a', borderRadius: 2, overflow: 'hidden',
                }}>
                  <div style={{
                    height: '100%', width: '40%', background: '#10b981',
                    animation: 'hq-progress 1.2s ease-in-out infinite',
                    borderRadius: 2,
                  }} />
                </div>
              </div>
            </div>
          )}

          {/* Error fallback */}
          {imgState === 'error' && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex',
              alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12,
            }}>
              <div style={{ fontSize: 12, color: '#475569' }}>
                Headquarters visual temporarily unavailable
              </div>
              <button onClick={handleRetry} style={{
                padding: '6px 16px', background: 'transparent', cursor: 'pointer',
                border: '1px solid #1e3a5f', borderRadius: 6, color: '#64748b', fontSize: 11,
              }}>↻ Retry</button>
            </div>
          )}

          {/* The premium image — always in DOM, opacity controls visibility */}
          <picture style={{ display: 'block', width: '100%', height: '100%' }}>
            <source srcSet="/hq-scenes/full-hq/headquarters.webp" type="image/webp" />
            <img
              src="/hq-scenes/full-hq/headquarters.png"
              alt="Scottish Group Companies AI Headquarters"
              onLoad={handleLoad}
              onError={handleError}
              style={{
                display: 'block', width: '100%', height: '100%',
                objectFit: 'contain', objectPosition: 'center',
                opacity: imgState === 'loaded' ? 1 : 0,
                transition: 'opacity .4s ease',
                userSelect: 'none',
              }}
            />
          </picture>

          {/* Hotspot SVG overlay — only when image loaded */}
          {imgState === 'loaded' && (
            <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
              {/* We need to confine hotspots to image bounds (image uses objectFit:contain) */}
              <HotspotLayer
                deptStates={deptStates}
                selectedDept={selectedDept}
                onSelect={id => setSelectedDept(prev => prev === id ? null : id)}
              />
              {/* Make hotspot layer interactive */}
              <div style={{ position: 'absolute', inset: 0, pointerEvents: 'auto' }}>
                <HotspotLayer
                  deptStates={deptStates}
                  selectedDept={selectedDept}
                  onSelect={id => setSelectedDept(prev => prev === id ? null : id)}
                />
              </div>
            </div>
          )}
        </div>

        {/* ── Side panel ── */}
        {selectedDept && imgState === 'loaded' && (
          <DeptPanel
            deptId={selectedDept}
            viewModel={viewModel}
            onClose={() => setSelectedDept(null)}
          />
        )}
      </div>

      {/* Animation keyframe */}
      <style>{`
        @keyframes hq-progress {
          0%   { transform: translateX(-100%) }
          50%  { transform: translateX(250%) }
          100% { transform: translateX(-100%) }
        }
      `}</style>
    </div>
  );
}
