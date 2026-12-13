import AsyncStorage from '@react-native-async-storage/async-storage';

import { secureGet, secureRemove, secureSet } from './secure';

// ---------------------------------------------------------------------------
// Supabase connection (the user's own project)
// ---------------------------------------------------------------------------

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

const SB_KEY = 'breadbox.supabase';

export async function loadSupabaseConfig(): Promise<SupabaseConfig | null> {
  const raw = await secureGet(SB_KEY);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as SupabaseConfig;
    return v.url && v.anonKey ? v : null;
  } catch {
    return null;
  }
}

export const saveSupabaseConfig = (c: SupabaseConfig) => secureSet(SB_KEY, JSON.stringify(c));
export const clearSupabaseConfig = () => secureRemove(SB_KEY);

/** Accepts "xxxx.supabase.co", full URLs with paths, trailing slashes… (Postel's law). */
export function normalizeSupabaseUrl(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (/^[a-z0-9]{20}$/i.test(s)) s = `https://${s}.supabase.co`; // bare project ref
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (!u.hostname.includes('.')) return null;
    return `${u.protocol}//${u.host}`;
  } catch {
    return null;
  }
}

/** Project ref = first label of <ref>.supabase.co (null for self-hosted). */
export function projectRef(url: string): string | null {
  const m = /^https?:\/\/([a-z0-9]+)\.supabase\.(co|in)/i.exec(url);
  return m ? m[1] : null;
}

// ---------------------------------------------------------------------------
// AI provider settings
// ---------------------------------------------------------------------------

export type ProviderId = 'deepseek' | 'anthropic' | 'openai' | 'gemini' | 'custom';

export interface AiSettings {
  provider: ProviderId;
  models: Record<ProviderId, string>;
  customBaseUrl: string;
}

export const DEFAULT_MODELS: Record<ProviderId, string> = {
  deepseek: 'deepseek-flash',
  // Checked against each provider's official model list on 2026-12-14.
  anthropic: 'claude-opus-5-5',
  openai: 'gpt-6-luna',
  gemini: 'gemini-3.5-flash-lite',
  custom: '',
};

const AI_KEY = 'breadbox.ai';

export async function loadAiSettings(): Promise<AiSettings> {
  const raw = await AsyncStorage.getItem(AI_KEY);
  const base: AiSettings = { provider: 'deepseek', models: { ...DEFAULT_MODELS }, customBaseUrl: '' };
  if (!raw) return base;
  try {
    const v = JSON.parse(raw) as Partial<AiSettings>;
    return {
      provider: v.provider ?? base.provider,
      models: { ...base.models, ...(v.models ?? {}) },
      customBaseUrl: v.customBaseUrl ?? '',
    };
  } catch {
    return base;
  }
}

export const saveAiSettings = (s: AiSettings) => AsyncStorage.setItem(AI_KEY, JSON.stringify(s));

const keyName = (p: ProviderId) => `breadbox.aikey.${p}`;
export const loadApiKey = (p: ProviderId) => secureGet(keyName(p));
export const saveApiKey = (p: ProviderId, key: string) =>
  key.trim() ? secureSet(keyName(p), key.trim()) : secureRemove(keyName(p));
