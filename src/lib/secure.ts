import * as SecureStore from 'expo-secure-store';

/**
 * Encrypted key/value storage (Android Keystore). Long values are split into
 * chunks: some devices refuse single values above ~2 KB, and a Supabase
 * session can be larger than that.
 */
const CHUNK = 1800;

const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

export async function secureGet(key: string): Promise<string | null> {
  const k = safeKey(key);
  const countRaw = await SecureStore.getItemAsync(`${k}.n`);
  if (countRaw === null) return SecureStore.getItemAsync(k);
  const count = Number(countRaw);
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const part = await SecureStore.getItemAsync(`${k}.${i}`);
    if (part === null) return null; // incomplete write: treat as missing
    parts.push(part);
  }
  return parts.join('');
}

export async function secureSet(key: string, value: string): Promise<void> {
  const k = safeKey(key);
  await secureRemove(key);
  if (value.length <= CHUNK) {
    await SecureStore.setItemAsync(k, value);
    return;
  }
  const count = Math.ceil(value.length / CHUNK);
  for (let i = 0; i < count; i++) {
    await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
  }
  await SecureStore.setItemAsync(`${k}.n`, String(count));
}

export async function secureRemove(key: string): Promise<void> {
  const k = safeKey(key);
  const countRaw = await SecureStore.getItemAsync(`${k}.n`);
  if (countRaw !== null) {
    const count = Number(countRaw);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
    await SecureStore.deleteItemAsync(`${k}.n`);
  }
  await SecureStore.deleteItemAsync(k);
}

/** Adapter in the shape supabase-js expects for session storage. */
export const supabaseAuthStorage = {
  getItem: secureGet,
  setItem: secureSet,
  removeItem: secureRemove,
};
