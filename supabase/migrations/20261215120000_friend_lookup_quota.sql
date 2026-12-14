-- Daily limit on the friend-code lookup (security-hardening plan, step 1, #94).
-- 30 lookups per user per UTC day; every call counts, hit or miss, so codes cannot be enumerated. Over the limit: FI003.
alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('places', 'trip_plan', 'ticket', 'ticket_rejected', 'day_replan', 'place_details', 'friend_lookup'));

-- Same signature and return type as 20261020130000_friend_invite_code_only.sql; volatile because it writes ai_usage.
-- A session without a real account still gets nothing and uses no quota.
create or replace function public.find_profile_by_friend_code(code text)
returns table (username text, interests text[])
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null
     or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
    return;
  end if;

  if public.consume_ai_quota((select auth.uid()), 30, 'friend_lookup') is null then
    raise exception 'daily friend code lookup limit reached' using errcode = 'FI003';
  end if;

  return query
  select p.username, p.interests
  from public.profiles p
  where p.friend_code = find_profile_by_friend_code.code;
end;
$$;

revoke execute on function public.find_profile_by_friend_code(text) from public, anon;
grant execute on function public.find_profile_by_friend_code(text) to authenticated, service_role;
