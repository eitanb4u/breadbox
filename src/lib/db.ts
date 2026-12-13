import type { Spec } from './ai/schema';
import { getSupabase } from './supabase';

// ---------------------------------------------------------------------------
// Types (mirror supabase/setup.sql)
// ---------------------------------------------------------------------------

export const SCHEMA_VERSION = 1;
export const PHOTO_BUCKET = 'part-photos';

export type ProjectStatus = 'idea' | 'building' | 'finished';

export interface Category {
  id: string;
  key: string | null;
  name: string;
  color: string;
  sort_order: number;
}

export interface UsedIn {
  project_id: string;
  project: string;
  status: ProjectStatus;
  soldered: boolean;
  quantity: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string | null;
  category_key: string | null;
  category_id: string | null;
  manufacturer: string | null;
  model: string | null;
  quantity: number;
  reserved: number;
  available: number;
  used_in: UsedIn[];
  specs: Spec[];
  description: string | null;
  notes: string | null;
  datasheet_url: string | null;
  photo_path: string | null;
  created_at: string;
  updated_at: string;
}

export interface PartInput {
  name: string;
  category_id: string | null;
  manufacturer: string | null;
  model: string | null;
  quantity: number;
  specs: Spec[];
  description: string | null;
  datasheet_url: string | null;
  notes: string | null;
  photo_path?: string | null;
  ai_provider?: string | null;
  ai_model?: string | null;
}

export interface ProjectPart {
  part_id: string;
  name: string;
  category_key: string | null;
  quantity: number;
  owned: number;
  available: number;
  photo_path: string | null;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  notes: string | null;
  status: ProjectStatus;
  soldered: boolean;
  parts: ProjectPart[];
  part_count: number;
  missing_count: number;
  created_at: string;
  updated_at: string;
}

export interface ChangeLogEntry {
  id: number;
  tx_id: number;
  table_name: 'parts' | 'projects' | 'project_parts' | 'categories';
  row_id: string;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  source: 'app' | 'ai' | 'undo';
  undo_of: number | null;
  changed_at: string;
}

export interface SimilarPart {
  id: string;
  name: string;
  model: string | null;
  manufacturer: string | null;
  quantity: number;
  score: number;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class DbError extends Error {
  constructor(
    public code: string, // BREADBOX_* or 'network' | 'auth' | 'other'
    message: string,
  ) {
    super(message);
  }
}

function fail(error: { message?: string; code?: string } | null): never {
  const msg = error?.message ?? 'Unknown error';
  const m = /(BREADBOX_[A-Z_]+)/.exec(msg);
  if (m) throw new DbError(m[1], msg);
  if (/JWT|not authenticated|permission denied/i.test(msg) || error?.code === 'PGRST301') {
    throw new DbError('auth', msg);
  }
  if (/network|fetch|timed? ?out/i.test(msg)) throw new DbError('network', msg);
  throw new DbError('other', msg);
}

const sb = () => getSupabase();

// ---------------------------------------------------------------------------
// Parts & categories
// ---------------------------------------------------------------------------

export async function listInventory(): Promise<InventoryItem[]> {
  const { data, error } = await sb().from('inventory').select('*').order('name');
  if (error) fail(error);
  return (data ?? []) as InventoryItem[];
}

export async function getPart(id: string): Promise<InventoryItem | null> {
  const { data, error } = await sb().from('inventory').select('*').eq('id', id).maybeSingle();
  if (error) fail(error);
  return data as InventoryItem | null;
}

export async function listCategories(): Promise<Category[]> {
  const { data, error } = await sb().from('categories').select('id,key,name,color,sort_order').order('sort_order');
  if (error) fail(error);
  return (data ?? []) as Category[];
}

export async function createCategory(name: string, color: string): Promise<Category> {
  const { data, error } = await sb()
    .from('categories')
    .insert({ name: name.trim(), color, sort_order: 500 })
    .select('id,key,name,color,sort_order')
    .single();
  if (error) fail(error);
  return data as Category;
}

/** `input.id` may be pre-generated so the photo can be uploaded first (one change in History). */
export async function createPart(input: PartInput & { id?: string }): Promise<string> {
  const { data, error } = await sb().from('parts').insert(input).select('id').single();
  if (error) fail(error);
  return (data as { id: string }).id;
}

export async function updatePart(id: string, patch: Partial<PartInput>): Promise<void> {
  const { error } = await sb().from('parts').update(patch).eq('id', id);
  if (error) fail(error);
}

export async function setQuantity(id: string, quantity: number): Promise<void> {
  await updatePart(id, { quantity: Math.max(0, Math.round(quantity)) });
}

export async function deletePart(id: string): Promise<void> {
  const { error } = await sb().from('parts').delete().eq('id', id);
  if (error) fail(error);
}

export async function findSimilarParts(name: string, model: string | null): Promise<SimilarPart[]> {
  const { data, error } = await sb().rpc('find_similar_parts', { p_name: name, p_model: model, p_limit: 3 });
  if (error) fail(error);
  return (data ?? []) as SimilarPart[];
}

// ---------------------------------------------------------------------------
// Photos (private bucket; photos are kept on delete so Undo can restore them)
// ---------------------------------------------------------------------------

function base64ToBytes(b64: string): Uint8Array {
  const bin = globalThis.atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function uploadPhoto(partId: string, jpegBase64: string): Promise<string> {
  const path = `${partId}/${Date.now()}.jpg`;
  const { error } = await sb()
    .storage.from(PHOTO_BUCKET)
    .upload(path, base64ToBytes(jpegBase64), { contentType: 'image/jpeg', upsert: true });
  if (error) fail(error);
  return path;
}

export async function signPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {};
  const { data, error } = await sb().storage.from(PHOTO_BUCKET).createSignedUrls(unique, 60 * 60 * 24);
  if (error) fail(error);
  const out: Record<string, string> = {};
  for (const row of data ?? []) if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  return out;
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export async function listProjects(): Promise<Project[]> {
  const { data, error } = await sb().from('project_overview').select('*').order('updated_at', { ascending: false });
  if (error) fail(error);
  return (data ?? []) as Project[];
}

export async function getProject(id: string): Promise<Project | null> {
  const { data, error } = await sb().from('project_overview').select('*').eq('id', id).maybeSingle();
  if (error) fail(error);
  return data as Project | null;
}

export async function createProject(name: string, description: string | null): Promise<string> {
  const { data, error } = await sb()
    .from('projects')
    .insert({ name: name.trim(), description: description?.trim() || null })
    .select('id')
    .single();
  if (error) fail(error);
  return (data as { id: string }).id;
}

export async function updateProject(
  id: string,
  patch: Partial<Pick<Project, 'name' | 'description' | 'notes' | 'status' | 'soldered'>>,
): Promise<void> {
  const { error } = await sb().from('projects').update(patch).eq('id', id);
  if (error) fail(error);
}

export async function setProjectPart(projectId: string, partId: string, quantity: number): Promise<void> {
  const { error } = await sb().rpc('set_project_part', {
    p_project_id: projectId,
    p_part_id: partId,
    p_quantity: quantity,
  });
  if (error) fail(error);
}

export interface DeleteProjectResult {
  project: string;
  effect: 'released' | 'subtracted';
  parts: { part_id: string; name: string; quantity: number }[];
}

export async function deleteProject(id: string): Promise<DeleteProjectResult> {
  const { data, error } = await sb().rpc('delete_project', { p_project_id: id });
  if (error) fail(error);
  return data as DeleteProjectResult;
}

// ---------------------------------------------------------------------------
// History, undo, backup, meta
// ---------------------------------------------------------------------------

export async function listHistory(limit = 300): Promise<ChangeLogEntry[]> {
  const { data, error } = await sb()
    .from('change_log')
    .select('*')
    .order('id', { ascending: false })
    .limit(limit);
  if (error) fail(error);
  return (data ?? []) as ChangeLogEntry[];
}

export async function undoLastChange(): Promise<{ undone: boolean; changes: number }> {
  const { data, error } = await sb().rpc('undo_last_change');
  if (error) fail(error);
  return data as { undone: boolean; changes: number };
}

export async function exportBackup(): Promise<unknown> {
  const { data, error } = await sb().rpc('export_backup');
  if (error) fail(error);
  return data;
}

export async function importBackup(backup: unknown): Promise<{ parts: number; projects: number }> {
  const { data, error } = await sb().rpc('import_backup', { p_backup: backup });
  if (error) fail(error);
  return data as { parts: number; projects: number };
}

export async function getSchemaVersion(): Promise<number> {
  const { data, error } = await sb().from('breadbox_meta').select('value').eq('key', 'schema_version').maybeSingle();
  if (error) fail(error);
  return Number((data as { value?: string } | null)?.value ?? 0);
}
