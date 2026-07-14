import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import './CompanyBrain.css';

const BASE = '/api/brain';

async function safeFetch(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn('[KnowledgeGraph] fetch failed:', url, e.message);
    return null;
  }
}

const KIND_LABEL = {
  company: 'Company',
  'domain-cluster': 'Domain portfolio',
  company_overview: 'Identity',
  brand_standard: 'Brand Standards',
  sop: 'Strategy',
  decision: 'Decision',
  content: 'Content',
  automation: 'Automation',
  'agent-memory': 'Agent Memory',
  'agent-report': 'Agent Report',
};

const KIND_FILTER_OPTIONS = [
  { value: 'all', label: 'All types' },
  { value: 'company', label: 'Companies' },
  { value: 'note', label: 'Notes' },
  { value: 'domain-cluster', label: 'Domain portfolios' },
];

// Simple radial layout — companies at center, notes orbit outward
function layoutNodes(nodes, edges) {
  const companies = nodes.filter(n => n.kind === 'company');
  const clusters = nodes.filter(n => n.kind === 'domain-cluster');
  const notes = nodes.filter(n => n.kind !== 'company' && n.kind !== 'domain-cluster');

  // Canvas coords will be set by SVG; here we return normalized 0..1
  const positioned = [];
  // Center companies in a row at y=0.3
  companies.forEach((c, i) => {
    const x = companies.length === 1 ? 0.5 : (i + 0.5) / companies.length;
    positioned.push({ ...c, _x: x, _y: 0.18 });
  });
  // Domain clusters below
  clusters.forEach((c, i) => {
    const x = clusters.length === 1 ? 0.5 : (i + 0.5) / clusters.length;
    positioned.push({ ...c, _x: x, _y: 0.92 });
  });
  // Notes in concentric rings around companies
  const angleStep = (2 * Math.PI) / Math.max(notes.length, 1);
  notes.forEach((n, i) => {
    const angle = i * angleStep;
    const ring = i < 8 ? 0.38 : (i < 20 ? 0.55 : 0.72);
    const x = 0.5 + Math.cos(angle - Math.PI / 2) * ring * 0.85;
    const y = 0.5 + Math.sin(angle - Math.PI / 2) * ring * 0.85;
    positioned.push({ ...n, _x: x, _y: y });
  });
  return positioned;
}

export function KnowledgeGraph({ companies, selectedCompany, onSelectCompany }) {
  const [graph, setGraph] = useState({ nodes: [], edges: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [kindFilter, setKindFilter] = useState('all');
  const [hoveredNode, setHoveredNode] = useState(null);
  const svgRef = useRef(null);
  const [dimensions] = useState({ width: 800, height: 540 });

  const load = useCallback(async () => {
    setIsLoading(true);
    const url = selectedCompany
      ? `${BASE}/graph?company=${encodeURIComponent(selectedCompany)}`
      : `${BASE}/graph`;
    const data = await safeFetch(url);
    if (data?.nodes) setGraph(data);
    setIsLoading(false);
  }, [selectedCompany]);

  useEffect(() => { load(); }, [load]);

  const filteredNodes = useMemo(() => {
    if (kindFilter === 'all') return graph.nodes;
    if (kindFilter === 'note') return graph.nodes.filter(n => n.kind !== 'company' && n.kind !== 'domain-cluster');
    return graph.nodes.filter(n => n.kind === kindFilter);
  }, [graph, kindFilter]);

  const positioned = useMemo(() => {
    const idMap = new Map(layoutNodes(filteredNodes, graph.edges).map(n => [n.id, n]));
    return filteredNodes.map(n => idMap.get(n.id) || n);
  }, [filteredNodes, graph.edges]);

  const filteredEdges = useMemo(() => {
    const keep = new Set(positioned.map(n => n.id));
    return graph.edges.filter(e => keep.has(e.source) && keep.has(e.target));
  }, [positioned, graph.edges]);

  const nodeMap = useMemo(() => {
    const m = new Map();
    for (const n of positioned) m.set(n.id, n);
    return m;
  }, [positioned]);

  function nodeRadius(n) {
    if (n.kind === 'company') return 24;
    if (n.kind === 'domain-cluster') return 18;
    return 12;
  }

  function getPos(n) {
    return {
      x: 30 + n._x * (dimensions.width - 60),
      y: 20 + n._y * (dimensions.height - 40),
    };
  }

  return (
    <div className="cb-shell">
      <div className="cb-header">
        <h1>Knowledge Graph</h1>
        <div className="cb-sub">
          {graph.nodes.length} nodes · {graph.edges.length} edges
          {selectedCompany && companies && (
            <>
              {' · filtered to '}
              <strong>{(companies || []).find(c => c.id === selectedCompany)?.name || selectedCompany}</strong>
            </>
          )}
        </div>
      </div>
      <div className="cb-content">
        <div className="cb-graph-wrap">
          {isLoading ? (
            <div className="cb-empty">Loading graph…</div>
          ) : (
            <>
              <svg ref={svgRef} className="cb-graph-svg" viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}>
                <defs>
                  <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(184,130,74,0.4)"/>
                  </marker>
                </defs>
                {/* Edges */}
                {filteredEdges.map((e, i) => {
                  const src = nodeMap.get(e.source);
                  const tgt = nodeMap.get(e.target);
                  if (!src || !tgt) return null;
                  const sp = getPos(src);
                  const tp = getPos(tgt);
                  return (
                    <line key={i} x1={sp.x} y1={sp.y} x2={tp.x} y2={tp.y}
                      className="cb-svg-edge" markerEnd="url(#arrow)" />
                  );
                })}
                {/* Nodes */}
                {positioned.map(n => {
                  const p = getPos(n);
                  const r = nodeRadius(n);
                  const noteType = n.kind === 'note' ? n.label : null;
                  const typeClass = noteType ? noteType.replace(/[^a-z0-9-]/g, '') : '';
                  return (
                    <g key={n.id} className={`cb-svg-node ${n.kind === 'note' ? typeClass : ''}`}
                       onMouseEnter={() => setHoveredNode(n)}
                       onMouseLeave={() => setHoveredNode(null)}
                       onClick={() => {
                         if (n.kind === 'company') onSelectCompany?.(n.id);
                       }}
                       style={{ cursor: n.kind === 'company' ? 'pointer' : 'default' }}>
                      <circle cx={p.x} cy={p.y} r={r}
                        className={`cb-svg-node-${n.kind === 'note' ? 'note' : n.kind}`} />
                      <text x={p.x} y={p.y + r + 11} textAnchor="middle"
                        className="cb-svg-node-label">
                        {n.label.length > 26 ? n.label.slice(0, 24) + '…' : n.label}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Filter controls */}
              <div className="cb-graph-filter">
                <div style={{ fontSize: '0.62rem', color: 'var(--txt-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                  Filter
                </div>
                <select value={kindFilter} onChange={e => setKindFilter(e.target.value)}>
                  {KIND_FILTER_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                {selectedCompany && (
                  <button className="cb-back-btn" style={{ margin: 0, fontSize: '0.66rem' }}
                    onClick={() => onSelectCompany?.(null)}>
                    Clear filter
                  </button>
                )}
              </div>

              {/* Legend */}
              <div className="cb-graph-legend">
                <div className="cb-graph-legend-item">
                  <div className="cb-graph-legend-dot" style={{ background: '#B8824A' }}></div>
                  Company
                </div>
                <div className="cb-graph-legend-item">
                  <div className="cb-graph-legend-dot" style={{ background: '#2B4F70' }}></div>
                  Domain portfolio
                </div>
                <div className="cb-graph-legend-item">
                  <div className="cb-graph-legend-dot" style={{ background: '#1f2840', border: '1px solid #4a5568' }}></div>
                  Knowledge note
                </div>
              </div>

              {/* Tooltip */}
              {hoveredNode && (
                <div className="cb-graph-tooltip"
                  style={{
                    left: Math.min(getPos(hoveredNode).x + 24, dimensions.width - 250),
                    top: Math.max(getPos(hoveredNode).y - 40, 10),
                  }}>
                  <div className="tt-title">{hoveredNode.label}</div>
                  <div className="tt-meta">
                    {KIND_LABEL[hoveredNode.kind] || hoveredNode.kind}
                    {hoveredNode.company && ` · ${hoveredNode.company}`}
                  </div>
                  {hoveredNode.kind === 'company' && (
                    <div style={{ fontSize: '0.66rem', color: 'var(--gold-lt)', marginTop: 4 }}>
                      Click to drill in
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}