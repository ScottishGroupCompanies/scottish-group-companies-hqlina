import { useState, useEffect } from 'react';

// Presentation Safe Mode — only these routes are shown in navigation.
// Hidden legacy routes remain in the codebase but are omitted from the sidebar and are
// redirected to Overview if opened directly. See PRESENTATION_ROUTES in
// ModernHQ.jsx for the matching route guard.
export const PRESENTATION_MODE = true;

const ALL_SECTIONS = [
  { id: 'command-center',   label: 'Command Center', group: 'Command' },
  { id: 'agent-world',      label: 'Agent World', group: 'Command' },
  { id: 'agents',           label: 'Agents', group: 'Command' },
  { id: 'tasks',            label: 'Tasks', group: 'Command' },
  { id: 'approvals',        label: 'Approvals', group: 'Command' },
  { id: 'automations',      label: 'Automations', group: 'Operations' },
  { id: 'content-pipeline', label: 'Content', group: 'Operations' },
  { id: 'companies',        label: 'Companies', group: 'Operations' },
  { id: 'teams',            label: 'Teams', group: 'Operations' },
  { id: 'models',           label: 'Costs & Models', group: 'Intelligence' },
  { id: 'activity',         label: 'Activity', group: 'Intelligence' },
];

const PRESENTATION_SECTION_IDS = ['command-center', 'agent-world', 'overview', 'companies', 'teams', 'agents', 'tasks', 'automations', 'content-pipeline', 'approvals', 'models', 'activity'];

const SECTIONS = PRESENTATION_MODE
  ? ALL_SECTIONS.filter(s => PRESENTATION_SECTION_IDS.includes(s.id))
  : ALL_SECTIONS;

export default function Sidebar({ active, onNavigate, approvalCount }) {
  const groups = ['Command', 'Operations', 'Intelligence'];

  return (
    <nav className="app-sidebar" aria-label="Primary navigation">
      <div className="sidebar-brand"><span className="sidebar-mark">SG</span><span>Scottish Group<small>Headquarters</small></span></div>
      <div className="sidebar-nav">
        {groups.map(group => <div className={`sidebar-group sidebar-group--${group.toLowerCase()}`} key={group}>
          <div className="sidebar-group-label">{group}</div>
          <ul>
            {SECTIONS.filter(section => section.group === group).map(section => {
              const isActive = section.id === active;
              const badge = section.id === 'approvals' && approvalCount > 0 ? approvalCount : null;
              return <li key={section.id}><button type="button" className={isActive ? 'is-active' : ''} onClick={() => onNavigate(section.id)} aria-current={isActive ? 'page' : undefined}><span>{section.label}</span>{badge && <span className="sidebar-badge">{badge}</span>}</button></li>;
            })}
          </ul>
        </div>)}
      </div>
      <div className="sidebar-foot">Agent Operations OS</div>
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

export function Topbar({ apiOnline, dbAvailable, lastPoll, freshnessStatus, snapshotGeneratedAt, operationalStatus, onRefresh, commandBar, onSignOut }) {
  const rawStatus = String(operationalStatus?.label || freshnessStatus || 'OFFLINE');
  const displayStatus = rawStatus === 'UNAVAILABLE' ? 'OFFLINE' : rawStatus;
  const status = displayStatus.toLowerCase();
  return (
    <header className="app-topbar">
      {commandBar}
      <div className={`topbar-status topbar-status--${status}`} title={operationalStatus?.reason || 'Operational status'}><i />{displayStatus}</div>
      <button className="topbar-refresh" type="button" onClick={onRefresh} title="Refresh operational data" aria-label="Refresh operational data">Refresh</button>
      <button className="topbar-signout" type="button" onClick={onSignOut}>Sign out</button>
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
    <div className="command-trigger">
      <input
        type="search"
        value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search or run a command"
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
        aria-label="Search or run a command"
      />
      {open && q && results.length > 0 && (
        <div className="command-results">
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
