-- link_trip_member skips anonymous sessions (security-hardening plan, step 8; Q7), like find_profile_by_friend_code:
-- the member stays saved with user_id null, no error, no friend_lookup unit used. The ownership check (42501) still
-- comes first. Everything else is as in 20261215130000_create_trip_code_quota.sql; create or replace keeps the grants.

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

  -- An anonymous session is never linked and uses no quota: throwaway accounts must not multiply the daily pool.
  if coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
    return;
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
