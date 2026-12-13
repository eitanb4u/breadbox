import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import type { SupabaseConfig } from './config';
import { supabaseAuthStorage } from './secure';

let client: SupabaseClient | null = null;
let appStateHooked = false;

function makeClient(cfg: SupabaseConfig, persist: boolean): SupabaseClient {
  return createClient(cfg.url, cfg.anonKey, {
    auth: {
      storage: persist ? supabaseAuthStorage : undefined,
      autoRefreshToken: persist,
      persistSession: persist,
      detectSessionInUrl: false,
    },
  });
}

export function initSupabase(cfg: SupabaseConfig): SupabaseClient {
  client = makeClient(cfg, true);
  if (!appStateHooked) {
    appStateHooked = true;
    // Refresh the session only while the app is in the foreground.
    AppState.addEventListener('change', (state) => {
      if (!client) return;
      if (state === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
  }
  return client;
}

export function getSupabase(): SupabaseClient {
  if (!client) throw new Error('Supabase is not configured');
  return client;
}

export function resetSupabase() {
  client = null;
}

export type ConnectionCheck = 'ok' | 'tables-missing' | 'unreachable';

/**
 * Checks a project before saving it. The Breadbox tables refuse the anonymous
 * key on purpose, so "permission denied" means: reachable and set up.
 */
export async function checkConnection(cfg: SupabaseConfig): Promise<ConnectionCheck> {
  const probe = makeClient(cfg, false);
  try {
    const { error } = await probe.from('breadbox_meta').select('key').limit(1);
    if (!error) return 'ok';
    const code = String(error.code ?? '');
    const msg = String(error.message ?? '');
    if (code === '42501' || /permission denied/i.test(msg)) return 'ok';
    if (code === 'PGRST205' || code === '42P01' || /could not find the table|does not exist/i.test(msg)) {
      return 'tables-missing';
    }
    return 'unreachable';
  } catch {
    return 'unreachable';
  }
}
