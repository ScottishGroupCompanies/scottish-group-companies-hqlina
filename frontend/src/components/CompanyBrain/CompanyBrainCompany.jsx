import { useState, useEffect, useCallback } from 'react';
import './CompanyBrain.css';

const BASE = '/api/brain';

async function safeFetch(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn('[CompanyDetail] fetch failed:', url, e.message);
    return null;
  }
}

const TYPE_LABELS = {
  company: 'Identity',
  'brand-standard': 'Brand Standards',
  sop: 'Strategy',
  decision: 'Decision',
  content: 'Content',
  automation: 'Automation',
  'agent-memory': 'Agent Memory',
  'agent-report': 'Agent Report',
};

const TYPE_ORDER = ['company', 'brand-standard', 'sop', 'decision', 'content', 'automation', 'agent-memory', 'agent-report'];

function NoteRow({ note }) {
  return (
    <div className="cb-note-item">
      <div className="cb-note-title">{note.title}</div>
      <div className="cb-note-meta">
        {note.approval_status && note.approval_status !== 'unknown' && (
          <span className={`cb-note-badge ${note.approval_status}`}>{note.approval_status}</span>
        )}
        {note.confidence && note.confidence && (
          <span className={`cb-note-badge ${note.confidence}`}>{note.confidence}</span>
        )}
        {note.owner && <span>· {note.owner}</span>}
        {note.created && <span>· {note.created}</span>}
      </div>
    </div>
  );
}

export function CompanyBrainCompany({ companyId, companies, onBack, onSelectNote }) {
  const [notes, setNotes] = useState([]);
  const [companiesData, setCompaniesData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    const [notesData, compData] = await Promise.all([
      safeFetch(`${BASE}/companies/${companyId}/notes`),
      safeFetch(`${BASE}/companies`),
    ]);
    if (notesData?.notes) setNotes(notesData.notes);
    if (compData?.companies) setCompaniesData(compData.companies);
    setIsLoading(false);
  }, [companyId]);

  useEffect(() => {
    load();
  }, [load]);

  const company = (companiesData || companies || []).find(c => c.id === companyId);

  // Group notes by type
  const byType = {};
  for (const n of notes) {
    if (!byType[n.type]) byType[n.type] = [];
    byType[n.type].push(n);
  }
  // Sort notes within each type by title
  for (const t of Object.keys(byType)) {
    byType[t].sort((a, b) => a.title.localeCompare(b.title));
  }

  return (
    <div className="cb-shell">
      <div className="cb-header">
        <button className="cb-back-btn" onClick={onBack}>← Back to overview</button>
        <h1>{company?.name || companyId}</h1>
        <div className="cb-sub">
          {company?.blurb || ''}
          {company && (
            <>
              {' · '}
              <strong>{company.classification?.label || 'PENDING'}</strong>
              {' · '}
              <strong>{notes.length}</strong> notes
              {' · '}
              <strong>{company.domain_count ?? 0}</strong> domains
            </>
          )}
        </div>
      </div>
      <div className="cb-content">
        {isLoading ? (
          <div className="cb-empty">Loading…</div>
        ) : notes.length === 0 ? (
          <div className="cb-empty">
            No knowledge populated yet for {company?.name || companyId}.<br />
            Population deferred to a later phase.
          </div>
        ) : (
          <div className="cb-detail-grid">
            {TYPE_ORDER.filter(t => byType[t]).map(t => (
              <div key={t} className="cb-detail-card">
                <h3>{TYPE_LABELS[t] || t} ({byType[t].length})</h3>
                {byType[t].map(n => (
                  <NoteRow key={n.id || n.path} note={n} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}