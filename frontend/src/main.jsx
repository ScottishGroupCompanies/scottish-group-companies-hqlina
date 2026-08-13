import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import ModernHQ from './shell/ModernHQ.jsx';
import SafeBoundary from './shell/SafeBoundary.jsx';
import { OperationsProvider } from './app/OperationsProvider.js';
import './styles/tokens.css';
import './styles/app.css';
import './visual/visual.css';
import './styles/command-center.css';
import './styles/premium-operations.css';
import './styles/intelligence.css';
import './styles/team-usage.css';
import './styles/pipeline-operations.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SafeBoundary>
      <OperationsProvider>
        <ModernHQ />
      </OperationsProvider>
    </SafeBoundary>
  </StrictMode>,
);
