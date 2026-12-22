import type { TFunction } from 'i18next';

import type { PlanMatch } from '@/schemas';

/** The card's "why this place" line (plan-offline D10), in the shape of `AISuggestionCard.matches`. */
export function matchLines(t: TFunction, match?: PlanMatch): string[] | undefined {
  if (!match) return undefined;
  const { group, count, total } = match;
  const interest = t(`plan.match.interest.${group}`);
  return [total === 1 ? t('plan.match.solo', { interest }) : t('plan.match.likes', { count, total, interest })];
}
