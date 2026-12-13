import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { clearSupabaseConfig, loadSupabaseConfig, saveSupabaseConfig, type SupabaseConfig } from '@/lib/config';
import { getSchemaVersion, SCHEMA_VERSION } from '@/lib/db';
import { getSupabase, initSupabase, resetSupabase } from '@/lib/supabase';

export type AppStatus = 'loading' | 'needs-setup' | 'needs-login' | 'ready';

interface AppState {
  status: AppStatus;
  config: SupabaseConfig | null;
  session: Session | null;
  dbOutdated: boolean;
  connect: (cfg: SupabaseConfig) => Promise<void>;
  signUp: (email: string, password: string) => Promise<'signed-in' | 'confirm-email'>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  disconnect: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AppStatus>('loading');
  const [config, setConfig] = useState<SupabaseConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [dbOutdated, setDbOutdated] = useState(false);

  const afterLogin = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) {
      setStatus('needs-login');
      return;
    }
    setStatus('ready');
    try {
      setDbOutdated((await getSchemaVersion()) < SCHEMA_VERSION);
    } catch {
      // offline: check again next launch
    }
  }, []);

  // Boot: restore saved connection + session.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cfg = await loadSupabaseConfig();
      if (cancelled) return;
      if (!cfg) {
        setStatus('needs-setup');
        return;
      }
      setConfig(cfg);
      const client = initSupabase(cfg);
      const { data } = await client.auth.getSession();
      if (!cancelled) await afterLogin(data.session);
    })();
    return () => {
      cancelled = true;
    };
  }, [afterLogin]);

  // React to sign-out / token expiry.
  useEffect(() => {
    if (!config) return;
    const { data } = getSupabase().auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') {
        setSession(null);
        setStatus('needs-login');
        queryClient.clear();
      } else if (s) {
        setSession(s);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [config, queryClient]);

  const connect = useCallback(async (cfg: SupabaseConfig) => {
    await saveSupabaseConfig(cfg);
    initSupabase(cfg);
    setConfig(cfg);
  }, []);

  const signUp = useCallback(
    async (email: string, password: string) => {
      const { data, error } = await getSupabase().auth.signUp({ email: email.trim(), password });
      if (error) throw error;
      if (!data.session) return 'confirm-email' as const;
      await afterLogin(data.session);
      return 'signed-in' as const;
    },
    [afterLogin],
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { data, error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      await afterLogin(data.session);
    },
    [afterLogin],
  );

  const signOut = useCallback(async () => {
    await getSupabase().auth.signOut();
    queryClient.clear();
    setSession(null);
    setStatus('needs-login');
  }, [queryClient]);

  const disconnect = useCallback(async () => {
    try {
      await getSupabase().auth.signOut({ scope: 'local' });
    } catch {
      // ignore: we are forgetting this project anyway
    }
    await clearSupabaseConfig();
    resetSupabase();
    queryClient.clear();
    setConfig(null);
    setSession(null);
    setStatus('needs-setup');
  }, [queryClient]);

  const value = useMemo(
    () => ({ status, config, session, dbOutdated, connect, signUp, signIn, signOut, disconnect }),
    [status, config, session, dbOutdated, connect, signUp, signIn, signOut, disconnect],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}
