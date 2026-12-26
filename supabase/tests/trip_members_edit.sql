-- Editing the people of an existing trip (prompts/friends-edit/plan.md, step 3): add_trip_member (owner only, idempotent,
-- linking by friend code with the shared quota, 19 members at most, interests required without a code),
-- remove_trip_member (owner only, blocked by live expenses, clears soft-deleted ones, safe retry) and the direct update
-- of name / interests.
-- Plain SQL (not pgTAP): run with `pnpm test:db`. Everything is rolled back at the end; counts are scoped to this test's own rows.
-- Needs Supabase's own `auth` schema (a local Supabase, not plain Postgres).
--
-- Fixtures: organizer A, linked friend B (a viewer of A's trip), stranger C (owns their own trip).
begin;

-- ---------------------------------------------------------------------------
-- Helpers (rolled back with the test)
-- ---------------------------------------------------------------------------
create schema test_helpers;
grant usage on schema test_helpers to anon, authenticated;

-- Acts as a signed-in user for the rest of the transaction, like a request with that user's JWT.
create function test_helpers.login(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- Acts as a request without a session (publishable key only).
create function test_helpers.logout() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
end $$;

create function test_helpers.ok(condition boolean, description text) returns void language plpgsql as $$
begin
  if condition is not true then
    raise exception 'FAILED: %', description;
  end if;
end $$;

create function test_helpers.throws(query text, expected_state text, description text) returns void language plpgsql as $$
begin
  begin
    execute query;
  exception when others then
    if sqlstate = expected_state then
      return;
    end if;
    raise exception 'FAILED: % (expected SQLSTATE %, got %: %)', description, expected_state, sqlstate, sqlerrm;
  end;
  raise exception 'FAILED: % (expected SQLSTATE %, but it succeeded)', description, expected_state;
end $$;

-- Like throws, but returns the error's DETAIL so the caller can check it.
create function test_helpers.error_detail(query text, expected_state text, description text) returns text language plpgsql as $$
declare
  detail text;
begin
  begin
    execute query;
  exception when others then
    if sqlstate = expected_state then
      get stacked diagnostics detail = pg_exception_detail;
      return detail;
    end if;
    raise exception 'FAILED: % (expected SQLSTATE %, got %: %)', description, expected_state, sqlstate, sqlerrm;
  end;
  raise exception 'FAILED: % (expected SQLSTATE %, but it succeeded)', description, expected_state;
end $$;

-- Runs a statement as the current role and returns how many rows it changed (RLS hides rows instead of failing).
create function test_helpers.changes(query text) returns bigint language plpgsql as $$
declare
  affected bigint;
begin
  execute query;
  get diagnostics affected = row_count;
  return affected;
end $$;

-- A member as add_trip_member receives it (CreateTripMemberPayload). `overrides` can add a hostile user_id or role.
create function test_helpers.member(member_id uuid, trip_id uuid, friend_code text, display_name text,
                                    overrides jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', member_id, 'trip_id', trip_id, 'friend_code', friend_code,
    'display_name', display_name, 'role', 'viewer', 'interests', jsonb_build_array('beaches'), 'daily_budget_minor', 100000)
    || overrides
$$;

-- Today's friend_lookup count of organizer A (ai_usage is not readable by the caller).
create function test_helpers.lookups_a() returns int language sql security definer set search_path = '' as $$
  select coalesce((select count from public.ai_usage where user_id = '00000000-0000-4000-a000-00000000007a'
    and day = (now() at time zone 'utc')::date and kind = 'friend_lookup'), 0)
$$;

grant execute on all functions in schema test_helpers to anon, authenticated;

-- Organizer A, linked friend B, stranger C.
insert into auth.users (id) values
  ('00000000-0000-4000-a000-00000000007a'),
  ('00000000-0000-4000-a000-00000000007b'),
  ('00000000-0000-4000-a000-00000000007c');

-- Fixed friend codes (the trigger would draw random ones); triggers are off only for these inserts.
set local session_replication_role = replica;
insert into public.profiles (id, username, friend_code, interests) values
  ('00000000-0000-4000-a000-00000000007a', 'edit_alice', 'EDTAAA', array['museums']),
  ('00000000-0000-4000-a000-00000000007b', 'edit_bella', 'EDTBBB', array['beaches']),
  ('00000000-0000-4000-a000-00000000007c', 'edit_carol', 'EDTCCC', array['cycling']);
set local session_replication_role = origin;

-- Trips 701 and 702 (A), 703 (C), 704 (A, filled up to the limit below).
-- Members (written as the superuser, links included): Bella 701 (linked to B) and Kasia 702 in trip 701,
-- Ola 703 in A's other trip 702, Cora 704 in C's trip 703.
insert into public.trips (id, owner_id, name, destination, start_date, end_date, base_currency, daily_budget_minor, budget_updated_at) values
  ('10000000-0000-4000-8000-000000000701', '00000000-0000-4000-a000-00000000007a', 'A trip', 'BKK', '2026-11-03', '2026-11-15', 'THB', 3000000, '2026-10-04T12:00:00Z'),
  ('10000000-0000-4000-8000-000000000702', '00000000-0000-4000-a000-00000000007a', 'A second trip', 'BKK', '2026-11-03', '2026-11-15', 'THB', 3000000, '2026-10-04T12:00:00Z'),
  ('10000000-0000-4000-8000-000000000703', '00000000-0000-4000-a000-00000000007c', 'C trip', 'BKK', '2026-11-03', '2026-11-15', 'THB', 3000000, '2026-10-04T12:00:00Z'),
  ('10000000-0000-4000-8000-000000000704', '00000000-0000-4000-a000-00000000007a', 'A full trip', 'BKK', '2026-11-03', '2026-11-15', 'THB', 3000000, '2026-10-04T12:00:00Z');
insert into public.trip_members (id, trip_id, user_id, display_name, role, interests, daily_budget_minor) values
  ('20000000-0000-4000-8000-000000000701', '10000000-0000-4000-8000-000000000701', '00000000-0000-4000-a000-00000000007b', 'Bella', 'viewer', '{beaches}', 100000),
  ('20000000-0000-4000-8000-000000000702', '10000000-0000-4000-8000-000000000701', null, 'Kasia', 'viewer', '{beaches}', 100000),
  ('20000000-0000-4000-8000-000000000703', '10000000-0000-4000-8000-000000000702', null, 'Ola', 'viewer', '{beaches}', 100000),
  ('20000000-0000-4000-8000-000000000704', '10000000-0000-4000-8000-000000000703', null, 'Cora', 'viewer', '{beaches}', 100000);
-- 18 members in trip 704, one short of the limit of 19.
insert into public.trip_members (id, trip_id, user_id, display_name, role, interests, daily_budget_minor)
select ('20000000-0000-4000-8000-0000000008' || lpad(n::text, 2, '0'))::uuid, '10000000-0000-4000-8000-000000000704', null,
  'Friend ' || n, 'viewer', '{beaches}', 100000
from generate_series(1, 18) as n;
-- Expenses: two live and one soft-deleted on Kasia, one soft-deleted on Bella, one live of the organizer (member_id null).
insert into public.expenses (id, trip_id, member_id, name, amount_minor, currency, category, spent_on, created_at, updated_at, deleted_at) values
  ('30000000-0000-4000-8000-000000000701', '10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000702', 'Pad thai', 12000, 'THB', 'food', '2026-11-04', '2026-11-04T10:00:00Z', '2026-11-04T10:00:00Z', null),
  ('30000000-0000-4000-8000-000000000702', '10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000702', 'Tuk tuk', 8000, 'THB', 'transport', '2026-11-04', '2026-11-04T10:00:00Z', '2026-11-04T10:00:00Z', null),
  ('30000000-0000-4000-8000-000000000703', '10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000702', 'Gone', 1000, 'THB', 'other', '2026-11-04', '2026-11-04T10:00:00Z', '2026-11-04T11:00:00Z', '2026-11-04T11:00:00Z'),
  ('30000000-0000-4000-8000-000000000704', '10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000701', 'Gone too', 1000, 'THB', 'other', '2026-11-04', '2026-11-04T10:00:00Z', '2026-11-04T11:00:00Z', '2026-11-04T11:00:00Z'),
  ('30000000-0000-4000-8000-000000000705', '10000000-0000-4000-8000-000000000701', null, 'Hotel', 300000, 'THB', 'stay', '2026-11-04', '2026-11-04T10:00:00Z', '2026-11-04T10:00:00Z', null);

delete from public.ai_usage where user_id = '00000000-0000-4000-a000-00000000007a';

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
select test_helpers.ok(
  has_function_privilege('authenticated', 'public.add_trip_member(jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.add_trip_member(jsonb)', 'execute'),
  'add_trip_member is executable by authenticated and not by anon');
select test_helpers.ok(
  has_function_privilege('authenticated', 'public.remove_trip_member(uuid, uuid)', 'execute')
    and not has_function_privilege('anon', 'public.remove_trip_member(uuid, uuid)', 'execute'),
  'remove_trip_member is executable by authenticated and not by anon');
select test_helpers.ok(
  not (select prosecdef from pg_proc where oid = 'public.add_trip_member(jsonb)'::regprocedure)
    and (select prosecdef from pg_proc where oid = 'public.remove_trip_member(uuid, uuid)'::regprocedure),
  'add_trip_member is security invoker, remove_trip_member security definer');
select test_helpers.ok(
  (select proconfig from pg_proc where oid = 'public.add_trip_member(jsonb)'::regprocedure) = array['search_path=""']
    and (select proconfig from pg_proc where oid = 'public.remove_trip_member(uuid, uuid)'::regprocedure) = array['search_path=""'],
  'both functions pin an empty search_path');

-- ---------------------------------------------------------------------------
-- add_trip_member: the owner adds a friend without an account
-- ---------------------------------------------------------------------------
select test_helpers.login('00000000-0000-4000-a000-00000000007a');

-- A hostile role and user_id are ignored: the row is a viewer without an account.
select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000711', '10000000-0000-4000-8000-000000000701',
  null, 'Zuzia', '{"role": "owner", "user_id": "00000000-0000-4000-a000-00000000007c"}'));
select test_helpers.ok(
  (select role = 'viewer' and user_id is null and display_name = 'Zuzia' and interests = array['beaches'] and daily_budget_minor = 100000
     from public.trip_members where id = '20000000-0000-4000-8000-000000000711'),
  'the owner adds a member, stored as a viewer without an account whatever role and user_id were sent');

-- Same id again: nothing duplicated, nothing overwritten.
select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000711', '10000000-0000-4000-8000-000000000701',
  null, 'Overwritten', '{"interests": ["museums"], "daily_budget_minor": 1}'));
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000711') = 1
    and (select display_name = 'Zuzia' and interests = array['beaches'] and daily_budget_minor = 100000
           from public.trip_members where id = '20000000-0000-4000-8000-000000000711'),
  'a retried add with the same id adds no duplicate and overwrites nothing');

-- Without a code at least one interest is required.
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000712', '10000000-0000-4000-8000-000000000701',
      null, 'No interests', '{"interests": []}'))$$,
  '22023', 'a member without a code and with empty interests fails with 22023');
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000712', '10000000-0000-4000-8000-000000000701',
      null, 'No interests') - 'interests')$$,
  '22023', 'a member without a code and without interests fails with 22023');
-- A blank code counts as no code.
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000712', '10000000-0000-4000-8000-000000000701',
      '', 'Empty code', '{"interests": []}'))$$,
  '22023', 'an empty friend code with empty interests fails with 22023');
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000712', '10000000-0000-4000-8000-000000000701',
      '   ', 'Blank code', '{"interests": []}'))$$,
  '22023', 'a blank friend code with empty interests fails with 22023');
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000712') = 0,
  'the refused members are not saved');
select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000718', '10000000-0000-4000-8000-000000000701',
  '', 'Empty code ok'));
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000718' and user_id is null) = 1
    and test_helpers.lookups_a() = 0,
  'an empty friend code with an interest saves the member unlinked and uses no friend_lookup unit');

-- An id that already belongs to someone else's trip.
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000704', '10000000-0000-4000-8000-000000000701',
      null, 'Hijack'))$$,
  '42501', 'an id of a member in C''s trip fails with 42501');
reset role;
select test_helpers.ok(
  (select trip_id = '10000000-0000-4000-8000-000000000703' and display_name = 'Cora'
     from public.trip_members where id = '20000000-0000-4000-8000-000000000704'),
  'C''s member is untouched by the refused add');
select test_helpers.login('00000000-0000-4000-a000-00000000007a');

select test_helpers.ok(test_helpers.lookups_a() = 0, 'adding members without a code uses no friend_lookup unit');

-- ---------------------------------------------------------------------------
-- add_trip_member: linking by friend code
-- ---------------------------------------------------------------------------
select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000713', '10000000-0000-4000-8000-000000000701',
  'EDTCCC', 'carol', '{"interests": []}'));
reset role;
select test_helpers.ok(
  (select user_id from public.trip_members where id = '20000000-0000-4000-8000-000000000713') = '00000000-0000-4000-a000-00000000007c',
  'a member with a friend code is linked to that code''s account (interests may be empty then)');
select test_helpers.login('00000000-0000-4000-a000-00000000007a');
select test_helpers.ok(test_helpers.lookups_a() = 1, 'the linked code used one friend_lookup unit');

select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000713', '10000000-0000-4000-8000-000000000701',
  'EDTCCC', 'carol', '{"interests": []}'));
reset role;
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000713') = 1
    and (select user_id from public.trip_members where id = '20000000-0000-4000-8000-000000000713') = '00000000-0000-4000-a000-00000000007c',
  'a retried add of a linked member adds no duplicate and keeps the link');
select test_helpers.login('00000000-0000-4000-a000-00000000007a');
select test_helpers.ok(test_helpers.lookups_a() = 1, 'the retry used no second friend_lookup unit');

-- A code nobody has: saved without an account, as in create_trip.
select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000714', '10000000-0000-4000-8000-000000000701',
  'EDTZZZ', 'Nobody'));
reset role;
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000714' and user_id is null) = 1,
  'a member with an unknown code is saved unlinked');
select test_helpers.login('00000000-0000-4000-a000-00000000007a');
select test_helpers.ok(test_helpers.lookups_a() = 2, 'the miss used one friend_lookup unit too');

-- The caller's own code.
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000715', '10000000-0000-4000-8000-000000000701',
      'EDTAAA', 'myself'))$$,
  'FI001', 'the caller''s own friend code fails with FI001');
-- The same account twice in one trip (B is already linked to Bella).
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000716', '10000000-0000-4000-8000-000000000701',
      'EDTBBB', 'bella again'))$$,
  '23505', 'an account already in the trip fails with 23505');
select test_helpers.ok(
  (select count(*) from public.trip_members where id in
    ('20000000-0000-4000-8000-000000000715', '20000000-0000-4000-8000-000000000716')) = 0
    and test_helpers.lookups_a() = 2,
  'the refused adds (FI001, 23505) save nothing and keep no friend_lookup unit');

-- The daily pool is shared: at 30 a new code raises FI003 and nothing is saved.
reset role;
update public.ai_usage set count = 30 where user_id = '00000000-0000-4000-a000-00000000007a' and kind = 'friend_lookup';
select test_helpers.login('00000000-0000-4000-a000-00000000007a');
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000717', '10000000-0000-4000-8000-000000000702',
      'EDTCCC', 'carol'))$$,
  'FI003', 'a new code over the daily limit fails with FI003');
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000717', '10000000-0000-4000-8000-000000000702',
      'EDTAAA', 'myself'))$$,
  'FI001', 'at the limit the own code still fails with FI001 (checked before any quota use)');
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000717') = 0
    and test_helpers.lookups_a() = 30,
  'nothing saved over the limit and the count stays at 30');
reset role;
delete from public.ai_usage where user_id = '00000000-0000-4000-a000-00000000007a';
select test_helpers.login('00000000-0000-4000-a000-00000000007a');

-- ---------------------------------------------------------------------------
-- add_trip_member: at most 19 members per trip
-- ---------------------------------------------------------------------------
select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000819', '10000000-0000-4000-8000-000000000704',
  null, 'Friend 19'));
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000820', '10000000-0000-4000-8000-000000000704',
      null, 'Friend 20'))$$,
  'FI004', 'the 20th member fails with FI004');
select test_helpers.ok(
  (select count(*) from public.trip_members where trip_id = '10000000-0000-4000-8000-000000000704') = 19,
  'the 19th member is saved and the 20th is not');
select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000819', '10000000-0000-4000-8000-000000000704',
  null, 'Friend 19'));
select test_helpers.ok(true, 'at the limit a retried add of an already saved member still succeeds');

-- ---------------------------------------------------------------------------
-- add_trip_member: only the owner
-- ---------------------------------------------------------------------------
select test_helpers.login('00000000-0000-4000-a000-00000000007c');
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000721', '10000000-0000-4000-8000-000000000701',
      null, 'From C'))$$,
  '42501', 'a stranger cannot add a member to A''s trip');
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000721', '10000000-0000-4000-8000-0000000007ff',
      null, 'Nowhere'))$$,
  '42501', 'adding to an unknown trip fails with 42501');
select test_helpers.login('00000000-0000-4000-a000-00000000007b');
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000721', '10000000-0000-4000-8000-000000000701',
      null, 'From B'))$$,
  '42501', 'a linked viewer cannot add a member');
select test_helpers.logout();
select test_helpers.throws(
  $$select public.add_trip_member(test_helpers.member('20000000-0000-4000-8000-000000000721', '10000000-0000-4000-8000-000000000701',
      null, 'From anon'))$$,
  '42501', 'anon cannot call add_trip_member');
reset role;
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000721') = 0,
  'the refused adds save nothing');

-- ---------------------------------------------------------------------------
-- Name and interests: a direct update by the owner only
-- ---------------------------------------------------------------------------
select test_helpers.login('00000000-0000-4000-a000-00000000007a');
select test_helpers.ok(
  test_helpers.changes($$update public.trip_members set display_name = 'Kasia K.', interests = array['beaches', 'museums']
    where id = '20000000-0000-4000-8000-000000000702'$$) = 1,
  'the owner changes a member''s name and interests');
select test_helpers.throws(
  $$update public.trip_members set daily_budget_minor = 1 where id = '20000000-0000-4000-8000-000000000702'$$,
  '42501', 'the owner cannot change a member''s daily budget directly (set_trip_budget does that)');
select test_helpers.login('00000000-0000-4000-a000-00000000007b');
select test_helpers.ok(
  test_helpers.changes($$update public.trip_members set display_name = 'By B', interests = array['cycling']
    where id = '20000000-0000-4000-8000-000000000702'$$) = 0,
  'a linked viewer changes no member');
select test_helpers.login('00000000-0000-4000-a000-00000000007c');
select test_helpers.ok(
  test_helpers.changes($$update public.trip_members set interests = array['cycling']
    where id = '20000000-0000-4000-8000-000000000702'$$) = 0,
  'a stranger changes no member');
reset role;
select test_helpers.ok(
  (select display_name = 'Kasia K.' and interests = array['beaches', 'museums'] and daily_budget_minor = 100000
     from public.trip_members where id = '20000000-0000-4000-8000-000000000702'),
  'only the owner''s change was kept');

-- ---------------------------------------------------------------------------
-- remove_trip_member: only the owner
-- ---------------------------------------------------------------------------
select test_helpers.login('00000000-0000-4000-a000-00000000007c');
select test_helpers.throws(
  $$select public.remove_trip_member('10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000711')$$,
  '42501', 'a stranger cannot remove a member of A''s trip');
select test_helpers.login('00000000-0000-4000-a000-00000000007b');
select test_helpers.throws(
  $$select public.remove_trip_member('10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000711')$$,
  '42501', 'a linked viewer cannot remove a member');
select test_helpers.login('00000000-0000-4000-a000-00000000007a');
select test_helpers.throws(
  $$select public.remove_trip_member('10000000-0000-4000-8000-0000000007ff', '20000000-0000-4000-8000-000000000711')$$,
  '42501', 'removing from an unknown trip fails with 42501');
select test_helpers.logout();
select test_helpers.throws(
  $$select public.remove_trip_member('10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000711')$$,
  '42501', 'anon cannot call remove_trip_member');
reset role;
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000711') = 1,
  'the refused removals change nothing');

-- ---------------------------------------------------------------------------
-- remove_trip_member: expenses
-- ---------------------------------------------------------------------------
select test_helpers.login('00000000-0000-4000-a000-00000000007a');
select test_helpers.ok(
  test_helpers.error_detail(
    $$select public.remove_trip_member('10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000702')$$,
    'FI005', 'a member with live expenses fails with FI005') = '2',
  'FI005 carries the number of live expenses (soft-deleted ones not counted) in DETAIL');
reset role;
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000702') = 1
    and (select count(*) from public.expenses where member_id = '20000000-0000-4000-8000-000000000702') = 3,
  'the blocked removal keeps the member and all their expenses');

-- B can read the trip before being removed (sanity check for the access test below).
select test_helpers.login('00000000-0000-4000-a000-00000000007b');
select test_helpers.ok(
  (select count(*) from public.trips where id = '10000000-0000-4000-8000-000000000701') = 1
    and (select count(*) from public.expenses where trip_id = '10000000-0000-4000-8000-000000000701') > 0,
  'B reads A''s trip and its expenses while linked');

-- Bella (linked to B) has only a soft-deleted expense: it goes together with her.
select test_helpers.login('00000000-0000-4000-a000-00000000007a');
select public.remove_trip_member('10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000701');
reset role;
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000701') = 0
    and (select count(*) from public.expenses where id = '30000000-0000-4000-8000-000000000704') = 0,
  'a member with only soft-deleted expenses is removed together with those expenses');
select test_helpers.ok(
  (select count(*) from public.expenses where id in ('30000000-0000-4000-8000-000000000701', '30000000-0000-4000-8000-000000000702',
    '30000000-0000-4000-8000-000000000703', '30000000-0000-4000-8000-000000000705')) = 4,
  'other people''s expenses (the organizer''s and Kasia''s, live or deleted) stay');

select test_helpers.login('00000000-0000-4000-a000-00000000007b');
select test_helpers.ok(
  (select count(*) from public.trips where id = '10000000-0000-4000-8000-000000000701') = 0
    and (select count(*) from public.trip_members where trip_id = '10000000-0000-4000-8000-000000000701') = 0
    and (select count(*) from public.expenses where trip_id = '10000000-0000-4000-8000-000000000701') = 0,
  'the removed linked friend no longer reads the trip, its members or its expenses');

-- ---------------------------------------------------------------------------
-- remove_trip_member: safe retry and scope
-- ---------------------------------------------------------------------------
select test_helpers.login('00000000-0000-4000-a000-00000000007a');
select public.remove_trip_member('10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000701');
select test_helpers.ok(true, 'removing an already removed member again succeeds (no-op)');
select public.remove_trip_member('10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000703');
select test_helpers.ok(
  (select count(*) from public.trip_members
    where id = '20000000-0000-4000-8000-000000000703' and trip_id = '10000000-0000-4000-8000-000000000702') = 1,
  'a member of the owner''s other trip, named with the wrong trip, is not touched');
select public.remove_trip_member('10000000-0000-4000-8000-000000000701', '20000000-0000-4000-8000-000000000711');
select test_helpers.ok(
  (select count(*) from public.trip_members where id = '20000000-0000-4000-8000-000000000711') = 0,
  'the owner removes a member without expenses');

rollback;
