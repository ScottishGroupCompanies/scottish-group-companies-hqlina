import { Component } from 'react';

/**
 * SafeBoundary — presentation-safe error boundary.
 * Any render exception is caught and shown as a clean "Data temporarily
 * unavailable" state with a Retry action, instead of a white screen, a
 * crash, or an exposed developer stack trace.
 */
export default class SafeBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    // Log to console only; never surface internals to the UI.
    console.warn('[SGC HQ] Recovered from render error:', error?.message);
  }

  handleRetry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          position: 'fixed', inset: 0,
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 16,
          background: 'var(--bg, #f8fafc)',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: '#334155' }}>
            Data temporarily unavailable
          </div>
          <div style={{ fontSize: 13, color: '#64748b' }}>
            The view could not be displayed right now.
          </div>
          <button
            type="button"
            onClick={this.handleRetry}
            style={{
              padding: '8px 20px', borderRadius: 8,
              background: '#2E6B30', color: '#fff',
              border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600,
            }}
          >
            ↻ Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
