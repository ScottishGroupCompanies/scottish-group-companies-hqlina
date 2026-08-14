import EmptyState from '../components/EmptyState.jsx';
import { useOperationsSelector } from '../app/OperationsProvider.js';
import { buildOperationsScreenModel, CANONICAL_CONTROL_ENABLED, normalizedStatus } from './operationsScreenModels.js';

function AutomationRow({ automation }) {
  const status = normalizedStatus(automation.status);
  const tone = ['failed', 'blocked', 'error'].includes(status) ? 'danger' : status === 'working' ? 'live' : 'muted';
  return <div className="auto-row"><div className="auto-row-head"><strong>{automation.displayName}</strong><span className={`auto-pill auto-pill--${tone}`}>{automation.enabled === false ? 'disabled' : automation.status}</span></div><div className="auto-row-meta">Schedule: {automation.schedule || 'Unavailable'}</div><div className="auto-row-timing"><span>Next<strong>{automation.nextRunAt || 'Unavailable'}</strong></span><span>Last run<strong>{automation.lastRunAt || 'Unavailable'}</strong></span><span>Team<strong>{automation.teamId}</strong></span></div><button disabled={!CANONICAL_CONTROL_ENABLED} title="Control plane not configured">Run unavailable</button></div>;
}

function Group({ title, detail, automations, compatibility = false }) {
  return <section className={compatibility ? 'auto-compatibility' : ''}><div className="auto-section-head"><div><span>{compatibility ? 'Compatibility automations' : 'Official operations'}</span><h3>{title}</h3></div><small>{detail}</small></div>{automations.length ? <div className="auto-grid">{automations.map(automation => <article className={`auto-group${compatibility ? ' auto-group--compatibility' : ''}`} key={automation.id}><AutomationRow automation={automation} /></article>)}</div> : <EmptyState title="No observed automation records" sub="Absence is unavailable, not a verified zero-job state." />}</section>;
}

export default function AutomationsView() {
  const screen = useOperationsSelector(buildOperationsScreenModel);
  if (!screen.available) return <div className="auto-page"><header className="section-head"><div><h2>Automations</h2><p>Canonical schedules and outcomes</p></div><span className="auto-pill">OFFLINE</span></header><EmptyState title="Automation telemetry unavailable" sub="No legacy automation inventory is substituted while offline." /></div>;
  return <div className="auto-page"><header className="section-head"><div><h2>Automations</h2><p>Canonical schedules, outcomes and retry state</p></div><span className={`auto-pill ${screen.mode === 'live' ? 'auto-pill--live' : ''}`}>{screen.mode.toUpperCase()}</span></header><Group title="SGC company automations" detail="SSG, SWT and SHI only" automations={screen.officialAutomations} /><Group compatibility title="Picture Framing Workshop" detail="Non-official operational scope" automations={screen.compatibilityAutomations} /></div>;
}
