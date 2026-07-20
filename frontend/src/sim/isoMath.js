/**
 * isoMath.js — Isometric coordinate utilities.
 * Standard 2:1 diamond grid (60° dimetric projection).
 *
 * World coords (wx, wy) are grid cells.
 * Screen coords (sx, sy) are canvas pixels.
 * Camera: { x, y, zoom } — pan offset in screen-space, zoom multiplier.
 */

export const TILE_W = 128; // base tile width  at zoom=1
export const TILE_H = 64;  // base tile height at zoom=1
export const CHAR_H = 140; // character sprite height at zoom=1

/** World → screen (top-left of tile floor) */
export function worldToScreen(wx, wy, cam) {
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  const sx = (wx - wy) * (tw / 2) + cam.x;
  const sy = (wx + wy) * (th / 2) + cam.y;
  return { sx, sy };
}

/** Screen → world (approximate — for hit testing) */
export function screenToWorld(sx, sy, cam) {
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  const ox = (sx - cam.x) / (tw / 2);
  const oy = (sy - cam.y) / (th / 2);
  return {
    wx: Math.floor((ox + oy) / 2),
    wy: Math.floor((oy - ox) / 2),
  };
}

/** Character center screen position (stands on tile surface) */
export function charScreenPos(wx, wy, cam) {
  const { sx, sy } = worldToScreen(wx, wy, cam);
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  return {
    sx: sx + tw / 2,           // center of tile
    sy: sy + th / 2 - 4 * cam.zoom, // slightly above tile surface
  };
}
