import type { TFunction } from 'i18next';

import type { InventoryItem } from './db';
import { colors, categoryColors } from '@/theme/tokens';

export function categoryLabel(t: TFunction, key: string | null | undefined, name?: string | null): string {
  if (key) return t(`categories.${key}`, { defaultValue: name ?? key });
  return name ?? t('categories.other');
}

export function categoryColor(key: string | null | undefined, color?: string | null): string {
  return (key && categoryColors[key]) || color || categoryColors.other;
}

/** LED color + sentence for a part's availability. Never color alone. */
export function availability(t: TFunction, p: Pick<InventoryItem, 'quantity' | 'reserved' | 'available'>) {
  if (p.quantity <= 0) return { led: colors.ledRed, text: t('parts.outOfStock') };
  if (p.reserved <= 0) return { led: colors.ledGreen, text: t('parts.allFree', { n: p.quantity }) };
  if (p.available <= 0) return { led: colors.ledAmber, text: t('parts.noneFree') };
  return { led: colors.ledAmber, text: t('parts.someFree', { free: p.available, reserved: p.reserved }) };
}
