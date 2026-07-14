import { useState, useEffect, useCallback } from 'react';
import { CompanyBrainHome } from './CompanyBrainHome.jsx';
import { CompanyBrainCompany } from './CompanyBrainCompany.jsx';
import { KnowledgeGraph } from './KnowledgeGraph.jsx';
import { DigitalProperties } from './DigitalProperties.jsx';
import { SearchBrain } from './SearchBrain.jsx';
import './CompanyBrain.css';

const BASE = '/api/brain';

async function safeFetch(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    return null;
  }
}

const SUB_TABS = [
  { id: 'home', label: 'Overview' },
  { id: 'graph', label: 'Knowledge Graph' },
  { id: 'domains', label: 'Digital Properties' },
  { id: 'search', label: 'Search' },
];

export function CompanyBrain({ initialCompany = null }) {
  const [companies, setCompanies] = useState([]);
  const [selectedCompany, setSelectedCompany] = useState(initialCompany);
  const [activeSubTab, setActiveSubTab] = useState('home');

  useEffect(() => {
    safeFetch(`${BASE}/companies`).then(d => {
      if (d?.companies) setCompanies(d.companies);
    });
  }, []);

  const handleSelectCompany = useCallback((id) => {
    setSelectedCompany(id);
    setActiveSubTab('home');
  }, []);

  const handleBack = useCallback(() => {
    setSelectedCompany(null);
  }, []);

  // If a company is selected, show the company detail
  if (selectedCompany) {
    return (
      <div className="cb-shell">
        <CompanyBrainCompany
          companyId={selectedCompany}
          companies={companies}
          onBack={handleBack}
        />
      </div>
    );
  }

  return (
    <div className="cb-shell">
      <div className="cb-tabs">
        {SUB_TABS.map(t => (
          <button
            key={t.id}
            className={`cb-tab ${activeSubTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveSubTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeSubTab === 'home' && (
        <CompanyBrainHome onSelectCompany={handleSelectCompany} />
      )}
      {activeSubTab === 'graph' && (
        <KnowledgeGraph
          companies={companies}
          onSelectCompany={handleSelectCompany}
        />
      )}
      {activeSubTab === 'domains' && (
        <DigitalProperties onSelectCompany={handleSelectCompany} />
      )}
      {activeSubTab === 'search' && <SearchBrain />}
    </div>
  );
}