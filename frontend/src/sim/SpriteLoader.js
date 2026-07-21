/**
 * SpriteLoader.js — Phase D.2 asset preloader.
 *
 * Uses a module-level cache so images are only decoded once per session.
 * The RAF loop in SimCanvas reads from this cache every frame — no React
 * state, no per-frame decoding, no allocation inside the animation loop.
 *
 * Usage:
 *   const { spriteCache, allLoaded, loadStatus } = useSpriteLoader();
 *   // pass spriteCache to renderWorld() — it checks img.complete internally
 *
 * Fallback: if any image fails, getSpriteImg() returns null → IsoRenderer
 *   falls through to the procedural drawAgent().
 */
import { useState, useEffect } from 'react';
import { SPRITE_REGISTRY } from './spriteRegistry.js';

const DEV = import.meta.env?.DEV ?? false;

// Module-level cache: "agentId/poseKey" → HTMLImageElement | null(failed)
export const spriteCache = new Map();
let _initStarted = false;

function initCache(onProgress) {
  if (_initStarted) return;
  _initStarted = true;

  for (const [agentId, agent] of Object.entries(SPRITE_REGISTRY)) {
    for (const [poseKey, pose] of Object.entries(agent.poses)) {
      const key = `${agentId}/${poseKey}`;
      if (spriteCache.has(key)) continue;
      spriteCache.set(key, null); // placeholder while loading

      const img = new Image();
      img.onload  = () => { spriteCache.set(key, img); onProgress(key, true); };
      img.onerror = () => {
        if (DEV) console.warn(`[SpriteLoader] failed to load: ${agent.path}${pose.file}`);
        spriteCache.set(key, null);
        onProgress(key, false);
      };
      img.src = agent.path + pose.file;
    }
  }
}

/** Get a loaded image or null (triggers procedural fallback in renderer). */
export function getSpriteImg(agentId, poseKey) {
  return spriteCache.get(`${agentId}/${poseKey}`) ?? null;
}

/**
 * React hook: kicks off preloading, returns load state.
 * Component re-renders once when all sprites finish loading.
 */
export function useSpriteLoader() {
  const totalExpected = Object.values(SPRITE_REGISTRY)
    .reduce((n, a) => n + Object.keys(a.poses).length, 0);

  const [status, setStatus] = useState({ loaded: 0, total: totalExpected, errors: [] });

  useEffect(() => {
    let loaded = 0;
    const errors = [];

    initCache((key, ok) => {
      loaded++;
      if (!ok) errors.push(key);
      setStatus({ loaded, total: totalExpected, errors: [...errors] });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    spriteCache,
    allLoaded:  status.loaded >= status.total && status.total > 0,
    loadStatus: status,
  };
}
