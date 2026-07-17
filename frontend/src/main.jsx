import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import ModernHQ from './shell/ModernHQ.jsx';
import './styles/tokens.css';
import './styles/app.css';
import './visual/visual.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ModernHQ />
  </StrictMode>,
);