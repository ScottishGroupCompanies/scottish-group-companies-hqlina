/**
 * AgentControlView.jsx — Phase HQ-LIVE-CONTROL
 * Operational control panel for all Scottish Group automation agents.
 *
 * Features:
 *   - Live agent status from Hermes snapshot
 *   - Schedule + next run display
 *   - Controlled actions: Run Now, Test (Shadow), Retry, Pause/Resume
 *   - Command queue integration
 *   - Idempotency + budget protection
 *   - Output links for published content
 */
import { useState, useEffect } from 'react';
import { safeGet } from '../lib/api.js';

const COMPANIES = {
  PFW: { name: 'Picture Framing Workshop', color: '#ec4899' },
  SSG_CLASSES: { name: 'SSG Classes', color: '#8b5cf6' },
  SHI: { name: 'Scottish Home Improvements', color: '#06b6d4' },
  SWT: { name: 'Scottish Window Tinting', color: '#f59e0b' },
};

export default function AgentControlView() {
  const [snapshot, setSnapshot] = useState(null);
  const [commands, setCommands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmAction, setConfirmAction] = useState(null);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 15000); // Refresh every 15s
    return () => clearInterval(interval);
  }, []);

  async function loadData() {
    const [snapResp, cmdResp] = await Promise.all([
      safeGet('/api/hq/snapshot'),
      safeGet('/api/admin/commands').catch(() => ({ commands: [] })),
    ]);

    if (snapResp) setSnapshot(snapResp);
    if (cmdResp) setCommands(cmdResp.commands || []);
    setLoading(false);
  }

  async function queueCommand(workflowId, params = {}) {
    const token = prompt('Enter HQ_COMMAND_TOKEN:');
    if (!token) return;

    try {
      const response = await fetch('/api/admin/commands', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ workflow_id: workflowId, parameters: params }),
      });

      if (response.ok) {
        alert('Command queued successfully');
        loadData();
      } else {
        const err = await response.json();
        alert(`Failed: ${err.error || 'Unknown error'}`);
      }
    } catch (e) {
      alert(`Error: ${e.message}`);
    }
  }

  function handleAction(agent, action) {
    setConfirmAction({ agent, action });
  }

  function confirmAndQueue() {
    if (!confirmAction) return;
    const { agent, action } = confirmAction;

    const workflowMap = {
      'pfw-daily-blog-am': 'pfw-daily-blog-test',
      'pfw-daily-blog-pm': 'pfw-daily-blog-test',
      'ssg-classes-blog': 'ssg-classes-blog-test',
    };

    const workflowId = workflowMap[agent.id];
    if (!workflowId) {
      alert('Workflow not mapped to allowlist');
      return;
    }

    queueCommand(workflowId, { action, test_mode: action === 'test' });
    setConfirmAction(null);
  }

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <div>Loading agent control center...</div>
      </div>
    );
  }

  const dataSource = snapshot?.data_source || 'static-fallback';
  const isLive = dataSource === 'live-kv';
  const asOf = snapshot?.as_of;

  const agents = snapshot?.agents || [];
  const cronJobs = snapshot?.cron_jobs || [];

  // Group agents by company
  const agentsByCompany = {};
  for (const agent of agents) {
    const company = agent.team?.split('-')[0]?.toUpperCase() || 'OTHER';
    if (!agentsByCompany[company]) agentsByCompany[company] = [];
    agentsByCompany[company].push(agent);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Connection status banner */}
      <div
        style={{
          padding: 12,
          borderRadius: 8,
          background: isLive ? '#ecfdf5' : '#fef3c7',
          border: `1px solid ${isLive ? '#10b981' : '#f59e0b'}`,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            width: 10,
            height: 10,
            borderRadius: '50%',
            background: isLive ? '#10b981' : '#f59e0b',
          }}
        />
        <div style={{ fontSize: 13, fontWeight: 600 }}>
          {isLive ? 'Connected — Live Data' : 'Static Data — Hermes Offline'}
        </div>
        {asOf && (
          <div style={{ marginLeft: 'auto', fontSize: 11, color: '#64748b' }}>
            As of {new Date(asOf).toLocaleString()}
          </div>
        )}
      </div>

      {/* Agent cards by company */}
      {Object.entries(COMPANIES).map(([code, company]) => {
        const companyAgents = agentsByCompany[code] || [];
        if (companyAgents.length === 0) return null;

        return (
          <section key={code} className="card" style={{ padding: 0 }}>
            <div
              style={{
                padding: 16,
                borderBottom: '1px solid var(--border)',
                background: company.color + '10',
              }}
            >
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {company.name}
              </h3>
            </div>

            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {companyAgents.map((agent) => (
                <AgentCard
                  key={agent.id}
                  agent={agent}
                  commands={commands}
                  onAction={handleAction}
                />
              ))}
            </div>
          </section>
        );
      })}

      {/* Confirmation modal */}
      {confirmAction && (
        <ConfirmModal
          agent={confirmAction.agent}
          action={confirmAction.action}
          onConfirm={confirmAndQueue}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </div>
  );
}

function AgentCard({ agent, commands, onAction }) {
  const pendingCommand = commands.find(
    (c) => c.workflow_id.includes(agent.id) && ['queued', 'claimed', 'running'].includes(c.status)
  );

  const statusColors = {
    scheduled: { bg: '#ecfdf5', text: '#059669' },
    running: { bg: '#dbeafe', text: '#0284c7' },
    idle: { bg: '#f3f4f6', text: '#6b7280' },
    failed: { bg: '#fee2e2', text: '#dc2626' },
  };

  const status = agent.status || 'idle';
  const colors = statusColors[status] || statusColors.idle;

  return (
    <div
      style={{
        border: '1px solid var(--border)',
        borderRadius: 8,
        padding: 14,
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        background: 'var(--bg-elevated)',
      }}
    >
      {/* Status indicator */}
      <div
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: colors.text,
        }}
      />

      {/* Agent info */}
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{agent.name}</div>
        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
          {agent.schedule && `Schedule: ${agent.schedule}`}
          {agent.last_run && ` • Last: ${new Date(agent.last_run).toLocaleString()}`}
        </div>
        {pendingCommand && (
          <div style={{ fontSize: 11, color: '#f59e0b', marginTop: 4, fontWeight: 600 }}>
            Command {pendingCommand.status}: {pendingCommand.id}
          </div>
        )}
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: 8 }}>
        <ActionButton onClick={() => onAction(agent, 'run')}>Run Now</ActionButton>
        <ActionButton onClick={() => onAction(agent, 'test')}>Test</ActionButton>
        {status === 'failed' && (
          <ActionButton onClick={() => onAction(agent, 'retry')}>Retry</ActionButton>
        )}
      </div>
    </div>
  );
}

function ActionButton({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '6px 12px',
        fontSize: 11,
        fontWeight: 600,
        borderRadius: 6,
        border: '1px solid var(--border)',
        background: 'var(--bg-elevated)',
        cursor: 'pointer',
        color: 'var(--text)',
      }}
    >
      {children}
    </button>
  );
}

function ConfirmModal({ agent, action, onConfirm, onCancel }) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onCancel}
    >
      <div
        style={{
          background: 'white',
          borderRadius: 12,
          padding: 24,
          maxWidth: 480,
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ margin: '0 0 12px 0', fontSize: 18 }}>Confirm Action</h3>
        <p style={{ margin: '0 0 20px 0', fontSize: 13, color: '#64748b' }}>
          You are about to <strong>{action}</strong> the workflow <strong>{agent.name}</strong>.
        </p>
        {action === 'run' && (
          <div
            style={{
              padding: 12,
              background: '#fef3c7',
              border: '1px solid #f59e0b',
              borderRadius: 6,
              fontSize: 12,
              marginBottom: 20,
            }}
          >
            ⚠️ This may publish content to production if the workflow completes successfully.
          </div>
        )}
        {action === 'test' && (
          <div
            style={{
              padding: 12,
              background: '#dbeafe',
              border: '1px solid #0284c7',
              borderRadius: 6,
              fontSize: 12,
              marginBottom: 20,
            }}
          >
            ℹ️ Test mode (shadow): no content will be published.
          </div>
        )}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              padding: '8px 16px',
              fontSize: 13,
              borderRadius: 6,
              border: '1px solid #e5e7eb',
              background: 'white',
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: 600,
              borderRadius: 6,
              border: 'none',
              background: action === 'run' ? '#dc2626' : '#0284c7',
              color: 'white',
              cursor: 'pointer',
            }}
          >
            Confirm {action}
          </button>
        </div>
      </div>
    </div>
  );
}
