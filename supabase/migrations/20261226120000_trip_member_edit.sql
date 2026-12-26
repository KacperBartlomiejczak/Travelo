-- Editing the people of an existing trip (prompts/friends-edit/plan.md, step 3). No new tables or columns.
-- add_trip_member: owner only, idempotent by member id, at most 19 members (MAX_COMPANIONS), interests required without
-- a friend code, links by code through private.link_trip_member (same quota and errors as create_trip).
-- remove_trip_member: owner only; live expenses block it (FI005, DETAIL = their count); soft-deleted ones go with the
-- member, which the on delete restrict foreign key would otherwise refuse. Name and interests use the existing grants.

create function public.add_trip_member(member jsonb) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  m public.trip_members;
  code text := nullif(btrim(add_trip_member.member ->> 'friend_code'), ''); -- blank = no code
  inserted_id uuid;
begin
  m := jsonb_populate_record(null::public.trip_members, add_trip_member.member);

  -- Needs the owner's UPDATE right (update policy is owner-only): serialises parallel adds and refuses everyone else.
  perform 1 from public.trips t where t.id = m.trip_id for update;
  if not found then
    raise exception 'not allowed to add a member to this trip' using errcode = '42501';
  end if;

  if exists (select 1 from public.trip_members tm where tm.id = m.id and tm.trip_id = m.trip_id) then
    return; -- retry of a saved add
  end if;

  if code is null and coalesce(cardinality(m.interests), 0) = 0 then
    raise exception 'a member without a friend code needs at least one interest' using errcode = '22023';
  end if;

  if (select count(*) from public.trip_members tm where tm.trip_id = m.trip_id) >= 19 then
    raise exception 'a trip has at most 19 members' using errcode = 'FI004';
  end if;

  -- Before any quota use (Q8).
  if code is not null and code = (select p.friend_code from public.profiles p where p.id = (select auth.uid())) then
    raise exception 'cannot link yourself as a trip member' using errcode = 'FI001';
  end if;

  insert into public.trip_members (id, trip_id, user_id, display_name, role, interests,
                                   budget_level, pace, dietary_notes, daily_budget_minor)
  values (m.id, m.trip_id, null, m.display_name, 'viewer', coalesce(m.interests, '{}'),
          m.budget_level, m.pace, m.dietary_notes, m.daily_budget_minor)
  on conflict (id) do nothing
  returning id into inserted_id;
  if inserted_id is null then
    -- The id belongs to a member of another trip.
    raise exception 'not allowed to use this member id' using errcode = '42501';
  end if;

  if code is not null then
    perform private.link_trip_member(m.id, code);
  end if;
end;
$$;

create function public.remove_trip_member(trip_id uuid, member_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  live bigint;
begin
  if not coalesce((select private.is_trip_owner(remove_trip_member.trip_id)), false) then
    raise exception 'not allowed to remove a member of this trip' using errcode = '42501';
  end if;

  -- Locked first: a parallel expense insert waits on its foreign key and cannot slip in after the count.
  perform 1 from public.trip_members tm
  where tm.trip_id = remove_trip_member.trip_id and tm.id = remove_trip_member.member_id
  for update;
  if not found then
    return; -- not in this trip or already removed
  end if;

  select count(*) into live from public.expenses e
  where e.trip_id = remove_trip_member.trip_id and e.member_id = remove_trip_member.member_id and e.deleted_at is null;
  if live > 0 then
    raise exception 'the member has live expenses' using errcode = 'FI005', detail = live::text;
  end if;

  -- Only soft-deleted rows: an expense revived meanwhile stays, so the member delete fails on its foreign key and all rolls back.
  delete from public.expenses e
  where e.trip_id = remove_trip_member.trip_id and e.member_id = remove_trip_member.member_id and e.deleted_at is not null;
  delete from public.trip_members tm
  where tm.trip_id = remove_trip_member.trip_id and tm.id = remove_trip_member.member_id;
end;
$$;

revoke execute on function public.add_trip_member(jsonb), public.remove_trip_member(uuid, uuid) from public, anon;
grant execute on function public.add_trip_member(jsonb), public.remove_trip_member(uuid, uuid) to authenticated, service_role;
