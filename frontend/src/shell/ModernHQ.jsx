/**
 * Modernized HQ shell — light, glass, premium SaaS layout.
 * Default view: Overview. Sidebar navigation to 9 sections. Right-side
 * agent inspector drawer. Command bar in topbar. Company filter persists
 * via localStorage.
 */
import { useMemo, useState } from 'react';
import { useHQData } from '../hooks/useHQData.js';
import { loadCompanyFilter, saveCompanyFilter, matchesCompany } from '../components/CompanyFilter.jsx';
import Sidebar, { Topbar, CommandBar } from './Shell.jsx';
import AgentInspector from '../components/AgentInspector.jsx';
import OverviewView from '../views/OverviewView.jsx';
import AgentsView from '../views/AgentsView.jsx';
import TasksView from '../views/TasksView.jsx';
import ApprovalsView from '../views/ApprovalsView.jsx';
import ModelsView from '../views/ModelsView.jsx';
import AutomationsView from '../views/AutomationsView.jsx';
import ReportsView from '../views/ReportsView.jsx';
import ActivityView from '../views/ActivityView.jsx';
import SettingsView, { loadDefaultView } from '../views/SettingsView.jsx';
import CompanyFilter from '../components/CompanyFilter.jsx';
import SSGPipelineTeamView from '../views/SSGPipelineTeamView.jsx';
import PFWTeamView from '../views/PFWTeamView.jsx';
import AgentControlView from '../views/AgentControlView.jsx';
import CommandCenterView from '../views/CommandCenterView.jsx';
import AgentWorldView from '../views/AgentWorldView.jsx';
import { useOperations } from '../app/OperationsProvider.js';
import { CompaniesView, TeamsView, ContentPipelineView } from '../views/OperationsViews.jsx';
import { operationalStatus, agentUsageSummary } from '../lib/operations.js';
import { lazy, Suspense } from 'react';
import { useAuth } from '../auth/AuthProvider.jsx';
// Phase H: single canonical AI Headquarters
const AIHeadquarters = lazy(() => import('../hq/AIHeadquarters.jsx'));

// Presentation Safe Mode — routes reachable from navigation. Any other
// section value (a hidden route opened directly, or an invalid one) is
// redirected to 'overview' so the app never shows a blank page or crash.
const PRESENTATION_ROUTES = ['command-center', 'agent-world', 'overview', 'companies', 'teams', 'agents', 'tasks', 'automations', 'content-pipeline', 'approvals', 'models', 'activity', 'ssg-pipeline', 'pfw-pipeline', 'ai-headquarters', 'agent-control'];
function safeSection(s) {
  return PRESENTATION_ROUTES.includes(s) ? s : 'overview';
}

export default function ModernHQ() {
  const [section, setSectionRaw] = useState('command-center');
  const setSection = (s) => setSectionRaw(safeSection(typeof s === 'function' ? s(section) : s));
  const canonicalOperations = useOperations();
  const auth = useAuth();
  const data = useHQData({ enabled: section !== 'agent-world' });
  const {
    agents, tasks, activity, approvals, metrics, automation,
    companies, aiTasks, outputs, usage, usageLedger, tasksByDay, dbAvailable, apiOnline,
    lastPoll, refresh, summary, freshnessStatus, snapshotGeneratedAt,
  } = data;

  const [companyFilter, setCompanyFilter] = useState(() => loadCompanyFilter());
  const [defaultView, setDefaultView] = useState(loadDefaultView());
  const [selectedAgent, setSelectedAgent] = useState(null);

  /* Filter agents by company for everything that uses them */
  const filteredAgents = useMemo(() => {
    if (!companyFilter) return agents;
    return agents.filter(a => matchesCompany(a, companyFilter));
  }, [agents, companyFilter]);

  const approvalCount = (approvals?.approvals || approvals || []).length;
  const operational = operationalStatus(agents, automation?.all_crons || automation?.automations || [], freshnessStatus);
  const canonicalOperational = section === 'agent-world' ? {
    label: canonicalOperations.model.meta.mode.toUpperCase(),
    reason: `Canonical Agent World source: ${canonicalOperations.model.meta.freshnessStatus}`,
  } : operational;
  const canonicalSections = new Set(['command-center', 'agents', 'tasks', 'teams', 'automations', 'models']);

  /* Map command-bar jumps to section + selection */
  function handleJump(kind, id) {
    if (kind === 'agent') {
      const a = agents.find(x => x.profile_id === id);
      if (a) { setSelectedAgent(a); setSection('agents'); }
    } else if (kind === 'task') {
      setSection('tasks');
    } else if (kind === 'company') {
      setCompanyFilter(id);
      saveCompanyFilter(id);
    }
  }

  // Temporary compatibility bridge: the legacy inspector still expects the
  // old agent field names. Remove when Agents/Inspector migrate to the model.
  function selectCanonicalAgent(agent) {
    setSelectedAgent({
      ...agent,
      profile_id: agent.id,
      display_name: agent.displayName,
      current_status: String(agent.status || 'unknown').toUpperCase(),
    });
  }

  /* Detail data for the inspector */
  const selectedAgentDetail = useMemo(() => {
    if (!selectedAgent) return null;
    const recent = (tasks || []).filter(t => t.assignee === selectedAgent.profile_id).slice(0, 10);
    return { ...selectedAgent, recent, usage: agentUsageSummary(usageLedger, selectedAgent.profile_id) };
  }, [selectedAgent, tasks, usageLedger]);

  return (
    <div className="app-shell">
      <Topbar
        apiOnline={apiOnline}
        dbAvailable={dbAvailable}
        lastPoll={lastPoll}
        freshnessStatus={freshnessStatus}
        snapshotGeneratedAt={snapshotGeneratedAt}
        operationalStatus={canonicalOperational}
        onRefresh={section === 'agent-world' ? canonicalOperations.refresh : refresh}
        commandBar={
          <CommandBar
            agents={agents}
            tasks={tasks}
            companies={companies}
            onJump={handleJump}
          />
        }
        onSignOut={auth.signOut}
      />

      <Sidebar
        active={section}
        onNavigate={setSection}
        approvalCount={approvalCount}
        agents={agents}
      />

      <main className="app-content">
        {/* Legacy page toolbar; Command Center owns one canonical company scope. */}
        {!['command-center', 'agent-world'].includes(section) && <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '12px 20px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-elevated)',
        }}>
          <CompanyFilter
            value={companyFilter}
            onChange={v => { setCompanyFilter(v); saveCompanyFilter(v); }}
            compact
          />
          <div style={{ flex: 1 }} />
          <button type="button" onClick={canonicalSections.has(section) ? canonicalOperations.refresh : refresh} style={{ fontSize: 'var(--fs-xs)' }}>
            ↻ Refresh
          </button>
        </div>}

        <div className={['command-center', 'agent-world'].includes(section) ? 'app-view app-view--command' : 'app-view'}>
          {section === 'command-center' && (
            <CommandCenterView
              onNavigate={setSection}
              onSelectAgent={selectCanonicalAgent}
            />
          )}
          {section === 'agent-world' && <AgentWorldView onNavigate={setSection} />}
          {section === 'overview' && (
            <OverviewView
              agents={filteredAgents}
              tasks={tasks}
              activity={activity}
              metrics={metrics}
              summary={{ ...summary, total: filteredAgents.length }}
              outputs={outputs}
              tasksByDay={tasksByDay}
              apiOnline={apiOnline}
              dbAvailable={dbAvailable}
              lastPoll={lastPoll}
              refresh={refresh}
              companyFilter={companyFilter}
              onSelectAgent={setSelectedAgent}
              onNavigate={setSection}
            />
          )}
          {section === 'companies' && <CompaniesView agents={agents} automations={automation?.all_crons || automation?.automations || []} activity={activity} />}
          {section === 'teams' && <TeamsView />}
          {section === 'content-pipeline' && <ContentPipelineView automations={automation?.all_crons || automation?.automations || []} outputs={outputs} approvals={approvals?.approvals || []} />}
          {section === 'agents' && (
            <AgentsView onSelect={selectCanonicalAgent} companyFilter={companyFilter} />
          )}
          {section === 'tasks' && (
            <TasksView companyFilter={companyFilter} />
          )}
          {section === 'approvals' && (
            <ApprovalsView
              approvals={approvals}
              superseded={approvals?.superseded}
              dbAvailable={dbAvailable}
            />
          )}
          {section === 'models' && (
            <ModelsView
              aiTasks={aiTasks}
              automation={automation}
              tasks={tasks}
              agents={filteredAgents}
              usage={usage}
            />
          )}
          {section === 'automations' && (
            <AutomationsView />
          )}
          {section === 'reports' && (
            <ReportsView
              tasks={tasks}
              agents={filteredAgents}
              activity={activity}
              metrics={metrics}
            />
          )}
          {section === 'activity' && (
            <ActivityView activity={activity} agents={agents} />
          )}
          {section === 'settings' && (
            <SettingsView
              defaultView={defaultView}
              onDefaultView={setDefaultView}
              companyFilter={companyFilter}
              onCompanyFilter={(v) => { setCompanyFilter(v); saveCompanyFilter(v); }}
              apiOnline={apiOnline}
              dbAvailable={dbAvailable}
            />
          )}
          {section === 'ssg-pipeline' && (
            <SSGPipelineTeamView />
          )}
          {section === 'pfw-pipeline' && (
            <PFWTeamView />
          )}
          {section === 'agent-control' && (
            <AgentControlView />
          )}
        </div>
      </main>

      {/* Phase H: single canonical AI Headquarters */}
      {section === 'ai-headquarters' && (
        <div style={{ position:'fixed', inset:0, zIndex:100, display:'flex', flexDirection:'column' }}>
          <Suspense fallback={
            <div style={{ flex:1, background:'#050b18', display:'flex', alignItems:'center', justifyContent:'center', color:'#10b981', fontSize:12, letterSpacing:'.1em' }}>
              LOADING AI HEADQUARTERS…
            </div>
          }>
            <AIHeadquarters onExit={() => setSection('overview')} />
          </Suspense>
        </div>
      )}

      {selectedAgentDetail && (
        <AgentInspector
          agent={selectedAgentDetail}
          agents={agents}
          recentTasks={selectedAgentDetail.recent}
          cronJobs={(automation?.all_crons || automation?.cron_summary || []).filter(j =>
                    j.managed_by?.includes?.(selectedAgentDetail.profile_id)
                  )}
          approvals={(approvals?.approvals || []).filter(a => a.assignee === selectedAgentDetail.profile_id)}
          onClose={() => setSelectedAgent(null)}
        />
      )}
    </div>
  );
}
