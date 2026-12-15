-- create_trip refuses the caller's own friend code (FI001) and the same code on two new members (23505) before
-- linking anything (security-hardening plan, step 9; Q8). Any error rolls the friend_lookup units back, so an error
-- raised mid-linking must not depend on whether a candidate code exists. Everything else is as in
-- 20261215130000_create_trip_code_quota.sql; link_trip_member keeps its own FI001 as defence in depth.
-- Signature, return type, security invoker and grants are kept by create or replace.

create or replace function public.create_trip(trip jsonb, members jsonb, segments jsonb) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  link record;
  new_member_ids uuid[];
begin
  insert into public.trips (id, owner_id, name, cover_image_uri, destination, start_date, end_date,
                            base_currency, daily_budget_minor, budget_updated_at, created_at)
  select t.id, (select auth.uid()), t.name, t.cover_image_uri, t.destination, t.start_date, t.end_date,
         t.base_currency, t.daily_budget_minor, t.budget_updated_at, t.created_at
  from jsonb_populate_record(null::public.trips, trip) as t
  on conflict (id) do nothing;

  with inserted as (
    insert into public.trip_members (id, trip_id, user_id, display_name, role, interests,
                                     budget_level, pace, dietary_notes, daily_budget_minor)
    select m.id, m.trip_id, null, m.display_name, m.role, coalesce(m.interests, '{}'),
           m.budget_level, m.pace, m.dietary_notes, m.daily_budget_minor
    from jsonb_populate_recordset(null::public.trip_members, members) as m
    on conflict (id) do nothing
    returning id
  )
  select coalesce(array_agg(id), '{}') into new_member_ids from inserted;

  insert into public.flight_segments (id, trip_id, direction, position, flight_number, from_iata, to_iata,
                                      depart_at, depart_tz, arrive_at, arrive_tz)
  select s.id, s.trip_id, s.direction, s.position, s.flight_number, s.from_iata, s.to_iata,
         s.depart_at, s.depart_tz, s.arrive_at, s.arrive_tz
  from jsonb_populate_recordset(null::public.flight_segments, segments) as s
  on conflict (id) do nothing;

  -- Q8: checks that need no lookup of other accounts run before any linking (which uses quota). Otherwise
  -- [candidate, candidate, own code] fails with 23505 or FI001 depending on whether the candidate exists, and
  -- the rollback returns the quota: a free existence oracle.
  if exists (
    select 1 from jsonb_to_recordset(members) as x(id uuid, friend_code text)
    where x.id = any(new_member_ids)
      and x.friend_code = (select p.friend_code from public.profiles p where p.id = (select auth.uid()))
  ) then
    raise exception 'cannot link yourself as a trip member' using errcode = 'FI001';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(members) as x(id uuid, friend_code text)
    where x.id = any(new_member_ids) and x.friend_code is not null
    group by x.friend_code having count(*) > 1
  ) then
    -- Same message and constraint as the unique index, so the app still maps it to FriendAlreadyAddedError.
    raise exception 'duplicate key value violates unique constraint "trip_members_trip_user_key"'
      using errcode = '23505', constraint = 'trip_members_trip_user_key';
  end if;

  for link in
    select x.id, x.friend_code, x.id = any(new_member_ids) as is_new
    from jsonb_to_recordset(members) as x(id uuid, friend_code text)
    where x.friend_code is not null
  loop
    if link.is_new then
      perform private.link_trip_member(link.id, link.friend_code);
    elsif not exists (
      select 1 from public.trip_members m where m.id = link.id and (select private.is_trip_owner(m.trip_id))
    ) then
      -- Someone else's member id (it is hidden by RLS or not owned): refused as before, never linked.
      raise exception 'not allowed to link this member' using errcode = '42501';
    end if;
  end loop;
end;
$$;
