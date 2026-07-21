import { useState, useEffect } from 'react';
import ConnectionStatus from '../components/ConnectionStatus.jsx';

const SECTIONS = [
  { id: 'overview',    label: 'Overview',    icon: '◉' },
  { id: 'agents',      label: 'Agents',      icon: '◇' },
  { id: 'tasks',       label: 'Tasks',       icon: '☷' },
  { id: 'approvals',   label: 'Approvals',   icon: '?' },
  { id: 'models',      label: 'Models & Usage', icon: '⌬' },
  { id: 'automations', label: 'Automations', icon: '⌚' },
  { id: 'reports',     label: 'Reports',     icon: '◧' },
  { id: 'activity',    label: 'Activity',    icon: '⌁' },
  { id: 'settings',    label: 'Settings',    icon: '⚙' },
];

// Specialized teams — rendered as a collapsible group below main nav
const TEAMS = [
  { id: 'ssg-pipeline', label: 'SSG Blog Team',      icon: '✦', dotColor: '#3b82f6' },
  { id: 'pfw-pipeline', label: 'PFW Content Team',   icon: '✦', dotColor: '#7c3aed' },
];

// Mission Control — dedicated full-page entry
const MISSION = { id: 'mission-control', label: 'Mission Control', icon: '⊛' };
// Phase E: scene-based HQ (primary visual)
const HQ_SCENE = { id: 'hq-scene', label: 'HQ Simulator', icon: '🏢' };
// Phase D: procedural simulator — archived as Experimental Simulator
const SIMULATOR = { id: 'hq-simulator', label: 'Experimental Simulator', icon: '⬡' };

export default function Sidebar({ active, onNavigate, approvalCount }) {
  const [teamsOpen, setTeamsOpen] = useState(true);
  const isTeamActive = TEAMS.some(t => t.id === active);

  return (
    <nav className="app-sidebar" style={{
      background: 'var(--bg-elevated)',
      borderRight: '1px solid var(--border)',
      padding: 'var(--sp-4) var(--sp-2)',
    }}>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {SECTIONS.map(s => {
          const isActive = s.id === active;
          const badge = s.id === 'approvals' && approvalCount > 0 ? approvalCount : null;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onNavigate(s.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  width: '100%', padding: '8px 12px',
                  fontSize: 'var(--fs-sm)', fontWeight: isActive ? 600 : 500,
                  color: isActive ? 'var(--accent)' : 'var(--text)',
                  background: isActive ? 'var(--accent-soft)' : 'transparent',
                  border: 'none', borderRadius: 'var(--radius-sm)', textAlign: 'left',
                }}
                onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'var(--bg-hover)'; }}
                onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
              >
                <span aria-hidden style={{ width: 18, textAlign: 'center', color: isActive ? 'var(--accent)' : 'var(--text-muted)' }}>
                  {s.icon}
                </span>
                <span style={{ flex: 1 }}>{s.label}</span>
                {badge && (
                  <span style={{ background: 'var(--danger)', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 999 }}>
                    {badge}
                  </span>
                )}
              </button>
            </li>
          );
        })}

        {/* ── Specialized Teams group ─────────────────────────────── */}
        <li style={{ marginTop: 8 }}>
          <div style={{ height: 1, background: 'var(--border)', margin: '4px 8px 6px', opacity: .45 }} />
          <button
            type="button"
            onClick={() => setTeamsOpen(o => !o)}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              width: '100%', padding: '6px 12px',
              fontSize: 10, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase',
              color: isTeamActive ? '#7c3aed' : 'var(--text-muted)',
              background: 'transparent', border: 'none', cursor: 'pointer', borderRadius: 'var(--radius-sm)',
            }}
          >
            <span style={{ flex: 1 }}>Specialized Teams</span>
            <span style={{ fontSize: 9, opacity: .6 }}>{teamsOpen ? '▾' : '▸'}</span>
          </button>

          {teamsOpen && (
            <ul style={{ listStyle: 'none', margin: 0, padding: '2px 0 0 8px', display: 'flex', flexDirection: 'column', gap: 1 }}>
              {TEAMS.map(t => {
                const isActive = t.id === active;
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(t.id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        width: '100%', padding: '7px 10px',
                        fontSize: 'var(--fs-sm)', fontWeight: isActive ? 600 : 500,
                        color: isActive ? '#7c3aed' : 'var(--text)',
                        background: isActive ? '#f5f3ff' : 'transparent',
                        border: 'none', borderRadius: 'var(--radius-sm)', textAlign: 'left',
                      }}
                      onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'var(--bg-hover)'; }}
                      onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
                    >
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: t.dotColor, flexShrink: 0 }} />
                      <span style={{ flex: 1 }}>{t.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </li>
      </ul>

      {/* HQ Scene (Phase E) — primary visual entry */}
      <div style={{ marginTop: 'auto', padding: '8px 8px 4px', borderTop: '1px solid #1e3a5f', display:'flex', flexDirection:'column', gap:4 }}>
        <button
          type="button"
          onClick={() => onNavigate(HQ_SCENE.id)}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            width: '100%', padding: '9px 12px',
            fontSize: 'var(--fs-sm)', fontWeight: active === HQ_SCENE.id ? 700 : 600,
            color: active === HQ_SCENE.id ? '#86efac' : '#10b981',
            background: active === HQ_SCENE.id ? '#064e3b' : 'transparent',
            border: '1px solid #064e3b', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
            letterSpacing: '.04em',
          }}
        >
          <span style={{ fontSize: 14 }}>{HQ_SCENE.icon}</span>
          <span style={{ flex: 1 }}>{HQ_SCENE.label}</span>
          {active !== HQ_SCENE.id && <span style={{ fontSize: 9, background: '#10b981', color: '#000', padding: '1px 5px', borderRadius: 3, fontWeight: 700 }}>NEW</span>}
        </button>
        <button
          type="button"
          onClick={() => onNavigate(MISSION.id)}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            width: '100%', padding: '9px 12px',
            fontSize: 'var(--fs-sm)', fontWeight: active === MISSION.id ? 700 : 600,
            color: active === MISSION.id ? '#93c5fd' : '#3b82f6',
            background: active === MISSION.id ? '#0d1f3c' : 'transparent',
            border: '1px solid #1e3a5f', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
            letterSpacing: '.04em',
          }}
        >
          <span style={{ fontSize: 14 }}>{MISSION.icon}</span>
          <span style={{ flex: 1 }}>{MISSION.label}</span>
        </button>
        {/* Archived experimental renderer */}
        <button
          type="button"
          onClick={() => onNavigate(SIMULATOR.id)}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            width: '100%', padding: '6px 12px',
            fontSize: 10, fontWeight: 500,
            color: '#334155',
            background: 'transparent',
            border: 'none', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
            letterSpacing: '.04em',
          }}
        >
          <span style={{ fontSize: 12, opacity: .5 }}>{SIMULATOR.icon}</span>
          <span style={{ flex: 1, opacity: .5 }}>{SIMULATOR.label}</span>
        </button>
      </div>
    </nav>
  );
}

export function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span style={{
      fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-sm)',
      color: 'var(--text)',
    }}>
      {now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
      {' · '}
      {now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
    </span>
  );
}

export function Topbar({ apiOnline, dbAvailable, lastPoll, onRefresh, commandBar }) {
  return (
    <header className="app-topbar" style={{
      display: 'flex', alignItems: 'center', gap: 16,
      padding: '0 var(--sp-5)',
      background: 'var(--bg-elevated)',
      borderBottom: '1px solid var(--border)',
      height: 'var(--topbar-h)',
      boxShadow: '0 1px 0 rgba(15,23,42,.02)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{
          width: 30, height: 30, borderRadius: 8,
          background: 'linear-gradient(135deg, #2E6B30 0%, #B8824A 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15,
          boxShadow: '0 1px 3px rgba(15,23,42,.15)',
        }}>S</div>
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'var(--fs-md)', lineHeight: 1.1 }}>
            Scottish Group · HQ
          </div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '.08em', textTransform: 'uppercase' }}>
            Agent Operations Center
          </div>
        </div>
      </div>
      {commandBar}
      <ConnectionStatus apiOnline={apiOnline} dbAvailable={dbAvailable} lastPoll={lastPoll} />
      <button type="button" onClick={onRefresh} title="Refresh now"
        style={{ width: 32, height: 32, padding: 0, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        ↻
      </button>
      <Clock />
    </header>
  );
}

export function CommandBar({ agents, tasks, companies, onJump }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const results = [];
  if (q.trim()) {
    const needle = q.toLowerCase();
    for (const a of (agents || []).slice(0, 6)) {
      if (
        a.profile_id?.toLowerCase().includes(needle) ||
        a.display_name?.toLowerCase().includes(needle) ||
        a.role?.toLowerCase().includes(needle)
      ) {
        results.push({ kind: 'agent', label: a.display_name, sub: `${a.profile_id} · ${a.brand}`, id: a.profile_id });
      }
    }
    for (const t of (tasks || []).slice(0, 6)) {
      if (t.title?.toLowerCase().includes(needle)) {
        results.push({ kind: 'task', label: t.title.slice(0, 60), sub: `${t.assignee} · ${t.status}`, id: t.task_id });
      }
    }
    for (const c of (companies || []).slice(0, 5)) {
      if (c.name?.toLowerCase().includes(needle) || c.short_code?.toLowerCase().includes(needle)) {
        results.push({ kind: 'company', label: c.name, sub: c.short_code, id: c.name });
      }
    }
  }

  return (
    <div style={{ position: 'relative', flex: 1, maxWidth: 480 }}>
      <input
        type="search"
        value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Assign a task, search an agent, open a report…"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(results.length - 1, a + 1)); }
          if (e.key === 'ArrowUp')   { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
          if (e.key === 'Enter' && results[active]) {
            const r = results[active];
            if (r.kind === 'agent')    onJump?.('agent', r.id);
            if (r.kind === 'task')     onJump?.('task', r.id);
            if (r.kind === 'company')  onJump?.('company', r.id);
            setQ(''); setOpen(false);
          }
          if (e.key === 'Escape') { setQ(''); setOpen(false); }
        }}
        style={{ width: '100%', padding: '8px 12px', borderRadius: 8 }}
      />
      {open && q && results.length > 0 && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          boxShadow: 'var(--shadow-lg)',
          zIndex: 30,
          overflow: 'hidden',
        }}>
          {results.map((r, i) => (
            <button
              key={`${r.kind}-${r.id}-${i}`}
              type="button"
              onMouseDown={() => {
                if (r.kind === 'agent')    onJump?.('agent', r.id);
                if (r.kind === 'task')     onJump?.('task', r.id);
                if (r.kind === 'company')  onJump?.('company', r.id);
                setQ(''); setOpen(false);
              }}
              onMouseEnter={() => setActive(i)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                padding: '8px 12px',
                background: i === active ? 'var(--bg-hover)' : 'transparent',
                border: 'none', borderRadius: 0,
                textAlign: 'left', cursor: 'pointer',
              }}
            >
              <span style={{
                fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4,
                background: 'var(--bg-subtle)', color: 'var(--text-muted)',
                textTransform: 'uppercase', letterSpacing: '.04em',
                minWidth: 60, textAlign: 'center',
              }}>{r.kind}</span>
              <span style={{ flex: 1, fontSize: 'var(--fs-sm)', color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {r.label}
              </span>
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>{r.sub}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}