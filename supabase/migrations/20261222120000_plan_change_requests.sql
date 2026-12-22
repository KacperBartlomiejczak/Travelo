-- Plan change proposals, saved plan settings and the plan_adjust quota (plan-offline plan, step 6; D5-D7, D12-D15).
-- Mirrors PlanChangeRequestSchema (src/schemas/plan-adjust.ts) and PlanSettingsSchema (src/schemas/trip-plan.ts).

create table public.plan_change_requests (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  -- coalesce: a missing kind would make the check null, which passes.
  target jsonb not null check (coalesce(target ->> 'kind', '') in ('item', 'slot', 'day', 'place')),
  reason text check (reason in ('not_for_me', 'been_there', 'too_expensive', 'too_far', 'too_packed')),
  replacement jsonb not null default '[]',
  -- The places of the target when the change was proposed: how a changed target is noticed.
  replaced_place_ids jsonb not null default '[]',
  status text not null check (status in ('draft', 'pending', 'accepted', 'rejected', 'expired')),
  created_at timestamptz not null default now()
);

-- One waiting request per target, one unsent draft per user. The first also serves "pending requests of a trip".
create unique index plan_change_requests_pending_target_idx on public.plan_change_requests (trip_id, target)
  where status = 'pending';
create unique index plan_change_requests_draft_user_idx on public.plan_change_requests (trip_id, requested_by)
  where status = 'draft';
-- Foreign keys (partial indexes do not serve cascades); the first also serves "my requests in a trip".
create index plan_change_requests_trip_user_idx on public.plan_change_requests (trip_id, requested_by);
create index plan_change_requests_requested_by_idx on public.plan_change_requests (requested_by);

alter table public.plan_change_requests enable row level security;

create policy "Requesters read their own, owners read sent requests" on public.plan_change_requests
  for select to authenticated
  using (
    coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
    and (
      (requested_by = (select auth.uid())
        and ((select private.is_trip_owner(trip_id)) or (select private.is_trip_viewer(trip_id))))
      or (status <> 'draft' and (select private.is_trip_owner(trip_id)))
    )
  );

revoke all on public.plan_change_requests from public, anon, authenticated;
grant select on public.plan_change_requests to authenticated;
grant all on public.plan_change_requests to service_role;

-- The wizard settings a plan was generated with; null for older plans. Read under the existing trip_plans policy.
alter table public.trip_plans add column settings jsonb;

-- Same pattern as 20261209120000_trip_plan_drafts.sql.
alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('places', 'trip_plan', 'ticket', 'ticket_rejected', 'day_replan', 'place_details', 'friend_lookup', 'plan_adjust'));

-- Saves the accepted plan and marks the request in one transaction. Returns 'accepted', or without changing anything
-- 'not_pending' (no such request waiting) or 'plan_changed' (the plan is not at p_expected_version any more).
-- Waiting means pending, or the trip owner's own draft: their change needs no approval (D6).
create function public.accept_plan_change(
  p_trip_id uuid,
  p_request_id uuid,
  p_days jsonb,
  p_expected_version timestamptz,
  p_next_created_at timestamptz
) returns text
language plpgsql security invoker set search_path = ''
as $$
begin
  -- The row lock makes a concurrent accept wait and then find the request no longer pending.
  perform 1 from public.plan_change_requests
    where id = p_request_id and trip_id = p_trip_id
      and (status = 'pending'
        or (status = 'draft' and requested_by = (select owner_id from public.trips where id = p_trip_id)))
    for update;
  if not found then
    return 'not_pending';
  end if;

  -- Same version check as replan-day's savePlanDays.
  update public.trip_plans set days = p_days, created_at = p_next_created_at
    where trip_id = p_trip_id and created_at = p_expected_version;
  if not found then
    return 'plan_changed';
  end if;

  update public.plan_change_requests set status = 'accepted' where id = p_request_id;
  return 'accepted';
end $$;

revoke execute on function public.accept_plan_change(uuid, uuid, jsonb, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.accept_plan_change(uuid, uuid, jsonb, timestamptz, timestamptz) to service_role;

-- Places picked in Discover (step 10b). Both functions lock the trip row, so parallel calls see each other's rows.
-- p_settled: accepted place requests that no longer wait (in the plan, or turned down since); the caller knows the plan.

-- A friend's place becomes a pending request. 'duplicate': the place already waits (pending: the unique index; or
-- accepted and not settled). 'limit_reached': the friend has p_limit places pending in the trip.
create function public.add_place_proposal(
  p_id uuid,
  p_trip_id uuid,
  p_user_id uuid,
  p_place_id text,
  p_settled uuid[],
  p_limit int
) returns text
language plpgsql security invoker set search_path = ''
as $$
begin
  perform 1 from public.trips where id = p_trip_id for no key update;
  if exists (select 1 from public.plan_change_requests
      where trip_id = p_trip_id and target = jsonb_build_object('kind', 'place', 'placeId', p_place_id)
        and (status = 'pending' or (status = 'accepted' and id <> all (p_settled)))) then
    return 'duplicate';
  end if;
  if (select count(*) from public.plan_change_requests
      where trip_id = p_trip_id and requested_by = p_user_id and status = 'pending' and target ->> 'kind' = 'place') >= p_limit then
    return 'limit_reached';
  end if;
  insert into public.plan_change_requests (id, trip_id, requested_by, target, status)
    values (p_id, p_trip_id, p_user_id, jsonb_build_object('kind', 'place', 'placeId', p_place_id), 'pending');
  return 'ok';
end $$;

-- Accepts a pending place without touching the plan. 'limit_reached': p_limit accepted places already wait.
create function public.accept_place_proposal(
  p_trip_id uuid,
  p_request_id uuid,
  p_settled uuid[],
  p_limit int
) returns text
language plpgsql security invoker set search_path = ''
as $$
begin
  perform 1 from public.trips where id = p_trip_id for no key update;
  perform 1 from public.plan_change_requests
    where id = p_request_id and trip_id = p_trip_id and status = 'pending' and target ->> 'kind' = 'place'
    for update;
  if not found then
    return 'not_pending';
  end if;
  if (select count(*) from public.plan_change_requests
      where trip_id = p_trip_id and status = 'accepted' and target ->> 'kind' = 'place' and id <> all (p_settled)) >= p_limit then
    return 'limit_reached';
  end if;
  update public.plan_change_requests set status = 'accepted' where id = p_request_id;
  return 'accepted';
end $$;

revoke execute on function public.add_place_proposal(uuid, uuid, uuid, text, uuid[], int) from public, anon, authenticated;
grant execute on function public.add_place_proposal(uuid, uuid, uuid, text, uuid[], int) to service_role;
revoke execute on function public.accept_place_proposal(uuid, uuid, uuid[], int) from public, anon, authenticated;
grant execute on function public.accept_place_proposal(uuid, uuid, uuid[], int) to service_role;
