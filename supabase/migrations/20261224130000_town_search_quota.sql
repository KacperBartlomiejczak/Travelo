-- Quota kind for town autocomplete searches (plan-towns plan, step 1).
alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('places', 'trip_plan', 'ticket', 'ticket_rejected', 'day_replan', 'place_details', 'friend_lookup', 'plan_adjust', 'weather', 'town_search'));
