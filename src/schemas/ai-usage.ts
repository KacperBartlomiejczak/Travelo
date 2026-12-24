import { z } from 'zod';

// Kinds of the per-user daily AI quota (ai_usage.kind, consume_ai_quota p_kind).
export const AiQuotaKindSchema = z.enum(['places', 'trip_plan', 'ticket', 'ticket_rejected', 'day_replan', 'place_details', 'friend_lookup', 'plan_adjust', 'weather', 'town_search']);
export type AiQuotaKind = z.infer<typeof AiQuotaKindSchema>;
