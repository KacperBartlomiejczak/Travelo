-- Daily limit on friend-code lookups (friend-code-throttle plan, step 1, GitHub #94).
-- Each account may call find_profile_by_friend_code 30 times per UTC day (hits and misses); call 31 raises PT429,
-- which PostgREST returns as HTTP 429. Shape, auth rules and grants are unchanged from 20261020130000.
alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('places', 'trip_plan', 'ticket', 'ticket_rejected', 'day_replan', 'place_details', 'friend_lookup'));

-- plpgsql (volatile) because it writes the counter. security definer runs consume_ai_quota as the owner, which has
-- execute on it; authenticated itself still cannot call consume_ai_quota.
create or replace function public.find_profile_by_friend_code(code text)
returns table (username text, interests text[])
language plpgsql volatile security definer set search_path = ''
as $$
begin
  -- No real account: nothing, and no counter (same outcome as before).
  if (select auth.uid()) is null
     or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
    return;
  end if;

  if public.consume_ai_quota((select auth.uid()), 30, 'friend_lookup') is null then
    raise exception 'limit_reached' using errcode = 'PT429';
  end if;

  return query
  select p.username, p.interests
  from public.profiles p
  where p.friend_code = find_profile_by_friend_code.code;
end;
$$;

revoke execute on function public.find_profile_by_friend_code(text) from public, anon;
grant execute on function public.find_profile_by_friend_code(text) to authenticated, service_role;
