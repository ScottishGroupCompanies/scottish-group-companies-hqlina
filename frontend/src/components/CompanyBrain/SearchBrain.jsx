import { useState, useEffect, useCallback } from 'react';
import './CompanyBrain.css';

const BASE = '/api/brain';

async function safeFetch(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn('[SearchBrain] fetch failed:', url, e.message);
    return null;
  }
}

const TYPE_OPTIONS = [
  { value: '', label: 'All types' },
  { value: 'company', label: 'Identity' },
  { value: 'brand-standard', label: 'Brand standards' },
  { value: 'sop', label: 'Strategy' },
  { value: 'decision', label: 'Decisions' },
  { value: 'content', label: 'Content' },
  { value: 'automation', label: 'Automations' },
  { value: 'agent-memory', label: 'Agent memory' },
  { value: 'agent-report', label: 'Agent reports' },
];

const COMPANY_OPTIONS = [
  { value: '', label: 'All companies' },
  { value: 'scottish-group-companies', label: 'SGC' },
  { value: 'scottish-home-improvements', label: 'SHI' },
  { value: 'scottish-stained-glass', label: 'SSG' },
  { value: 'ssg-academy', label: 'Academy' },
  { value: 'scottish-window-tinting', label: 'SWT' },
  { value: 'scottish-window-solutions', label: 'SWS' },
  { value: 'picture-framing-workshop', label: 'PFW' },
];

export function SearchBrain() {
  const [query, setQuery] = useState('');
  const [company, setCompany] = useState('');
  const [noteType, setNoteType] = useState('');
  const [results, setResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const search = useCallback(async () => {
    if (!query.trim()) {
      setResults([]);
      setSearched(false);
      return;
    }
    setIsLoading(true);
    setSearched(true);
    const params = new URLSearchParams({ q: query });
    if (company) params.set('company', company);
    if (noteType) params.set('note_type', noteType);
    const data = await safeFetch(`${BASE}/search?${params.toString()}`);
    if (data?.results) setResults(data.results);
    setIsLoading(false);
  }, [query, company, noteType]);

  // Debounced search
  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setSearched(false);
      return;
    }
    const t = setTimeout(search, 220);
    return () => clearTimeout(t);
  }, [query, company, noteType, search]);

  return (
    <div className="cb-shell">
      <div className="cb-header">
        <h1>Search the Brain</h1>
        <div className="cb-sub">
          Read-only search across notes, titles, tags, and bodies. No AI answers — just structured matches.
        </div>
      </div>
      <div className="cb-content">
        <div className="cb-search-wrap">
          <div className="cb-domains-filters" style={{ marginBottom: 0 }}>
            <select value={company} onChange={e => setCompany(e.target.value)}>
              {COMPANY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select value={noteType} onChange={e => setNoteType(e.target.value)}>
              {TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <input
              type="text"
              className="cb-search-input"
              placeholder="Type to search titles, tags, body content…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              autoFocus
            />
          </div>
          {searched && (
            <div className="cb-search-results">
              {isLoading ? (
                <div className="cb-empty">Searching…</div>
              ) : results.length === 0 ? (
                <div className="cb-empty">No matches for "{query}".</div>
              ) : (
                <>
                  <div className="cb-section-title" style={{ marginTop: 10 }}>
                    {results.length} match{results.length !== 1 ? 'es' : ''}
                  </div>
                  {results.map(r => (
                    <div key={r.path} className="cb-search-result">
                      <div className="cb-search-result-title">{r.title}</div>
                      <div className="cb-search-result-meta">
                        {r.company && <span>{r.company}</span>}
                        {r.type && <span>· {r.type}</span>}
                        {r.approval_status && r.approval_status !== 'unknown' && (
                          <span>· {r.approval_status}</span>
                        )}
                        {r.status && <span>· {r.status}</span>}
                        {r.score && <span>· score {r.score}</span>}
                      </div>
                      <div className="cb-search-result-excerpt">{r.excerpt}</div>
                      <div style={{ fontSize: '0.62rem', color: 'var(--txt-muted)', marginTop: 4 }}>
                        {r.path}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
          {!searched && !query && (
            <div className="cb-empty">
              Start typing to search across the vault.
              <br />
              <span style={{ fontSize: '0.66rem', marginTop: 8, display: 'inline-block' }}>
                Tip: try <code>vercel</code>, <code>denver</code>, <code>gallery wall</code>, or <code>retired</code>.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}