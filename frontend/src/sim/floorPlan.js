/**
 * floorPlan.js — Compact 16×10 HQ grid.
 *
 * Reduced from 24×10 → 16×10 to eliminate dead space.
 * Every column is occupied.  Clear zone boundaries.
 *
 * Zone layout (top = back-left in isometric view):
 *
 *    0   1   2   3   4   5   6   7   8   9  10  11  12  13  14  15
 * 0 [di][di][rs][rs][rs][wr][wr][im][im][dv][dv][qa][qa][ap][pu][dl]
 * 1 [di][di][rs][rs][rs][wr][wr][im][im][dv][dv][qa][qa][ap][pu][dl]
 * 2 [di][ G][rs][rs][ G][wr][wr][im][ G][dv][dv][qa][ G][ap][pu][dl]
 * 3 [ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G]
 * 4 [co][co][co][co][co][co][co][co][tr][tr][ap][ap][ap][ap][pu][dl]
 * 5 [pf][pf][pf][pf][ G][pf][pf][ G][tr][tr][ap][ap][ap][ap][pu][dl]
 * 6 [pf][pf][pf][ G][ G][ G][ G][ G][tr][ G][ G][ G][ G][ap][pu][dl]
 * 7 [ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G]
 * 8 [sv][sv][ G][sv][sv][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G]
 * 9 [sv][sv][ G][sv][sv][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G][ G]
 *
 * di=Director  rs=Research/SEO  wr=Writing  im=Image   dv=Dev/Automation
 * qa=QA Review ap=Approval      pu=Publish  dl=Deliverables
 * co=Collab    pf=PFW Team      tr=Troubleshoot  sv=Server Room
 * G=Corridor
 */

export const ZONES = {
  director:     { label: 'Director Office',      color: '#7c5a3a', floorColor: '#b8916a' },
  research:     { label: 'Research & SEO',        color: '#2a5080', floorColor: '#8a9baa' },
  writing:      { label: 'Writing Studio',        color: '#3a2880', floorColor: '#8a8acc' },
  image:        { label: 'Image Studio',          color: '#5a1a90', floorColor: '#6a3a80' },
  dev:          { label: 'Automation',            color: '#1a5030', floorColor: '#5a8a6a' },
  qa:           { label: 'QA Review',             color: '#7a5000', floorColor: '#b09060' },
  approval:     { label: 'Approval Room',         color: '#8a5010', floorColor: '#c4944a' },
  publishing:   { label: 'Publishing',            color: '#0a6030', floorColor: '#6aaa7a' },
  deliverables: { label: 'Deliverables',          color: '#6a4010', floorColor: '#a07840' },
  collab:       { label: 'Collaboration',         color: '#3a3a6a', floorColor: '#7a7aaa' },
  pfw:          { label: 'PFW Content Team',      color: '#5a1070', floorColor: '#906090' },
  troubleshoot: { label: 'Troubleshooting',       color: '#7a1010', floorColor: '#aa5050' },
  server:       { label: 'Server Room',           color: '#0a1a30', floorColor: '#3a5a7a' },
  corridor:     { label: '',                      color: '#484848', floorColor: '#686868' },
};

const G = 'corridor';
export const GRID = [
//  0     1     2     3     4     5     6     7     8     9    10    11    12    13    14    15
  ['di', 'di', 'rs', 'rs', 'rs', 'wr', 'wr', 'im', 'im', 'dv', 'dv', 'qa', 'qa', 'ap', 'pu', 'dl'], // 0
  ['di', 'di', 'rs', 'rs', 'rs', 'wr', 'wr', 'im', 'im', 'dv', 'dv', 'qa', 'qa', 'ap', 'pu', 'dl'], // 1
  ['di',  G,   'rs', 'rs',  G,   'wr', 'wr', 'im',  G,   'dv', 'dv', 'qa',  G,   'ap', 'pu', 'dl'], // 2
  [ G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G  ], // 3 corridor
  ['co', 'co', 'co', 'co', 'co', 'co', 'co', 'co', 'tr', 'tr', 'ap', 'ap', 'ap', 'ap', 'pu', 'dl'], // 4
  ['pf', 'pf', 'pf', 'pf',  G,   'pf', 'pf',  G,   'tr', 'tr', 'ap', 'ap', 'ap', 'ap', 'pu', 'dl'], // 5
  ['pf', 'pf', 'pf',  G,    G,    G,    G,    G,   'tr',  G,    G,    G,    G,   'ap', 'pu', 'dl'], // 6
  [ G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G  ], // 7 corridor
  ['sv', 'sv',  G,   'sv', 'sv',  G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G  ], // 8
  ['sv', 'sv',  G,   'sv', 'sv',  G,    G,    G,    G,    G,    G,    G,    G,    G,    G,    G  ], // 9
];

const ZONE_MAP = {
  di:'director', rs:'research', wr:'writing', im:'image', dv:'dev',
  qa:'qa', ap:'approval', pu:'publishing', dl:'deliverables',
  co:'collab', pf:'pfw', tr:'troubleshoot', sv:'server', corridor:'corridor',
};

export const GRID_W = 16;
export const GRID_H  = GRID.length;

export function getZone(gx, gy) {
  const row = GRID[gy];
  if (!row) return 'corridor';
  const code = row[gx];
  if (!code) return 'corridor';
  return ZONE_MAP[code] || code;
}

export function isWalkable(gx, gy) {
  if (gx < 0 || gy < 0 || gx >= GRID_W || gy >= GRID_H) return false;
  return true; // all cells walkable — agents route through corridors naturally
}

/** Center tile of each zone for label placement */
export const ZONE_CENTERS = {
  director:     { gx: 0,  gy: 1  },
  research:     { gx: 3,  gy: 1  },
  writing:      { gx: 5,  gy: 1  },
  image:        { gx: 7,  gy: 1  },
  dev:          { gx: 9,  gy: 1  },
  qa:           { gx: 11, gy: 1  },
  approval:     { gx: 11, gy: 5  },
  publishing:   { gx: 14, gy: 2  },
  deliverables: { gx: 15, gy: 2  },
  collab:       { gx: 3,  gy: 4  },
  pfw:          { gx: 2,  gy: 5  },
  troubleshoot: { gx: 8,  gy: 5  },
  server:       { gx: 1,  gy: 8  },
};
