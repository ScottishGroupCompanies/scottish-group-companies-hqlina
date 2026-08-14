const COMPANIES = [
  { value: null, label: 'All companies' },
  { value: 'Scottish Stained Glass', label: 'Scottish Stained Glass' },
  { value: 'Scottish Window Tinting', label: 'Scottish Window Tinting' },
  { value: 'Scottish Home Improvements', label: 'Scottish Home Improvements' },
];

const LEGACY_FILTER_MAP = {
  'SSG Classes': 'Scottish Stained Glass',
  'Stained Glass Classes': 'Scottish Stained Glass',
  'Church Restoration': 'Scottish Stained Glass',
};

const COMPANY_ALIASES = {
  'Scottish Stained Glass': ['scottish stained glass', 'ssg classes', 'stained glass classes', 'church restoration'],
  'Scottish Window Tinting': ['scottish window tinting', 'window tint', 'window film'],
  'Scottish Home Improvements': ['scottish home improvements', 'home improvements'],
};

const KEY = 'sgc-hq-company-filter';

export function loadCompanyFilter() {
  try {
    const stored = localStorage.getItem(KEY) || null;
    return LEGACY_FILTER_MAP[stored] || (COMPANIES.some(company => company.value === stored) ? stored : null);
  }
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
  const identity = `${agent.brand || ''} ${agent.division || ''} ${agent.company || ''} ${agent.display_name || ''} ${agent.profile_id || ''}`.toLowerCase();
  const aliases = COMPANY_ALIASES[filterValue] || [filterValue.toLowerCase()];
  return aliases.some(alias => identity.includes(alias));
}
