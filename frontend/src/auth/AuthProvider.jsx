import { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { supabase, supabaseConfigured } from './supabaseClient.js';
import { isInvitationUrl, sanitizedAuthUrl } from './authUrl.js';
import { markPasswordSetup, passwordSetupPending } from './invitationState.js';

const AuthContext = createContext(null);
const invitationAtLoad = isInvitationUrl(window.location.href);
if (invitationAtLoad) markPasswordSetup(window.localStorage, true);

function clearAuthParameters() {
  const sanitized = sanitizedAuthUrl(window.location.href);
  const visible = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (sanitized !== visible) window.history.replaceState({}, document.title, sanitized);
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(supabaseConfigured);
  const [needsPassword, setNeedsPassword] = useState(() => invitationAtLoad || passwordSetupPending(window.localStorage));

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session || null);
      setLoading(false);
      if (data.session) clearAuthParameters();
      else if (!invitationAtLoad) {
        markPasswordSetup(window.localStorage, false);
        setNeedsPassword(false);
      }
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession || null);
      setLoading(false);
      if (event === 'PASSWORD_RECOVERY') {
        markPasswordSetup(window.localStorage, true);
        setNeedsPassword(true);
      }
      if (nextSession) clearAuthParameters();
    });
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(() => Object.freeze({
    configured: supabaseConfigured,
    session,
    loading,
    needsPassword,
    async signIn(email, password) {
      if (!supabase) throw new Error('authentication_unavailable');
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      markPasswordSetup(window.localStorage, false);
      setNeedsPassword(false);
    },
    async updatePassword(password) {
      if (!supabase) throw new Error('authentication_unavailable');
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      markPasswordSetup(window.localStorage, false);
      setNeedsPassword(false);
    },
    async signOut() {
      markPasswordSetup(window.localStorage, false);
      setNeedsPassword(false);
      if (supabase) await supabase.auth.signOut();
    },
    async accessToken() {
      if (!supabase) return null;
      const { data, error } = await supabase.auth.getSession();
      if (error) return null;
      return data.session?.access_token || null;
    },
  }), [session, loading, needsPassword]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
