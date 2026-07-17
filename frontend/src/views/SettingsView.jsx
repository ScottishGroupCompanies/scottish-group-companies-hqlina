import { useState } from 'react';
import CompanyFilter, { loadCompanyFilter, saveCompanyFilter } from '../components/CompanyFilter.jsx';
import ViewSelector from '../components/ViewSelector.jsx';

const STORAGE_VIEW = 'sgc-hq-default-view';
const STORAGE_LEGACY = 'sgc-hq-allow-legacy';

export default function SettingsView({
  defaultView, onDefaultView,
  companyFilter, onCompanyFilter,
  apiOnline, dbAvailable,
}) {
  const [legacyEnabled, setLegacyEnabled] = useState(() => {
    try { return localStorage.getItem(STORAGE_LEGACY) === 'true'; }
    catch { return false; }
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)', maxWidth: 720 }}>
      <header className="section-head">
        <div>
          <h2>Settings</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: 4 }}>
            Application preferences. Stored in your browser only.
          </div>
        </div>
      </header>

      <section className="card">
        <h3 style={{ marginTop: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
          Default HQ view
        </h3>
        <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginBottom: 12 }}>
          Which view should open by default on the Agents page?
        </div>
        <ViewSelector value={defaultView} onChange={v => {
          onDefaultView?.(v);
          try { localStorage.setItem(STORAGE_VIEW, v); } catch {}
        }} includeDashboard={false} />
      </section>

      <section className="card">
        <h3 style={{ marginTop: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
          Default company filter
        </h3>
        <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginBottom: 12 }}>
          Filter the whole application to a single company by default.
        </div>
        <CompanyFilter
          value={companyFilter}
          onChange={v => { onCompanyFilter?.(v); saveCompanyFilter(v); }}
        />
        <div style={{ marginTop: 8 }}>
          <button type="button" onClick={() => { onCompanyFilter?.(null); saveCompanyFilter(null); }}>
            Reset to All companies
          </button>
        </div>
      </section>

      <section className="card">
        <h3 style={{ marginTop: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
          Connection status
        </h3>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <span style={{
            width: 10, height: 10, borderRadius: 999,
            background: apiOnline ? 'var(--ok)' : 'var(--danger)',
          }} />
          <span>FastAPI backend: {apiOnline ? 'Reachable' : 'Unreachable'}</span>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 6 }}>
          <span style={{
            width: 10, height: 10, borderRadius: 999,
            background: dbAvailable ? 'var(--ok)' : 'var(--danger)',
          }} />
          <span>Database (kanban.db): {dbAvailable ? 'Available' : 'Unavailable'}</span>
        </div>
        <div style={{ marginTop: 12, fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>
          Endpoint: <code style={{ fontFamily: 'var(--font-mono)' }}>http://127.0.0.1:8765/api/*</code> · proxied via Vite on :5173
        </div>
      </section>

      <section className="card">
        <h3 style={{ marginTop: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
          Legacy pixel-art view
        </h3>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={legacyEnabled}
            onChange={e => {
              setLegacyEnabled(e.target.checked);
              try { localStorage.setItem(STORAGE_LEGACY, String(e.target.checked)); } catch {}
            }}
          />
          <span>Show the legacy pixel office (OfficeCanvas.jsx) as a fallback view</span>
        </label>
        <div style={{ marginTop: 8, fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>
          The modern isometric view is the new default. The pixel office remains available only behind this flag for comparison.
        </div>
      </section>
    </div>
  );
}

export function loadDefaultView() {
  try {
    const v = localStorage.getItem(STORAGE_VIEW);
    if (v === 'spatial' || v === 'grid' || v === 'list') return v;
  } catch {}
  return 'spatial';
}