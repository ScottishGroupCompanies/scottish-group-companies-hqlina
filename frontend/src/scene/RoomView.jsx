/**
 * RoomView.jsx — Phase E individual room scene.
 *
 * Displays the pre-rendered scene image for the current room state,
 * crossfades on state change, and shows the task inspector panel.
 */
import { useState, useEffect, useRef } from 'react';
import { ROOMS } from './sceneManifest.js';

/* ── Scene image with crossfade ──────────────────────────────────────── */
function SceneImage({ src, alt, color }) {
  const [displayed, setDisplayed] = useState(src);
  const [fading,    setFading]    = useState(false);
  const prev = useRef(src);

  useEffect(() => {
    if (src === prev.current) return;
    setFading(true);
    const t = setTimeout(() => {
      setDisplayed(src);
      setFading(false);
      prev.current = src;
    }, 260);
    return () => clearTimeout(t);
  }, [src]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#0a0f1e' }}>
      {/* Actual scene or gradient placeholder */}
      <SceneFill src={displayed} alt={alt} color={color} opacity={fading ? 0 : 1} />
    </div>
  );
}

function SceneFill({ src, alt, color, opacity = 1 }) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  // Reset on src change
  useEffect(() => { setLoaded(false); setErrored(false); }, [src]);

  return (
    <>
      {/* Gradient placeholder always behind */}
      <div style={{
        position: 'absolute', inset: 0,
        background: `radial-gradient(ellipse at 30% 40%, ${color}22 0%, #050b18 70%)`,
        transition: 'opacity 0.26s',
        opacity: errored || !loaded ? 1 : 0,
      }}>
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 12,
        }}>
          <div style={{ fontSize: 64, opacity: 0.25 }}>🏢</div>
          <div style={{
            fontSize: 11, letterSpacing: '.12em', textTransform: 'uppercase',
            color: color, opacity: 0.6,
          }}>
            {errored ? 'Scene asset not yet loaded' : 'Loading scene…'}
          </div>
        </div>
      </div>
      {/* Real image on top */}
      {src && !errored && (
        <img
          key={src}
          src={src}
          alt={alt}
          onLoad={() => setLoaded(true)}
          onError={() => setErrored(true)}
          style={{
            position: 'absolute', inset: 0,
            width: '100%', height: '100%',
            objectFit: 'cover',
            opacity: loaded ? opacity : 0,
            transition: 'opacity 0.26s',
          }}
        />
      )}
    </>
  );
}

/* ── State pill ────────────────────────────────────────────────────── */
function StatePill({ label, color }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20,
      background: `${color}22`, border: `1px solid ${color}44`,
      color, fontSize: 11, fontWeight: 600, letterSpacing: '.06em',
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, display: 'inline-block' }} />
      {label}
    </span>
  );
}

/* ── Task panel ────────────────────────────────────────────────────── */
function TaskPanel({ room, activeAgents, tasks, roomState, elapsed }) {
  if (!room) return null;
  const stateInfo = room.states[roomState] || room.states.idle;
  const color = room.color;

  return (
    <div style={{
      width: 300, flexShrink: 0,
      background: 'rgba(5,11,24,.92)', backdropFilter: 'blur(8px)',
      borderLeft: '1px solid rgba(255,255,255,.07)',
      display: 'flex', flexDirection: 'column',
      padding: 20, gap: 18, overflowY: 'auto',
    }}>
      {/* Room header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 24 }}>{room.icon}</span>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#f1f5f9' }}>{room.label}</div>
          <StatePill label={stateInfo.label} color={color} />
        </div>
      </div>

      {/* Active agents */}
      {activeAgents.length > 0 && (
        <section>
          <div style={{ fontSize: 10, letterSpacing: '.1em', color: '#475569', marginBottom: 8, textTransform: 'uppercase' }}>
            Active in this room
          </div>
          {activeAgents.map(a => (
            <div key={a.profile_id || a.id} style={{
              padding: '8px 10px', background: 'rgba(255,255,255,.04)',
              borderRadius: 8, marginBottom: 6,
              border: `1px solid ${color}33`,
            }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#e2e8f0' }}>
                {a.display_name || a.profile_id}
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                {a.current_stage || a.current_status || 'idle'}
              </div>
              {a.current_task_title && (
                <div style={{
                  fontSize: 10, color: color, marginTop: 4,
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                }}>
                  {a.current_task_title}
                </div>
              )}
              {elapsed > 0 && (
                <div style={{ fontSize: 10, color: '#475569', marginTop: 2 }}>
                  {Math.floor(elapsed / 60)}m {elapsed % 60}s elapsed
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Recent tasks for this room */}
      {tasks.length > 0 && (
        <section>
          <div style={{ fontSize: 10, letterSpacing: '.1em', color: '#475569', marginBottom: 8, textTransform: 'uppercase' }}>
            Recent tasks
          </div>
          {tasks.slice(0, 4).map(t => (
            <div key={t.id || t.task_id} style={{
              padding: '7px 10px', background: 'rgba(255,255,255,.03)',
              borderRadius: 6, marginBottom: 4, borderLeft: `2px solid ${color}55`,
            }}>
              <div style={{
                fontSize: 11, color: '#94a3b8',
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>
                {t.title || t.task_type || '—'}
              </div>
              <div style={{ fontSize: 10, color: '#475569', marginTop: 2 }}>
                {t.status}
              </div>
            </div>
          ))}
        </section>
      )}

      {activeAgents.length === 0 && tasks.length === 0 && (
        <div style={{ color: '#334155', fontSize: 12, textAlign: 'center', marginTop: 20 }}>
          No active work in this room
        </div>
      )}
    </div>
  );
}

/* ── Main RoomView export ────────────────────────────────────────────── */
export default function RoomView({ roomId, roomState, activeAgents = [], tasks = [], onBack }) {
  const room = ROOMS[roomId];
  if (!room) return null;

  const stateInfo = room.states[roomState] || room.states.idle;
  const [elapsed, setElapsed] = useState(0);

  // Elapsed timer when working
  useEffect(() => {
    if (roomState !== 'working') { setElapsed(0); return; }
    const id = setInterval(() => setElapsed(s => s + 1), 1000);
    return () => clearInterval(id);
  }, [roomState]);

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden' }}>
      {/* Scene area */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <SceneImage src={stateInfo.file} alt={stateInfo.label} color={room.color} />

        {/* Back button */}
        <button
          onClick={onBack}
          style={{
            position: 'absolute', top: 16, left: 16, zIndex: 10,
            background: 'rgba(5,11,24,.85)', backdropFilter: 'blur(6px)',
            border: '1px solid rgba(255,255,255,.12)', borderRadius: 8,
            color: '#94a3b8', fontSize: 12, padding: '6px 14px', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 6,
          }}
        >
          ← HQ Map
        </button>

        {/* Room label overlay */}
        <div style={{
          position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)',
          background: 'rgba(5,11,24,.80)', backdropFilter: 'blur(6px)',
          border: '1px solid rgba(255,255,255,.08)', borderRadius: 8,
          padding: '6px 18px', display: 'flex', alignItems: 'center', gap: 8,
          pointerEvents: 'none',
        }}>
          <span>{room.icon}</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#f1f5f9' }}>{room.label}</span>
          <StatePill label={stateInfo.label} color={room.color} />
        </div>
      </div>

      {/* Inspector panel */}
      <TaskPanel
        room={room}
        activeAgents={activeAgents}
        tasks={tasks}
        roomState={roomState}
        elapsed={elapsed}
      />
    </div>
  );
}
