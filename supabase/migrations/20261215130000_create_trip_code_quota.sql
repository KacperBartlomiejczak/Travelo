-- Friend codes linked by create_trip use the friend_lookup quota (security-hardening plan, step 6; Q3/Q4).
-- Without it create_trip was an unlimited friend-code oracle next to the limited find_profile_by_friend_code.
--   - every code of a member that create_trip newly inserts uses 1 unit of friend_lookup (30/user/UTC day), hit or miss;
--   - over the limit: FI003, and the whole call (the trip too) rolls back;
--   - an unknown code no longer raises FI002 (the rollback would give the unit back): the friend is saved unlinked;
--   - FI001 (own code) and 42501 (not the owner) are unchanged;
--   - a member that already exists (retry / sync of a saved trip) uses no quota and is never (re)linked.
-- Signatures, return types and grants are kept by create or replace.

create or replace function private.link_trip_member(member_id uuid, code text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  member_trip_id uuid;
  target_id uuid;
begin
  select m.trip_id into member_trip_id from public.trip_members m where m.id = link_trip_member.member_id;
  if member_trip_id is null or not (select private.is_trip_owner(member_trip_id)) then
    raise exception 'not allowed to link this member' using errcode = '42501';
  end if;

  if public.consume_ai_quota((select auth.uid()), 30, 'friend_lookup') is null then
    raise exception 'daily friend code lookup limit reached' using errcode = 'FI003';
  end if;

  select p.id into target_id from public.profiles p where p.friend_code = link_trip_member.code;
  if target_id is null then
    return;
  end if;
  if target_id = (select auth.uid()) then
    raise exception 'cannot link yourself as a trip member' using errcode = 'FI001';
  end if;

  update public.trip_members set user_id = target_id
  where id = link_trip_member.member_id and user_id is null;
end;
$$;

-- Same as 20261104120000_daily_budget.sql, except that only members inserted by this call are linked.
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
