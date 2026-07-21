/**
 * spriteRegistry.js — Phase D.2 vertical-slice sprite metadata.
 *
 * norm_foot: measured fraction (0-1) of the sprite canvas at which the
 *   foot/ground contact point sits. Used for consistent floor anchoring.
 *
 * halo_source:
 *   "baked"  — vivid state halo survived rembg; Canvas2D must NOT draw an
 *              additional ring (would double the halo).
 *   "canvas" — muted grey/blue halo was stripped; Canvas2D draws the ring.
 *
 * anchor:
 *   "foot" — standard standing anchor at norm_foot.
 *   "seat" — torso-only crop; shifted up by SEAT_LIFT so arms align with
 *             the desk surface.  Uses the same norm_foot math + offset.
 */

const BASE = '/sim-assets/characters/';

// Measured from idle-se.webp via pixel scan (anchor_check.py output)
const NORM_FOOT = {
  'ssg-classes-keyword-research': 0.909,
  'ssg-classes-blog-writer':      0.937,
  'ssg-classes-hero-image':       0.908,
  'ssg-classes-seo-qa':           0.896,
};

/** How far (fraction of sprite height) to shift up for seated poses. */
export const SEAT_LIFT = 0.20;

/** Rendered sprite canvas size at zoom = 1, in CSS pixels. */
export const SPRITE_SCALE = 75;

/**
 * Per-character scale multiplier to normalize visible head size.
 * Measured visually — all source canvases are 2048x2048, but characters
 * fill different amounts of the canvas.
 * 
 * Target: ~identical head diameter at zoom=1.
 * Values tuned from debug overlay screenshot (Jul 21 2026).
 */
const CHAR_SCALE = {
  'ssg-classes-keyword-research': 0.92,  // Was 0.82 → too small
  'ssg-classes-blog-writer':      0.88,  // Was 1.00 → too large
  'ssg-classes-hero-image':       0.90,  // Was 0.95 → slightly too large  
  'ssg-classes-seo-qa':           0.90,  // Was 0.88 → slightly too small
};

// Stations where agents sit (for seated_working pose selection)
export const SEATED_STATIONS = new Set(['research','strategy','writing','qa_seo','qa_editorial','publishing']);
// Stations where agents stand at display (for standing_working pose selection)
export const STANDING_STATIONS = new Set(['image_studio']);

export const SPRITE_REGISTRY = {
  'ssg-classes-keyword-research': {
    path:      BASE + 'researcher/',
    norm_foot: NORM_FOOT['ssg-classes-keyword-research'],
    char_scale: CHAR_SCALE['ssg-classes-keyword-research'],
    poses: {
      idle_se:          { file: 'idle-se.webp',          anchor: 'foot', halo_source: 'canvas' },
      walk_se:          { file: 'walk-se.webp',           anchor: 'foot', halo_source: 'canvas' },
      walk_sw:          { file: 'walk-sw.webp',           anchor: 'foot', halo_source: 'canvas' },
      seated_working:   { file: 'seated-working.webp',   anchor: 'seat', halo_source: 'baked'  },
      standing_working: { file: 'standing-working.webp', anchor: 'foot', halo_source: 'baked'  },
      reviewing:        { file: 'reviewing.webp',         anchor: 'seat', halo_source: 'baked'  },
      presenting:       { file: 'presenting.webp',        anchor: 'foot', halo_source: 'baked'  },
      waiting_approval: { file: 'waiting-approval.webp', anchor: 'foot', halo_source: 'canvas' },
      success:          { file: 'success.webp',           anchor: 'foot', halo_source: 'baked'  },
    },
  },
  'ssg-classes-blog-writer': {
    path:      BASE + 'writer/',
    norm_foot: NORM_FOOT['ssg-classes-blog-writer'],
    char_scale: CHAR_SCALE['ssg-classes-blog-writer'],
    poses: {
      idle_se:          { file: 'idle-se.webp',          anchor: 'foot', halo_source: 'canvas' },
      walk_se:          { file: 'walk-se.webp',           anchor: 'foot', halo_source: 'canvas' },
      walk_sw:          { file: 'walk-sw.webp',           anchor: 'foot', halo_source: 'canvas' },
      seated_working:   { file: 'seated-working.webp',   anchor: 'seat', halo_source: 'baked'  },
      presenting:       { file: 'presenting.webp',        anchor: 'foot', halo_source: 'baked'  },
      success:          { file: 'success.webp',           anchor: 'foot', halo_source: 'baked'  },
    },
  },
  'ssg-classes-hero-image': {
    path:      BASE + 'image-agent/',
    norm_foot: NORM_FOOT['ssg-classes-hero-image'],
    char_scale: CHAR_SCALE['ssg-classes-hero-image'],
    poses: {
      idle_se:          { file: 'idle-se.webp',          anchor: 'foot', halo_source: 'canvas' },
      walk_se:          { file: 'walk-se.webp',           anchor: 'foot', halo_source: 'canvas' },
      standing_working: { file: 'standing-working.webp', anchor: 'foot', halo_source: 'baked'  },
      success:          { file: 'success.webp',           anchor: 'foot', halo_source: 'baked'  },
    },
  },
  'ssg-classes-seo-qa': {
    path:      BASE + 'qa-agent/',
    norm_foot: NORM_FOOT['ssg-classes-seo-qa'],
    char_scale: CHAR_SCALE['ssg-classes-seo-qa'],
    poses: {
      idle_se:          { file: 'idle-se.webp',          anchor: 'foot', halo_source: 'canvas' },
      walk_se:          { file: 'walk-se.webp',           anchor: 'foot', halo_source: 'canvas' },
      seated_working:   { file: 'seated-working.webp',   anchor: 'seat', halo_source: 'baked'  },
      reviewing:        { file: 'reviewing.webp',         anchor: 'seat', halo_source: 'baked'  },
      success:          { file: 'success.webp',           anchor: 'foot', halo_source: 'baked'  },
    },
  },
};

/** VS agents that use sprite rendering */
export const VS_AGENT_IDS = new Set(Object.keys(SPRITE_REGISTRY));

/** VS zones that need desk-front occlusion after sprite draw */
export const VS_OCCLUDE_ZONES = new Set(['research','writing','image','qa']);

/**
 * Resolve which pose key to use for the current agent sim state.
 * Returns { poseKey, mirror } — mirror = true means flip ctx horizontally.
 */
export function resolvePoseKey(agent) {
  const sim = agent._simState;
  const sk  = agent._stationKey;

  if (sim === 'walking') {
    const dir = getWalkDir(agent);
    if (dir === 'sw' || dir === 'ne') {
      return { poseKey: 'walk_sw', mirror: dir === 'ne' };
    }
    return { poseKey: 'walk_se', mirror: dir === 'nw' };
  }
  if (sim === 'working') {
    if (STANDING_STATIONS.has(sk)) return { poseKey: 'standing_working', mirror: false };
    if (SEATED_STATIONS.has(sk))   return { poseKey: 'seated_working',   mirror: false };
    return { poseKey: 'idle_se', mirror: false };
  }
  if (sim === 'presenting') return { poseKey: 'presenting',       mirror: false };
  if (sim === 'success')    return { poseKey: 'success',          mirror: false };
  if (sim === 'blocked')    return { poseKey: 'idle_se',          mirror: false };
  return { poseKey: 'idle_se', mirror: false };
}

/** Walk direction in iso grid → screen quadrant. */
function getWalkDir(agent) {
  if (!agent._path?.length) return 'se';
  const dx = agent._path[0].gx - agent._fx;
  const dy = agent._path[0].gy - agent._fy;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'se' : 'nw';
  return dy >= 0 ? 'sw' : 'ne';
}
