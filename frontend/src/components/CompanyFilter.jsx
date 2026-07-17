const COMPANIES = [
  { value: null, label: 'All companies' },
  { value: 'Scottish Group Companies', label: 'Scottish Group Companies' },
  { value: 'Scottish Stained Glass', label: 'Scottish Stained Glass' },
  { value: 'Church Restoration', label: 'Church Restoration' },
  { value: 'SSG Classes', label: 'Stained Glass Classes' },
  { value: 'Scottish Window Tinting', label: 'Scottish Window Tinting' },
  { value: 'Scottish Home Improvements', label: 'Scottish Home Improvements' },
  { value: 'Picture Framing Workshop', label: 'Picture Framing Workshop' },
  { value: 'Shared', label: 'Shared Operations' },
];

const KEY = 'sgc-hq-company-filter';

export function loadCompanyFilter() {
  try { return localStorage.getItem(KEY) || null; }
  catch { return null; }
}

export function saveCompanyFilter(value) {
  try { if (value) localStorage.setItem(KEY, value); else localStorage.removeItem(KEY); }
  catch { /* noop */ }
}

export default function CompanyFilter({ value, onChange, compact = false }) {
  return (
    <select
      value={value ?? ''}
      onChange={e => onChange?.(e.target.value || null)}
      style={{
        padding: compact ? '4px 8px' : '6px 10px',
        fontSize: 'var(--fs-sm)',
        minWidth: compact ? 140 : 200,
      }}
    >
      {COMPANIES.map(c => (
        <option key={c.label} value={c.value ?? ''}>{c.label}</option>
      ))}
    </select>
  );
}

export function matchesCompany(agent, filterValue) {
  if (!filterValue) return true;
  const brand = (agent.brand || '').toLowerCase();
  const division = (agent.division || '').toLowerCase();
  const f = filterValue.toLowerCase();
  return brand.includes(f) || division.includes(f);
}