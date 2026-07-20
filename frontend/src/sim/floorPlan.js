/**
 * floorPlan.js — Zone layout and tile definitions for the SGC HQ.
 *
 * Grid: 24 wide × 18 deep.  Each cell = one TILE_W×TILE_H isometric tile.
 *
 * Zone map (top = back-left in isometric view):
 *
 *  0123456789...
 * 0 DDDDSSSSSSSRRRRRWWWWWWW
 * 1 DDDDSSSSSSSRRRRRWWWWWWW
 * 2 DDDDSSSSSSSSRRRRRWWWWWW
 * 3    SSSSSSSRRRRRWWWWWWW
 * 4    ═══════════COLLELAB═
 * 5    IIIIMMMMDDDQQQQQWWWW
 * 6    IIIIMMMMDDDQQQQQWWWW
 * 7    IIIIMMMMDDDQQQQQWWWW
 * 8 AAAAAAPPPPPPPPPPPPWWALL
 * 9 AAAAAAPPPPPPPPPPPPWWALL
 *
 * D=Director  S=Research/SEO  R=Writing  W=Writing2/Web
 * I=Image     M=Dev/Server    Q=QA       A=Approval
 * P=Publishing C=Collaboration L=Deliverables Wall
 */

// Zone types and their display properties
export const ZONES = {
  director:     { label: 'Director Office',    color: '#2c1810', floorColor: '#8B6914', wallColor: '#4a3728' },
  research:     { label: 'Research & SEO',     color: '#0f1e2e', floorColor: '#5a6f82', wallColor: '#263344' },
  writing:      { label: 'Writing Studio',     color: '#1a1530', floorColor: '#6b6090', wallColor: '#2a2040' },
  image:        { label: 'Image Studio',       color: '#0a0a1a', floorColor: '#2a1a3a', wallColor: '#150f20' },
  dev:          { label: 'Web & Automation',   color: '#0a1a0a', floorColor: '#2a4a2a', wallColor: '#1a2a1a' },
  qa:           { label: 'Quality Control',    color: '#1a1400', floorColor: '#5a4a10', wallColor: '#2a2000' },
  approval:     { label: 'Approval Room',      color: '#1a0e00', floorColor: '#c4944a', wallColor: '#8B6332' },
  publishing:   { label: 'Publishing Studio',  color: '#0a1a0a', floorColor: '#4a7a5a', wallColor: '#1a3a2a' },
  collab:       { label: 'Collaboration',      color: '#111118', floorColor: '#444458', wallColor: '#222230' },
  deliverables: { label: 'Deliverables Wall',  color: '#1a1008', floorColor: '#8a6030', wallColor: '#3a2010' },
  corridor:     { label: '',                   color: '#141414', floorColor: '#484848', wallColor: '#303030' },
  empty:        { label: '',                   color: '#0a0a0a', floorColor: '#1a1a1a', wallColor: '#141414' },
};

// Tile grid: 24 cols × 18 rows
// Each cell is a zone key
const G = 'corridor'; const _ = 'empty';
export const GRID = [
//  0    1    2    3    4    5    6    7    8    9   10   11   12   13   14   15   16   17   18   19   20   21   22   23
  ['di', 'di', 'di', 'di',  G,  'rs', 'rs', 'rs', 'rs', 'rs',  G,  'wr', 'wr', 'wr', 'wr',  G,  'wr', 'wr', 'wr',  _,   _,   _,   _,   _], // 0
  ['di', 'di', 'di', 'di',  G,  'rs', 'rs', 'rs', 'rs', 'rs',  G,  'wr', 'wr', 'wr', 'wr',  G,  'wr', 'wr', 'wr',  _,   _,   _,   _,   _], // 1
  ['di', 'di', 'di',  G,    G,  'rs', 'rs', 'rs', 'rs', 'rs',  G,  'wr', 'wr', 'wr',  G,   'im', 'im', 'im',  G,   _,   _,   _,   _,   _], // 2
  [ _,    G,    G,    G,    G,   G,    G,    G,    G,    G,    G,    G,    G,    G,    G,   'im', 'im', 'im',  G,   _,   _,   _,   _,   _], // 3 (corridor)
  [ _,   'co', 'co', 'co', 'co', 'co', 'co', 'co', 'co', 'co', 'co', 'co',  G,  'qa', 'qa', 'qa',  G,  'dv', 'dv', _,   _,   _,   _,   _], // 4 (collab)
  [ _,   'im', 'im', 'im',  G,  'dv', 'dv', 'dv',  G,  'qa', 'qa', 'qa',  G,  'qa', 'qa', 'qa',  G,  'dv', 'dv', _,   _,   _,   _,   _], // 5
  ['ap', 'ap',  G,   'im', 'im',  G,  'dv', 'dv',  G,  'qa', 'qa', 'qa',  G,  'qa', 'qa',  G,    G,   _,    _,   _,   _,   _,   _,   _], // 6
  ['ap', 'ap', 'ap',  G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    _,   _,   _,   _,   _,   _,   _,   _], // 7 (corridor)
  ['ap', 'ap', 'ap', 'ap', 'ap',  G,  'pu', 'pu', 'pu', 'pu',  G,  'dl', 'dl', 'dl', 'dl',  _,   _,   _,   _,   _,   _,   _,   _,   _], // 8
  ['ap', 'ap', 'ap', 'ap', 'ap',  G,  'pu', 'pu', 'pu', 'pu',  G,  'dl', 'dl', 'dl', 'dl',  _,   _,   _,   _,   _,   _,   _,   _,   _], // 9
];

// Zone shortcode → zone key
const ZONE_MAP = {
  di: 'director', rs: 'research', wr: 'writing', im: 'image',
  dv: 'dev', qa: 'qa', ap: 'approval', pu: 'publishing',
  co: 'collab', dl: 'deliverables', G: 'corridor', _: 'empty',
};

export const GRID_W = 24;
export const GRID_H = GRID.length;

export function getZone(gx, gy) {
  const row = GRID[gy];
  if (!row) return 'empty';
  const code = row[gx] || '_';
  return ZONE_MAP[code] || 'empty';
}

/** Is this tile walkable? */
export function isWalkable(gx, gy) {
  const z = getZone(gx, gy);
  return z !== 'empty';
}
