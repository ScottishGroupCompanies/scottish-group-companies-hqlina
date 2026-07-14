import { useState, useEffect, useCallback } from 'react';
import './CompanyBrain.css';

const BASE = '/api/brain';

async function safeFetch(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn('[CompanyBrain] fetch failed:', url, e.message);
    return null;
  }
}

function StatusBadge({ classification }) {
  if (!classification) return null;
  return (
    <span className={`cb-status-badge ${classification.status}`}>
      {classification.label}
    </span>
  );
}

function CompanyCard({ company, onClick }) {
  const cls = company.classification || {};
  return (
    <div className="cb-company-card" onClick={() => onClick(company.id)}>
      <div className="cb-short">{company.short}</div>
      <StatusBadge classification={cls} />
      <div className="cb-name">{company.name}</div>
      <div className="cb-blurb">{company.blurb}</div>
      <div className="cb-counts">
        <span><strong>{cls.note_count ?? 0}</strong> notes</span>
        <span><strong>{company.domain_count ?? 0}</strong> domains</span>
      </div>
    </div>
  );
}

function SummaryCard({ label, value }) {
  return (
    <div className="cb-stat">
      <div className="cb-stat-value">{value ?? '—'}</div>
      <div className="cb-stat-label">{label}</div>
    </div>
  );
}

export function CompanyBrainHome({ onSelectCompany }) {
  const [summary, setSummary] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    const [sum, comp] = await Promise.all([
      safeFetch(`${BASE}/summary`),
      safeFetch(`${BASE}/companies`),
    ]);
    if (sum) setSummary(sum);
    if (comp?.companies) setCompanies(comp.companies);
    setIsLoading(false);
    setError(sum === null && comp === null ? 'Backend unreachable' : null);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  if (isLoading) {
    return (
      <div className="cb-shell">
        <div className="cb-empty">Loading Company Brain…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="cb-shell">
        <div className="cb-empty">⚠ {error}. Backend may be offline.</div>
      </div>
    );
  }

  return (
    <div className="cb-shell">
      <div className="cb-header">
        <h1>Company Brain</h1>
        <div className="cb-sub">
          Read-only visual preview of the SGC Company Brain vault.
          Source: <strong>~/sgc-company-brain</strong>. No write access.
        </div>
      </div>
      <div className="cb-content">
        <h2 className="cb-section-title">Overview</h2>
        <div className="cb-summary-row">
          <SummaryCard label="Operating Units" value={summary?.operating_units} />
          <SummaryCard label="Knowledge Files" value={summary?.total_notes} />
          <SummaryCard label="Registered Domains" value={summary?.total_domains} />
          <SummaryCard label="Internal Brands" value={summary?.internal_brands} />
          <SummaryCard label="Open Approvals" value={summary?.open_approvals} />
          <SummaryCard label="Populated Companies" value={summary?.populated_companies} />
        </div>

        <h2 className="cb-section-title">Operating Units</h2>
        <div className="cb-company-grid">
          {companies.map(c => (
            <CompanyCard key={c.id} company={c} onClick={onSelectCompany} />
          ))}
        </div>
      </div>
    </div>
  );
}