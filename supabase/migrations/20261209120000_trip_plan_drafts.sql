-- Day replan drafts + quota kind (day-replan plan, step 2; D6).
-- One unconfirmed replan draft per (trip, user), written and read only by the Edge Function (service role).
create table public.trip_plan_drafts (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  from_slot text not null check (from_slot in ('morning', 'afternoon', 'evening')),
  items jsonb not null,
  created_at timestamptz not null default now(),
  unique (trip_id, user_id)
);

-- The unique index leads with trip_id; user_id needs its own index for the auth.users cascade.
create index trip_plan_drafts_user_id_idx on public.trip_plan_drafts (user_id);

alter table public.trip_plan_drafts enable row level security;

revoke all on public.trip_plan_drafts from public, anon, authenticated;
grant all on public.trip_plan_drafts to service_role;

-- Same pattern as 20261119120000_ticket_quota.sql.
alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('places', 'trip_plan', 'ticket', 'ticket_rejected', 'day_replan'));
