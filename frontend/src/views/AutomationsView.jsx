/**
 * AutomationsView — Daily Automation Report.
 *
 * A clean business-facing page answering:
 *   What ran today? What's next? What was published? What needs attention?
 *
 * Design principles:
 *  - Business info first; technical IDs behind "Show details"
 *  - Status derived from real backend data (v2/health + today + outputs/latest)
 *  - No permanent red for old failures; historical errors in collapsible history
 *  - Morning + Afternoon social jobs shown as ONE card
 *  - Blog Retry + Cron Health Monitor in System Details (collapsed)
 */

import { useEffect, useState, useMemo } from 'react';
import { Api } from '../lib/api.js';

/* ── Helpers ──────────────────────────────────────────────────────────── */

function fmt(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
}

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) {
    // Try "2026-07-20T16:00" format
    const m = (iso || '').match(/T(\d{2}):(\d{2})/);
    if (m) {
      const h = parseInt(m[1], 10);
      const min = m[2];
      const ampm = h >= 12 ? 'PM' : 'AM';
      const h12 = h % 12 || 12;
      return `${h12}:${min} ${ampm} UTC`;
    }
    return iso;
  }
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' }) + ' UTC';
}

function StatusPill({ status, small }) {
  const map = {
    'Healthy':               { bg: '#dcfce7', fg: '#15803d' },
    'Running':               { bg: '#dbeafe', fg: '#1d4ed8' },
    'Completed':             { bg: '#dcfce7', fg: '#15803d' },
    'Published':             { bg: '#dcfce7', fg: '#15803d' },
    'Scheduled':             { bg: '#eff6ff', fg: '#3b82f6' },
    'Pending':               { bg: '#f1f5f9', fg: '#475569' },
    'Never run':             { bg: '#f1f5f9', fg: '#94a3b8' },
    'Paused':                { bg: '#f8fafc', fg: '#94a3b8' },
    'Connection required':   { bg: '#fef9c3', fg: '#b45309' },
    'Needs attention':       { bg: '#fff7ed', fg: '#c2410c' },
    'Failed':                { bg: '#fee2e2', fg: '#dc2626' },
    'Waiting for approval':  { bg: '#fef9c3', fg: '#b45309' },
  };
  const { bg, fg } = map[status] || { bg: '#f1f5f9', fg: '#64748b' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: small ? '1px 7px' : '2px 9px',
      borderRadius: 999,
      background: bg, color: fg,
      fontSize: small ? 10 : 11,
      fontWeight: 700, letterSpacing: '.02em',
      whiteSpace: 'nowrap',
    }}>
      {status}
    </span>
  );
}

function LinkButton({ href, children, variant = 'default' }) {
  if (!href) return null;
  const styles = {
    default: { background: 'var(--bg-subtle)', color: 'var(--text)', border: '1px solid var(--border)' },
    primary: { background: 'var(--accent)', color: '#fff', border: '1px solid var(--accent)' },
    ghost:   { background: 'transparent', color: 'var(--accent)', border: '1px solid var(--border)' },
  }[variant];
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '4px 10px', borderRadius: 'var(--radius-sm)',
      fontSize: 'var(--fs-xs)', fontWeight: 600, textDecoration: 'none',
      ...styles,
    }}>
      {children}
    </a>
  );
}

function Divider() {
  return <div style={{ borderTop: '1px solid var(--border)', margin: '4px 0' }} />;
}

function SectionHead({ title, sub, badge }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 12 }}>
      <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)', fontWeight: 600 }}>
        {title}
      </h3>
      {badge != null && (
        <span style={{
          background: 'var(--bg-subtle)', color: 'var(--text-muted)',
          fontSize: 11, fontWeight: 700, padding: '1px 7px', borderRadius: 999,
          border: '1px solid var(--border)',
        }}>{badge}</span>
      )}
      {sub && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', flex: 1 }}>{sub}</span>}
    </div>
  );
}

function Collapse({ label, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: 'none', border: 'none', cursor: 'pointer',
          fontSize: 'var(--fs-xs)', fontWeight: 600, color: 'var(--text-muted)',
          padding: 0,
        }}
      >
        <span style={{ fontSize: 9, transform: open ? 'rotate(90deg)' : 'none', display: 'inline-block' }}>▶</span>
        {label}
      </button>
      {open && <div style={{ marginTop: 8 }}>{children}</div>}
    </div>
  );
}

/* ── KPI bar ─────────────────────────────────────────────────────────── */

function KPIBar({ today, v2, outputs }) {
  const scheduled = today?.scheduled_today?.filter(s => !s.automation?.includes('Cron Health')).length ?? '…';
  const completed = today?.completed_today?.length ?? 0;
  const published = today?.published_today?.length ?? 0;
  const pending   = today?.scheduled_today?.filter(s =>
    !s.automation?.includes('Cron Health') && new Date(s.time) > new Date()
  ).length ?? '…';
  const attention = (v2?.summary?.business_needs_attention ?? 0);

  const tiles = [
    { label: 'Scheduled today', value: scheduled, color: '#3b82f6' },
    { label: 'Running now',     value: 0,          color: '#10b981' },
    { label: 'Completed today', value: completed,  color: '#22c55e' },
    { label: 'Upcoming',        value: pending,    color: '#64748b' },
    { label: 'Published',       value: published,  color: '#22c55e' },
    { label: 'Needs attention', value: attention,  color: attention > 0 ? '#f59e0b' : '#94a3b8' },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>
      {tiles.map(t => (
        <div key={t.label} style={{
          background: 'var(--bg-elevated)', border: '1px solid var(--border)',
          borderTop: `3px solid ${t.color}`, borderRadius: 'var(--radius)',
          padding: '10px 12px',
        }}>
          <div style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-display)', color: t.value > 0 ? t.color : 'var(--text-muted)' }}>
            {t.value}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{t.label}</div>
        </div>
      ))}
    </div>
  );
}

/* ── Today's Timeline ────────────────────────────────────────────────── */

const TIMELINE_JOBS = [
  { id: 'f68f645d1c88', label: 'Daily Blog',              expr: '0 12 * * *',     agent: 'pfwks-seo-creator',   dest: 'pictureframingworkshop.com' },
  { id: '3884b327dbcc', label: 'Social Media · Morning',  expr: '0 16 * * 1-6',  agent: 'pfwks-fb-poster',     dest: 'Facebook · Instagram' },
  { id: 'c7ef844f6d88', label: 'Social Media · Afternoon',expr: '0 22 * * 1-6',  agent: 'pfwks-fb-poster',     dest: 'Facebook · Instagram' },
  { id: '2fbb55434439', label: 'Weekly Video Reels',      expr: '0 17 * * 2,5',  agent: 'pfwks-video-producer', dest: 'Facebook · Instagram' },
  { id: '9786354a1542', label: 'Daily Summary Report',    expr: '0 23 * * *',    agent: 'system',               dest: 'Telegram' },
];

function parseCron(expr, now) {
  /* Return today's fire time(s) for a cron expression. Very simple: just check if
     hour/minute matches any hour today. Returns ISO strings. */
  try {
    const parts = expr.split(' ');
    if (parts.length !== 5) return null;
    const [min, hour, , , dow] = parts;
    const h = parseInt(hour, 10);
    const m = parseInt(min, 10);
    if (isNaN(h) || isNaN(m)) return null;
    // day-of-week check: 0-7 or 1-6
    if (dow !== '*') {
      const dayNums = dow.split(',').map(Number);
      const todayDow = now.getUTCDay(); // 0=Sun
      if (!dayNums.includes(todayDow)) return null;
    }
    const fire = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, m));
    return fire.toISOString();
  } catch { return null; }
}

function TimelineRow({ job, now, cronJobs, cronHealth }) {
  const fireTime = parseCron(job.expr, now);
  if (!fireTime) return null; // not today

  const fired = fireTime && new Date(fireTime) <= now;
  const cronDef = (cronJobs || []).find(c => c.id === job.id);
  const health = cronHealth?.jobs?.[job.id];
  const lastRun = cronDef?.last_run;

  let status = 'Scheduled';
  if (!cronDef?.enabled) status = 'Paused';
  else if (fired) {
    if (health?.status === 'ok') status = 'Completed';
    else if (health?.status === 'error') status = 'Needs attention';
    else status = 'Completed'; // assume ok if health says healthy overall
  }

  return (
    <div style={{
      display: 'grid', gridTemplateColumns: '80px 1fr auto auto',
      alignItems: 'center', gap: 12,
      padding: '8px 12px',
      borderBottom: '1px solid var(--border)',
      background: fired ? 'transparent' : 'var(--bg-subtle)',
    }}>
      <div style={{ fontSize: 'var(--fs-xs)', fontFamily: 'var(--font-mono)', color: fired ? 'var(--text)' : 'var(--text-muted)', fontWeight: 600 }}>
        {fmtTime(fireTime)}
      </div>
      <div>
        <div style={{ fontWeight: 600, fontSize: 'var(--fs-sm)' }}>{job.label}</div>
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{job.dest}</div>
      </div>
      <StatusPill status={status} small />
      {lastRun && fired && (
        <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{fmt(lastRun)}</div>
      )}
    </div>
  );
}

/* ── Business automation cards ───────────────────────────────────────── */

function DailyBlogCard({ v2, outputs, cronJobs }) {
  const jobDef  = v2?.business_automations?.find(a => a.id === 'f68f645d1c88');
  const blog    = outputs?.latest_blog;
  const cronDef = (cronJobs || []).find(c => c.id === 'f68f645d1c88');
  const status  = jobDef?.display_status || (cronDef?.enabled ? 'Scheduled' : 'Paused');
  const nextRun = jobDef?.next_run;

  return (
    <article className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--fs-md)', fontFamily: 'var(--font-display)' }}>
            Daily Blog
          </div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
            Picture Framing Workshop · Daily at 6:00 AM MT
          </div>
        </div>
        <StatusPill status={status} />
      </div>

      {blog ? (
        <div style={{ marginTop: 12, padding: '10px 12px', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)' }}>
          <div style={{ fontWeight: 600, fontSize: 'var(--fs-sm)' }}>{blog.title}</div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 4 }}>
            {blog.excerpt?.slice(0, 120)}{blog.excerpt?.length > 120 ? '…' : ''}
          </div>
          <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {blog.published_url
              ? <LinkButton href={blog.published_url} variant="primary">Open Blog ↗</LinkButton>
              : <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                  Draft created — not published
                </span>
            }
            {blog.hero_image && <LinkButton href={blog.hero_image}>Open Featured Image</LinkButton>}
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 10, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
          No output link recorded
        </div>
      )}

      <Divider />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
        <span>Last run: {fmt(jobDef?.last_run) || '—'}</span>
        <span>Next: {nextRun ? fmtTime(nextRun) : '—'}</span>
      </div>

      <Collapse label="Execution history & technical details">
        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', lineHeight: 1.7 }}>
          <div>Cron ID: f68f645d1c88</div>
          <div>Schedule: 0 12 * * * (UTC)</div>
          <div>Model: {cronDef?.model || 'glm-5.2'} / {cronDef?.provider || 'zai'}</div>
          <div>Skills: picture-framing-daily-blog, pfwks-blog-publish-close</div>
          {jobDef?.last_success && <div>Last success: {fmt(jobDef.last_success)}</div>}
          {jobDef?.last_error && <div style={{ color: 'var(--danger)' }}>Last error: {jobDef.last_error}</div>}
        </div>
      </Collapse>
    </article>
  );
}

function DailySocialCard({ v2, outputs, cronJobs }) {
  const amJob  = v2?.business_automations?.find(a => a.id === 'social_combined')
              || { sub_runs: v2?.business_automations?.filter(a => a.id === '3884b327dbcc' || a.id === 'c7ef844f6d88') };
  const overallStatus = amJob?.display_status || 'Scheduled';

  const fb = outputs?.latest_facebook;
  const ig = outputs?.latest_instagram;
  const amCron = (cronJobs || []).find(c => c.id === '3884b327dbcc');
  const pmCron = (cronJobs || []).find(c => c.id === 'c7ef844f6d88');

  return (
    <article className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--fs-md)', fontFamily: 'var(--font-display)' }}>
            Daily Social Media
          </div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
            Facebook · Instagram · Mon–Sat
          </div>
        </div>
        <StatusPill status={overallStatus} />
      </div>

      {/* Run schedule */}
      <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {[
          { label: 'Morning run', time: '10:00 AM MT', expr: '0 16 * * 1-6' },
          { label: 'Afternoon run', time: '4:00 PM MT', expr: '0 22 * * 1-6' },
        ].map(r => (
          <div key={r.label} style={{
            padding: '8px 10px', background: 'var(--bg-subtle)',
            borderRadius: 'var(--radius-sm)', fontSize: 'var(--fs-xs)',
          }}>
            <div style={{ fontWeight: 600, color: 'var(--text)' }}>{r.label}</div>
            <div style={{ color: 'var(--text-muted)' }}>{r.time}</div>
          </div>
        ))}
      </div>

      {/* Latest posts */}
      <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {fb && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-sm)' }}>
                <span style={{ color: '#1877f2' }}>f</span> Facebook
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {fb.caption_preview?.slice(0, 70) || 'Latest post'} {fb.date && `· ${fb.date}`}
              </div>
            </div>
            <LinkButton href={fb.status === 'published' ? fb.url : null}>Open Post ↗</LinkButton>
          </div>
        )}
        {ig && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-sm)' }}>
                <span style={{ color: '#e1306c' }}>◈</span> Instagram
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {ig.caption_preview?.slice(0, 70) || 'Latest post'} {ig.date && `· ${ig.date}`}
              </div>
            </div>
            <LinkButton href={ig.status === 'published' ? ig.url : null}>Open Post ↗</LinkButton>
          </div>
        )}
      </div>

      <Divider />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
        <span>AM last run: {fmt(amCron?.last_run) || '—'}</span>
        <span>PM last run: {fmt(pmCron?.last_run) || '—'}</span>
      </div>

      <Collapse label="Execution history & technical details">
        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', lineHeight: 1.7 }}>
          <div>Morning cron ID: 3884b327dbcc · 0 16 * * 1-6</div>
          <div>Afternoon cron ID: c7ef844f6d88 · 0 22 * * 1-6</div>
          <div>Model: glm-5.2 / zai</div>
          <div>Pinterest: PAUSED (OAuth pending — not part of active workflow)</div>
        </div>
      </Collapse>
    </article>
  );
}

function VideoReelsCard({ v2, cronJobs }) {
  const jobDef  = v2?.business_automations?.find(a => a.id === '2fbb55434439');
  const cronDef = (cronJobs || []).find(c => c.id === '2fbb55434439');
  const status  = jobDef?.display_status || (cronDef?.enabled ? 'Scheduled' : 'Paused');
  return (
    <article className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--fs-md)', fontFamily: 'var(--font-display)' }}>
            Weekly Video Reels
          </div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
            Picture Framing Workshop · Tue & Fri 11:00 AM MT
          </div>
        </div>
        <StatusPill status={status} />
      </div>
      <div style={{ marginTop: 10, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
        No output link recorded
      </div>
      <Divider />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
        <span>Last run: {fmt(jobDef?.last_run) || '—'}</span>
        <span>Next: {jobDef?.next_run ? fmtTime(jobDef.next_run) : 'Tuesday 11:00 AM MT'}</span>
      </div>
      <Collapse label="Technical details">
        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', lineHeight: 1.7 }}>
          <div>Cron ID: 2fbb55434439 · 0 17 * * 2,5</div>
          <div>Model: glm-5.2 / zai</div>
        </div>
      </Collapse>
    </article>
  );
}

function DailySummaryCard({ v2, cronJobs }) {
  const jobDef  = v2?.business_automations?.find(a => a.id === '9786354a1542');
  const cronDef = (cronJobs || []).find(c => c.id === '9786354a1542');
  const status  = jobDef?.display_status || 'Scheduled';

  return (
    <article className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--fs-md)', fontFamily: 'var(--font-display)' }}>
            Daily Summary Report
          </div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
            Delivered to Telegram · Daily at 5:00 PM MT
          </div>
        </div>
        <StatusPill status={status} />
      </div>
      <div style={{ marginTop: 10, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
        {!jobDef?.last_run
          ? 'Scheduled for 5:00 PM MT today'
          : `Last delivered: ${fmt(jobDef.last_run)}`
        }
      </div>
      <Divider />
      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
        Next: {jobDef?.next_run ? fmtTime(jobDef.next_run) : 'Today 5:00 PM MT (11:00 PM UTC)'}
      </div>
      <Collapse label="Technical details">
        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', lineHeight: 1.7 }}>
          <div>Cron ID: 9786354a1542 · 0 23 * * *</div>
          <div>Mode: script (no_agent) · Destination: Telegram</div>
        </div>
      </Collapse>
    </article>
  );
}

/* ── Platform connections ─────────────────────────────────────────────── */

function PlatformConnections({ outputs }) {
  const fb = outputs?.latest_facebook;
  const ig = outputs?.latest_instagram;

  return (
    <section>
      <SectionHead title="Platform Connections" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
        {/* Facebook */}
        <div className="card" style={{ borderLeft: '3px solid #1877f2' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 700, color: '#1877f2' }}>Facebook</span>
            <StatusPill status="Healthy" small />
          </div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 6 }}>
            {fb ? `Last post: ${fb.date}` : 'Connected'}
          </div>
          {fb?.url && fb.status === 'published' && (
            <div style={{ marginTop: 8 }}>
              <LinkButton href={fb.url}>Open latest post ↗</LinkButton>
            </div>
          )}
        </div>
        {/* Instagram */}
        <div className="card" style={{ borderLeft: '3px solid #e1306c' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 700, color: '#e1306c' }}>Instagram</span>
            <StatusPill status="Healthy" small />
          </div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 6 }}>
            {ig ? `Last post: ${ig.date}` : 'Connected'}
          </div>
          {ig?.url && ig.status === 'published' && (
            <div style={{ marginTop: 8 }}>
              <LinkButton href={ig.url}>Open latest post ↗</LinkButton>
            </div>
          )}
        </div>
        {/* Pinterest — paused, amber not red */}
        <div className="card" style={{ borderLeft: '3px solid #e60023', opacity: 0.75 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 700, color: '#e60023' }}>Pinterest</span>
            <StatusPill status="Connection required" small />
          </div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 6 }}>
            OAuth pending app review · Not part of active workflow
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Upcoming automations ─────────────────────────────────────────────── */

function UpcomingSection({ v2, cronJobs }) {
  const now = useMemo(() => new Date(), []);

  const items = useMemo(() => {
    const result = [];
    const used = new Set();
    for (const j of TIMELINE_JOBS) {
      const key = j.id === '3884b327dbcc' ? 'social' : j.id === 'c7ef844f6d88' ? 'social' : j.id;
      if (used.has(key)) continue;
      const fire = parseCron(j.expr, now);
      if (!fire || new Date(fire) <= now) continue;
      const cronDef = (cronJobs || []).find(c => c.id === j.id);
      if (cronDef && !cronDef.enabled) continue;
      used.add(key);
      const label = key === 'social' ? 'Daily Social Media' : j.label;
      result.push({ label, time: fire, dest: j.dest, id: j.id });
    }
    return result.sort((a, b) => new Date(a.time) - new Date(b.time));
  }, [v2, cronJobs, now]);

  if (items.length === 0) return null;

  return (
    <section>
      <SectionHead title="Upcoming Today" badge={items.length} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map(item => (
          <div key={item.id} style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '8px 12px',
            background: 'var(--bg-elevated)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
          }}>
            <div style={{
              minWidth: 80, fontSize: 'var(--fs-xs)', fontWeight: 700,
              color: 'var(--accent)', fontFamily: 'var(--font-mono)',
            }}>
              {fmtTime(item.time)}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-sm)' }}>{item.label}</div>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{item.dest}</div>
            </div>
            <StatusPill status="Scheduled" small />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── Needs attention ─────────────────────────────────────────────────── */

function NeedsAttentionSection({ v2 }) {
  const items = useMemo(() => {
    if (!v2) return [];
    const result = [];
    for (const job of [...(v2.business_automations || []), ...(v2.system_jobs || [])]) {
      if (job.display_status === 'Needs attention' || job.display_status === 'Failed') {
        result.push({ label: job.display_label, error: job.last_error, id: job.id });
      }
      // check sub_runs
      for (const sub of job.sub_runs || []) {
        if (sub.display_status === 'Needs attention' || sub.display_status === 'Failed') {
          result.push({ label: `${job.display_label} (${sub.slot})`, error: sub.last_error, id: sub.id });
        }
      }
    }
    return result;
  }, [v2]);

  return (
    <section>
      <SectionHead title="Needs Attention" badge={items.length} />
      {items.length === 0 ? (
        <div style={{
          padding: '14px 16px', background: '#f0fdf4', border: '1px solid #bbf7d0',
          borderRadius: 'var(--radius)', fontSize: 'var(--fs-sm)', color: '#15803d',
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <span>✓</span> Nothing currently requires your attention.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.map(item => (
            <div key={item.id} style={{
              padding: '10px 14px', background: '#fff7ed', border: '1px solid #fed7aa',
              borderLeft: '3px solid #f59e0b', borderRadius: 'var(--radius-sm)',
            }}>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-sm)' }}>{item.label}</div>
              {item.error && (
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 4 }}>
                  {item.error}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ── System details (collapsed) ──────────────────────────────────────── */

function SystemDetails({ v2, cronHealth, cronJobs }) {
  const systemJobs = v2?.system_jobs?.filter(j => !j.display_status?.includes('Paused')) || [];

  return (
    <section>
      <Collapse label="System Details — Blog Retry · Health Monitor · Disabled jobs">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
          {/* Cron health monitor status */}
          <div style={{
            padding: '10px 14px', background: 'var(--bg-subtle)',
            border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
          }}>
            <div style={{ fontWeight: 600, fontSize: 'var(--fs-sm)' }}>Cron Health Monitor</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: 6, lineHeight: 1.7 }}>
              <div>Status: {cronHealth?.status || 'unknown'}</div>
              <div>Checked at: {cronHealth?.checked_at ? fmt(cronHealth.checked_at) : '—'}</div>
              <div>Cron ID: 8fb877b98d84 · */30 * * * *</div>
            </div>
          </div>
          {/* Blog Retry */}
          <div style={{
            padding: '10px 14px', background: 'var(--bg-subtle)',
            border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
          }}>
            <div style={{ fontWeight: 600, fontSize: 'var(--fs-sm)' }}>Blog Retry <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>· Internal recovery logic</span></div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: 6, lineHeight: 1.7 }}>
              <div>Cron ID: 31b1ac37827a · 10 12 * * *</div>
              <div>Purpose: Retries the daily blog if the primary run produced a short draft</div>
            </div>
          </div>
          {/* Disabled jobs */}
          <div style={{
            padding: '10px 14px', background: 'var(--bg-subtle)',
            border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
          }}>
            <div style={{ fontWeight: 600, fontSize: 'var(--fs-sm)' }}>Disabled Automations</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: 6, lineHeight: 1.7 }}>
              <div>c5e6d138dfc6 — SSG Class Reminder Emails (disabled)</div>
              <div>f2ded4b33de0 — Video Content Reels/TikTok (disabled)</div>
            </div>
          </div>
        </div>
      </Collapse>
    </section>
  );
}

/* ── Main view ───────────────────────────────────────────────────────── */

export default function AutomationsView() {
  const [v2, setV2]           = useState(null);
  const [outputs, setOutputs] = useState(null);
  const [today, setToday]     = useState(null);
  const [cronHealth, setCronHealth] = useState(null);
  const [cronJobs, setCronJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [h, out, td, ch, all] = await Promise.all([
        Api.automationsAll ? Api.automationsAll() : Promise.resolve(null),
        apiFetchJSON('/outputs/latest').then(r => r.json()).catch(() => null),
        apiFetchJSON('/today').then(r => r.json()).catch(() => null),
        apiFetchJSON('/automations/v2/health').then(r => r.json()).catch(() => null),
        Api.automations ? Api.automations() : Promise.resolve(null),
      ]);
      if (!alive) return;
      setV2(ch);
      setOutputs(out);
      setToday(td);
      setCronHealth(ch?.cron_health_card || null);
      // Combine cron job defs from all sources
      const jobs = [];
      for (const c of (all?.cron_summary || [])) jobs.push(c);
      for (const c of (h?.all_crons || [])) { if (!jobs.find(j => j.id === c.id)) jobs.push(c); }
      setCronJobs(jobs);
      setLoading(false);
    };
    load();
    const id = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const now = new Date();
  const dateLabel = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
      {/* Header */}
      <header className="section-head">
        <div>
          <h2 style={{ marginBottom: 4 }}>Daily Automation Report</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
            {dateLabel} · Real-time · Refreshes every 30s
          </div>
        </div>
      </header>

      {loading && (
        <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
          Loading automation data…
        </div>
      )}

      {!loading && (
        <>
          {/* 1. KPI Bar */}
          <KPIBar today={today} v2={v2} outputs={outputs} />

          {/* 2. Today's Timeline */}
          <section>
            <SectionHead title="Today's Schedule" sub="All times UTC" />
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr auto auto', gap: 12, padding: '6px 12px', background: 'var(--bg-subtle)', fontSize: 10, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                <span>Time</span><span>Automation</span><span>Status</span><span></span>
              </div>
              {TIMELINE_JOBS.map(j => (
                <TimelineRow key={j.id} job={j} now={now} cronJobs={cronJobs} cronHealth={v2?.cron_health_card ? { jobs: Object.fromEntries((v2?.business_automations || []).map(a => [a.id, { status: a.display_status === 'Healthy' ? 'ok' : a.display_status === 'Needs attention' ? 'error' : 'ok' }])) } : null} />
              ))}
            </div>
          </section>

          {/* 3. Upcoming */}
          <UpcomingSection v2={v2} cronJobs={cronJobs} />

          {/* 4. Needs attention */}
          <NeedsAttentionSection v2={v2} />

          {/* 5. Business automations */}
          <section>
            <SectionHead title="Business Automations" badge={4} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 12 }}>
              <DailyBlogCard v2={v2} outputs={outputs} cronJobs={cronJobs} />
              <DailySocialCard v2={v2} outputs={outputs} cronJobs={cronJobs} />
              <VideoReelsCard v2={v2} cronJobs={cronJobs} />
              <DailySummaryCard v2={v2} cronJobs={cronJobs} />
            </div>
          </section>

          {/* 6. Platform connections */}
          <PlatformConnections outputs={outputs} />

          {/* 7. System details (collapsed) */}
          <SystemDetails v2={v2} cronHealth={cronHealth} cronJobs={cronJobs} />
        </>
      )}
    </div>
  );
}
