/**
 * Modernized HQ shell — light, glass, premium SaaS layout.
 * Default view: Overview. Sidebar navigation to 9 sections. Right-side
 * agent inspector drawer. Command bar in topbar. Company filter persists
 * via localStorage.
 */
import { useEffect, useMemo, useState } from 'react';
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
import { lazy, Suspense } from 'react';
const MissionControlView = lazy(() => import('../views/MissionControlView.jsx'));
// Phase E: scene-based HQ (primary)
const HQSceneView        = lazy(() => import('../scene/HQSceneView.jsx'));
// Phase D: procedural simulator — archived as Experimental Simulator
const HQSimulatorView    = lazy(() => import('../sim/HQSimulatorView.jsx'));

export default function ModernHQ() {
  const data = useHQData();
  const {
    agents, tasks, activity, approvals, metrics, automation,
    companies, aiTasks, cronHealth, outputs, usage, tasksByDay, dbAvailable, apiOnline,
    lastPoll, isLoading, refresh, summary,
  } = data;

  const [section, setSection] = useState('overview');
  const [companyFilter, setCompanyFilter] = useState(() => loadCompanyFilter());
  const [defaultView, setDefaultView] = useState(loadDefaultView());
  const [selectedAgent, setSelectedAgent] = useState(null);

  /* Filter agents by company for everything that uses them */
  const filteredAgents = useMemo(() => {
    if (!companyFilter) return agents;
    return agents.filter(a => matchesCompany(a, companyFilter));
  }, [agents, companyFilter]);

  const approvalCount = (approvals?.approvals || approvals || []).length;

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

  /* Detail data for the inspector */
  const selectedAgentDetail = useMemo(() => {
    if (!selectedAgent) return null;
    const recent = (tasks || []).filter(t => t.assignee === selectedAgent.profile_id).slice(0, 10);
    const cronJobs = (automation?.all_crons || automation?.cron_summary || automation?.crons || []).filter(j =>
      j.managed_by?.includes?.(selectedAgent.profile_id) ||
      j.id === (selectedAgent.managed_by?.split(' ').pop())
    );
    return { ...selectedAgent, recent };
  }, [selectedAgent, tasks, automation]);

  return (
    <div className="app-shell">
      <Topbar
        apiOnline={apiOnline}
        dbAvailable={dbAvailable}
        lastPoll={lastPoll}
        onRefresh={refresh}
        commandBar={
          <CommandBar
            agents={agents}
            tasks={tasks}
            companies={companies}
            onJump={handleJump}
          />
        }
      />

      <Sidebar
        active={section}
        onNavigate={setSection}
        approvalCount={approvalCount}
      />

      <main className="app-content">
        {/* Sub-toolbar with company filter (persists across navigation) */}
        <div style={{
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
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>
            {filteredAgents.length} of {agents.length} agents
          </span>
          <div style={{ flex: 1 }} />
          <button type="button" onClick={refresh} style={{ fontSize: 'var(--fs-xs)' }}>
            ↻ Refresh
          </button>
        </div>

        <div style={{ padding: 20 }}>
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
          {section === 'agents' && (
            <AgentsView
              agents={filteredAgents}
              onSelect={setSelectedAgent}
              companyFilter={companyFilter}
              onNavigate={setSection}
            />
          )}
          {section === 'tasks' && (
            <TasksView
              tasks={tasks}
              agents={filteredAgents}
              companyFilter={companyFilter}
              onSelect={() => {}}
            />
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
        </div>
      </main>

      {/* HQ Scene — Phase E, scene-based (primary visual) */}
      {section === 'hq-scene' && (
        <div style={{ position:'fixed', inset:0, zIndex:100, display:'flex', flexDirection:'column' }}>
          <div style={{ position:'absolute', top:10, right:14, zIndex:101 }}>
            <button onClick={() => setSection('overview')} style={{
              background:'rgba(5,11,24,.9)', border:'1px solid #1e3a5f', borderRadius:8,
              color:'#94a3b8', fontSize:11, padding:'5px 12px', cursor:'pointer',
            }}>
              ← Exit HQ
            </button>
          </div>
          <Suspense fallback={
            <div style={{ flex:1, background:'#050b18', display:'flex', alignItems:'center', justifyContent:'center', color:'#3b82f6', fontSize:12, letterSpacing:'.1em' }}>
              LOADING HQ…
            </div>
          }>
            <HQSceneView />
          </Suspense>
        </div>
      )}

      {/* HQ Simulator — Phase D procedural, archived as Experimental Simulator */}
      {section === 'hq-simulator' && (
        <div style={{ position:'fixed', inset:0, zIndex:100, display:'flex', flexDirection:'column' }}>
          <div style={{ position:'absolute', top:10, right:14, zIndex:101 }}>
            <button onClick={() => setSection('overview')} style={{
              background:'rgba(5,24,5,.9)', border:'1px solid #064e3b', borderRadius:8,
              color:'#86efac', fontSize:11, padding:'5px 12px', cursor:'pointer',
            }}>
              ← Exit Simulator
            </button>
          </div>
          <Suspense fallback={
            <div style={{ flex:1, background:'#050b18', display:'flex', alignItems:'center', justifyContent:'center', color:'#10b981', fontSize:12, letterSpacing:'.1em' }}>
              LOADING HQ SIMULATOR…
            </div>
          }>
            <HQSimulatorView />
          </Suspense>
        </div>
      )}

      {/* Mission Control — neural ops */}
      {section === 'mission-control' && (
        <div style={{ position:'fixed', inset:0, zIndex:100, display:'flex', flexDirection:'column' }}>
          {/* Thin escape bar */}
          <div style={{ position:'absolute', top:10, right:14, zIndex:101 }}>
            <button onClick={() => setSection('overview')} style={{
              background:'rgba(5,11,24,.9)', border:'1px solid #1e3a5f', borderRadius:8,
              color:'#94a3b8', fontSize:11, padding:'5px 12px', cursor:'pointer',
            }}>
              ← Exit Mission Control
            </button>
          </div>
          <Suspense fallback={
            <div style={{ flex:1, background:'#050b18', display:'flex', alignItems:'center', justifyContent:'center', color:'#3b82f6', fontSize:12, letterSpacing:'.1em' }}>
              LOADING NEURAL SCENE…
            </div>
          }>
            <MissionControlView />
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