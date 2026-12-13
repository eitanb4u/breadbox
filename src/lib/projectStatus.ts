import type { ProjectStatus } from './db';
import { colors } from '@/theme/tokens';

export const STATUSES: ProjectStatus[] = ['idea', 'building', 'finished'];

/** LED color per project stage: idea = amber (nothing reserved), building = blue, finished = green. */
export function statusLed(status: ProjectStatus): string {
  if (status === 'idea') return colors.ledAmber;
  if (status === 'building') return colors.railBlue;
  return colors.ledGreen;
}

export const reserves = (status: ProjectStatus) => status !== 'idea';
