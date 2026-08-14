import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import ModernHQ from './shell/ModernHQ.jsx';
import SafeBoundary from './shell/SafeBoundary.jsx';
import { OperationsProvider } from './app/OperationsProvider.js';
import { AuthProvider } from './auth/AuthProvider.jsx';
import AuthGate from './auth/AuthGate.jsx';
import { OPERATIONS_MODES } from './domain/contracts.js';
import './styles/tokens.css';
import './styles/app.css';
import './visual/visual.css';
import './styles/command-center.css';
import './styles/premium-operations.css';
import './styles/intelligence.css';
import './styles/team-usage.css';
import './styles/pipeline-operations.css';
import './styles/agent-world.css';

const requestedMode = new URLSearchParams(window.location.search).get('operationsMode');
const operationsMode = requestedMode === OPERATIONS_MODES.DEMO
  ? OPERATIONS_MODES.DEMO
  : OPERATIONS_MODES.LIVE;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SafeBoundary>
      <AuthProvider>
        <AuthGate>
          <OperationsProvider mode={operationsMode}>
            <ModernHQ />
          </OperationsProvider>
        </AuthGate>
      </AuthProvider>
    </SafeBoundary>
  </StrictMode>,
);
