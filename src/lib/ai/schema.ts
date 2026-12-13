import { z } from 'zod';

export const CATEGORY_KEYS = [
  'microcontrollers',
  'sensors',
  'displays',
  'motors',
  'power',
  'passives',
  'modules',
  'connectors',
  'tools',
  'other',
] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export interface Spec {
  label: string;
  value: string;
}

/** What the AI tells us about a photographed part. */
export interface PartGuess {
  name: string;
  category: CategoryKey;
  manufacturer: string | null;
  model: string | null;
  description: string | null;
  specs: Spec[];
  confidence: number; // 0..1
}

/** Strict schema sent to providers that support structured output (Claude). */
export const PartGuessSchema = z.object({
  name: z.string(),
  category: z.enum(CATEGORY_KEYS),
  manufacturer: z.string().nullable(),
  model: z.string().nullable(),
  description: z.string().nullable(),
  specs: z.array(z.object({ label: z.string(), value: z.string() })),
  confidence: z.number(),
});

const str = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s || /^(null|none|unknown|n\/a|-)$/i.test(s)) return null;
  return s;
};

/**
 * Turns whatever the AI returned into a clean PartGuess (Postel's law):
 * tolerates code fences, prose around the JSON, wrong types, a specs object
 * instead of a list, percentages instead of 0..1, unknown categories…
 */
export function normalizeGuess(raw: unknown): PartGuess {
  let obj: unknown = raw;
  if (typeof raw === 'string') obj = extractJson(raw);
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('not an object');
  const o = obj as Record<string, unknown>;

  const name = str(o.name) ?? '';

  const catRaw = (str(o.category) ?? '').toLowerCase();
  const category =
    (CATEGORY_KEYS as readonly string[]).includes(catRaw)
      ? (catRaw as CategoryKey)
      : (CATEGORY_KEYS.find((k) => catRaw.includes(k.slice(0, 5))) ?? 'other');

  let specs: Spec[] = [];
  if (Array.isArray(o.specs)) {
    specs = o.specs
      .map((s) => {
        if (s && typeof s === 'object') {
          const r = s as Record<string, unknown>;
          return { label: str(r.label ?? r.name ?? r.key) ?? '', value: str(r.value) ?? '' };
        }
        return { label: '', value: str(s) ?? '' };
      })
      .filter((s) => s.label || s.value);
  } else if (o.specs && typeof o.specs === 'object') {
    specs = Object.entries(o.specs as Record<string, unknown>)
      .map(([label, value]) => ({ label, value: str(value) ?? '' }))
      .filter((s) => s.value);
  }
  specs = specs.slice(0, 12);

  let confidence = Number(o.confidence);
  if (!Number.isFinite(confidence)) confidence = 0.5;
  if (confidence > 1) confidence = confidence / 100;
  confidence = Math.min(1, Math.max(0, confidence));

  return {
    name,
    category,
    manufacturer: str(o.manufacturer),
    model: str(o.model),
    description: str(o.description),
    specs,
    confidence,
  };
}

/** Finds the JSON object inside a model's text answer. */
export function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('no JSON object found');
  return JSON.parse(candidate.slice(start, end + 1));
}
