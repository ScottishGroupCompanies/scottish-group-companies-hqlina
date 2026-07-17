import { statusInfo, STATUS_COLORS_CSS } from '../lib/status.js';

/**
 * AgentStatusHalo — soft colored glow placed behind an agent avatar.
 * Pure CSS. Uses .fw-halo classes in visual.css.
 */
export default function AgentStatusHalo({ status, children, style }) {
  const info = statusInfo(status);
  const c = info.color || 'neutral';
  return (
    <div style={{ position: 'relative', display: 'inline-block', ...style }}>
      <span className={`fw-halo ${c}`} />
      {children}
    </div>
  );
}