import type { TFunction } from 'i18next';

import { AiError } from './ai/providers';
import { DbError } from './db';

/** Turns any error into one friendly, translated sentence. */
export function errorMessage(err: unknown, t: TFunction): string {
  if (err instanceof DbError) {
    const known = t(`errors.${err.code}`, { defaultValue: '' });
    if (known) return known;
    return err.message || t('common.somethingWrong');
  }
  if (err instanceof AiError) {
    if (err.code === 'other') return err.message || t('scan.failed');
    return t(`errors.${err.code}`);
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (/network request failed|fetch failed|timed? ?out/i.test(msg)) return t('errors.network');
  return msg || t('common.somethingWrong');
}
