import { useState } from 'react';

import { useAuth } from './AuthProvider.jsx';

function safeAuthMessage(error) {
  if (error?.status === 400 || error?.status === 401 || /invalid login/i.test(error?.message || '')) {
    return 'Email or password was not accepted.';
  }
  return 'Authentication could not be completed. Please try again.';
}

export default function AuthGate({ children }) {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!auth.configured) return <AuthShell title="Authentication unavailable" message="SGC HQ authentication is not configured on this device." />;
  if (auth.loading) return <AuthShell title="Restoring secure session" message="Checking your SGC HQ access." busy />;
  if (auth.session && !auth.needsPassword) return children;

  const invitation = Boolean(auth.session && auth.needsPassword);
  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    if (invitation && (password.length < 8 || password !== confirmPassword)) {
      setError(password.length < 8 ? 'Password must contain at least 8 characters.' : 'Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      if (invitation) await auth.updatePassword(password);
      else await auth.signIn(email.trim(), password);
    } catch (cause) {
      setError(safeAuthMessage(cause));
    } finally {
      setSubmitting(false);
    }
  }

  return <main className="auth-gate"><section className="auth-panel" aria-labelledby="auth-title"><div className="auth-brand">SGC HQ</div><h1 id="auth-title">{invitation ? 'Secure your account' : 'Sign in to Operations'}</h1><p>{invitation ? 'Choose a password to complete your invitation.' : 'Access is limited to invited Scottish Group Companies operators.'}</p><form onSubmit={submit}>{!invitation && <label>Email<input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required /></label>}<label>{invitation ? 'New password' : 'Password'}<input type="password" autoComplete={invitation ? 'new-password' : 'current-password'} minLength={invitation ? 8 : undefined} value={password} onChange={event => setPassword(event.target.value)} required /></label>{invitation && <label>Confirm password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required /></label>}{error && <div className="auth-error" role="alert">{error}</div>}<button className="auth-primary" type="submit" disabled={submitting || (!invitation && (!email.trim() || !password))}>{submitting ? 'Please wait' : invitation ? 'Set password' : 'Sign in'}</button></form></section></main>;
}

function AuthShell({ title, message, busy = false }) {
  return <main className="auth-gate"><section className="auth-panel" aria-live="polite"><div className="auth-brand">SGC HQ</div><h1>{title}</h1><p>{message}</p>{busy && <div className="auth-progress" />}</section></main>;
}
