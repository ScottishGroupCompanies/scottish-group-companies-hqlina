import { useState, useEffect, useCallback } from 'react';
import './CompanyBrain.css';

const BASE = '/api/brain';

async function safeFetch(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn('[DigitalProperties] fetch failed:', url, e.message);
    return null;
  }
}

const COMPANY_OPTIONS = [
  { value: '', label: 'All companies' },
  { value: 'scottish-group-companies', label: 'Scottish Group Companies' },
  { value: 'scottish-home-improvements', label: 'Scottish Home Improvements' },
  { value: 'scottish-stained-glass', label: 'Scottish Stained Glass' },
  { value: 'ssg-academy', label: 'SSG Academy & Classes' },
  { value: 'scottish-window-tinting', label: 'Scottish Window Tinting' },
  { value: 'scottish-window-solutions', label: 'Scottish Window Solutions' },
  { value: 'picture-framing-workshop', label: 'Picture Framing Workshop' },
  { value: 'future-development', label: 'Future Development' },
  { value: 'retired', label: 'Retired' },
];

const PTYPE_OPTIONS = [
  { value: '', label: 'All property types' },
  { value: 'primary-brand-site', label: 'Primary brand site' },
  { value: 'internal-brand-site', label: 'Internal brand site' },
  { value: 'regional-site', label: 'Regional site' },
  { value: 'location-page', label: 'Location page' },
  { value: 'future-development', label: 'Future development' },
  { value: 'retired-domain', label: 'Retired domain' },
];

const COMPANY_LABEL = Object.fromEntries(COMPANY_OPTIONS.map(o => [o.value, o.label]));

export function DigitalProperties({ onSelectCompany }) {
  const [domains, setDomains] = useState([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [filters, setFilters] = useState({
    company: '',
    property_type: '',
    active: null,
    development: null,
    retired: null,
    search: '',
  });

  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    if (filters.company) params.set('company', filters.company);
    if (filters.property_type) params.set('property_type', filters.property_type);
    if (filters.active !== null) params.set('active', filters.active ? 'true' : 'false');
    if (filters.development !== null) params.set('development', filters.development ? 'true' : 'false');
    if (filters.retired !== null) params.set('retired', filters.retired ? 'true' : 'false');
    return `${BASE}/domains?${params.toString()}`;
  }, [filters]);

  const load = useCallback(async () => {
    setIsLoading(true);
    const data = await safeFetch(buildUrl());
    if (data?.domains) setDomains(data.domains);
    setTotal(data?.count || 0);
    setIsLoading(false);
  }, [buildUrl]);

  useEffect(() => { load(); }, [load]);

  // Local search filter (client-side after backend filter)
  const filtered = domains.filter(d => {
    if (!filters.search) return true;
    const q = filters.search.toLowerCase();
    return d.domain.toLowerCase().includes(q) ||
      (d.internal_brand || '').toLowerCase().includes(q);
  });

  const toggleFilter = (key) => {
    setFilters(f => ({ ...f, [key]: f[key] === true ? null : true }));
  };

  return (
    <div className="cb-shell">
      <div className="cb-header">
        <h1>Digital Properties</h1>
        <div className="cb-sub">
          <strong>{total}</strong> registered domains · future + retired shown with warnings
        </div>
      </div>
      <div className="cb-content">
        <div className="cb-domains-wrap">
          <div className="cb-domains-filters">
            <select value={filters.company} onChange={e => setFilters(f => ({ ...f, company: e.target.value }))}>
              {COMPANY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select value={filters.property_type} onChange={e => setFilters(f => ({ ...f, property_type: e.target.value }))}>
              {PTYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <button className={filters.active === true ? 'active' : ''} onClick={() => toggleFilter('active')}>Active</button>
            <button className={filters.development === true ? 'active' : ''} onClick={() => toggleFilter('development')}>Development</button>
            <button className={filters.retired === true ? 'active' : ''} onClick={() => toggleFilter('retired')}>Retired</button>
            <input
              type="text"
              placeholder="Search domain or brand…"
              value={filters.search}
              onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
            />
          </div>
          <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
            <table className="cb-domains-table">
              <thead>
                <tr>
                  <th>Domain</th>
                  <th>Parent</th>
                  <th>Internal Brand</th>
                  <th>Property Type</th>
                  <th>Lifecycle</th>
                  <th>Verification</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={6} className="cb-empty">Loading…</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={6} className="cb-empty">No domains match your filters.</td></tr>
                ) : (
                  filtered.slice(0, 200).map(d => (
                    <tr key={`${d.domain}-${d.registry}`}>
                      <td><code>{d.domain}</code>{d.warning && <div className={`cb-warn ${d.property_type === 'retired-domain' ? 'danger' : ''}`}>{d.warning}</div>}</td>
                      <td>{COMPANY_LABEL[d.parent_operating_unit] || d.parent_operating_unit}</td>
                      <td>{d.internal_brand || <span style={{ color: 'var(--txt-muted)' }}>—</span>}</td>
                      <td>{d.property_type}</td>
                      <td>{d.lifecycle || <span style={{ color: 'var(--txt-muted)' }}>—</span>}</td>
                      <td style={{ fontSize: '0.66rem', color: 'var(--txt-muted)' }}>{d.verification_status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {filtered.length > 200 && (
              <div className="cb-empty">
                Showing first 200 of {filtered.length}. Refine your search to narrow down.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}