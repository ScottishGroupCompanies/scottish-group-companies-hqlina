export function snapshotState(snapshot) {
  const status = snapshot?.freshnessStatus || 'UNAVAILABLE';
  return {
    status,
    label: status === 'LIVE' ? 'LIVE' : status === 'STALE' ? 'STALE' : 'UNAVAILABLE',
    generatedAt: snapshot?.generatedAt || null,
    sourceHeartbeat: snapshot?.sourceHeartbeat || null,
  };
}

export function isUsableSnapshot(snapshot) {
  return snapshotState(snapshot).status !== 'UNAVAILABLE';
}
