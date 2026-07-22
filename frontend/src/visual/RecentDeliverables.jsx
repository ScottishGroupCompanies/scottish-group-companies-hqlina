/**
 * RecentDeliverables — panel that lists the latest real outputs
 * (blog drafts, published posts, social posts, videos) scanned by the
 * backend from the actual file system. All data is real; no fabrication.
 */
import { relTime } from '../lib/format.js';

const ICON_BY_TYPE = {
  blog:        '📝',
  social_post: '📱',
  image:       '🖼️',
  video:       '🎬',
  report:      '📊',
  document:    '📄',
  research:    '🔍',
  website_update: '🌐',
  other:       '📦',
};

const COLOR_BY_STATUS = {
  published: { fg: 'var(--ok)',  bg: 'var(--ok-soft, rgba(16,185,129,.12))' },
  draft:     { fg: 'var(--info)', bg: 'rgba(59,130,246,.12)' },
  archived:  { fg: 'var(--text-muted)', bg: 'var(--bg-subtle)' },
  unknown:   { fg: 'var(--text-muted)', bg: 'var(--bg-subtle)' },
};

// Channel label fallbacks by output type + platform
const CHANNEL_FALLBACK = {
  blog:           'Blog Post',
  social_post:    'Social Post',
  image:          'Image',
  video:          'Video',
  report:         'Report',
  document:       'Document',
  research:       'Research Output',
  website_update: 'Website Update',
  other:          'Publishing Output',
};

const PLATFORM_LABEL = {
  facebook:  'Facebook',
  instagram: 'Instagram',
  pinterest: 'Pinterest',
  twitter:   'X / Twitter',
  tiktok:    'TikTok',
};

/**
 * Returns a clean, user-facing title.
 * Rules (in priority order):
 *   1. Use output.title if it is a meaningful sentence/phrase (not a filename/path)
 *   2. Use "Untitled <Platform> <Type>" when platform is known
 *   3. Use "Recent <Type>" as final fallback
 * Never shows: .md filenames, queue paths, /Users/ paths, ~/.hermes paths
 */
function sanitizeTitle(output) {
  const raw   = (output.title || '').trim();
  const type  = output.output_type || 'other';
  const plat  = output.platform || '';

  // Reject raw filenames, queue paths, hermes internal paths
  const isBadTitle =
    !raw ||
    raw.endsWith('.md') ||
    raw.endsWith('.log') ||
    raw.endsWith('.json') ||
    /^social-queue\//i.test(raw) ||
    /^\/(?:Users|tmp|home)\//i.test(raw) ||
    /~\/.hermes/i.test(raw) ||
    /^log\./i.test(raw) ||
    raw.length < 4;

  if (!isBadTitle) return raw;

  // Build a meaningful fallback
  const platLabel = PLATFORM_LABEL[plat.toLowerCase()] || '';
  const typeLabel = CHANNEL_FALLBACK[type] || 'Output';
  if (platLabel) return `Untitled ${platLabel} ${typeLabel}`;
  return `Recent ${typeLabel}`;
}

function OutputCard({ output, onSelect }) {
  const type = output.output_type || 'other';
  const status = output.publish_status || 'unknown';
  const sc = COLOR_BY_STATUS[status] || COLOR_BY_STATUS.unknown;
  const icon = ICON_BY_TYPE[type] || ICON_BY_TYPE.other;
  const filePath = output.file_path || '';
  const draftUrl = output.draft_url || (filePath ? `file://${filePath}` : null);
  const publicUrl = output.public_url;
  const isImage = type === 'image' && (output.thumbnail || filePath);

  return (
    <div style={{
      background: 'var(--bg-elevated)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius)',
      padding: 'var(--sp-3)',
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
          <span style={{ fontSize: 18 }}>{icon}</span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{
              fontWeight: 600, fontSize: 'var(--fs-sm)',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }} title={sanitizeTitle(output)}>
              {sanitizeTitle(output)}
            </div>
            <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
              {output.agent_id}
              {output.platform ? ` · ${output.platform}` : ''}
              {output.completed_at ? ` · ${relTime(output.completed_at)}` : ''}
            </div>
          </div>
        </div>
        <span style={{
          fontSize: 11, fontWeight: 700, padding: '2px 8px',
          borderRadius: 999, color: sc.fg, background: sc.bg,
          textTransform: 'uppercase', letterSpacing: '.04em',
        }}>{status}</span>
      </div>

      {isImage && (
        <img
          src={output.thumbnail || (filePath ? `file://${filePath}` : null)}
          alt={output.title}
          style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 8, background: 'var(--bg-subtle)' }}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
        {draftUrl && (
          <a href={draftUrl} target="_blank" rel="noopener"
            style={{
              padding: '4px 10px', borderRadius: 6,
              background: 'var(--bg-subtle)', border: '1px solid var(--border)',
              color: 'var(--text)', fontSize: 'var(--fs-xs)', textDecoration: 'none',
            }}>
            Open draft
          </a>
        )}
        {publicUrl && (
          <a href={publicUrl} target="_blank" rel="noopener"
            style={{
              padding: '4px 10px', borderRadius: 6,
              background: 'var(--ok-soft, rgba(16,185,129,.12))',
              color: 'var(--ok)', border: '1px solid rgba(16,185,129,.3)',
              fontSize: 'var(--fs-xs)', textDecoration: 'none', fontWeight: 600,
            }}>
            Open published
          </a>
        )}
      </div>
    </div>
  );
}

export default function RecentDeliverables({ outputs = [], title = 'Recent Deliverables' }) {
  if (!outputs || outputs.length === 0) {
    return null;
  }
  // Sort newest first
  const sorted = [...outputs].sort((a, b) => {
    const da = a.completed_at || '';
    const db_ = b.completed_at || '';
    return db_.localeCompare(da);
  });
  return (
    <section className="card" style={{ padding: 'var(--sp-4)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--sp-3)' }}>
        <h3 style={{ margin: 0, fontSize: 'var(--fs-md)', fontWeight: 700 }}>{title}</h3>
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
          {sorted.length} deliverable{sorted.length === 1 ? '' : 's'} scanned from filesystem
        </span>
      </div>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
        gap: 'var(--sp-3)',
      }}>
        {sorted.slice(0, 12).map((o, i) => <OutputCard key={`${o.file_path}-${i}`} output={o} />)}
      </div>
    </section>
  );
}
