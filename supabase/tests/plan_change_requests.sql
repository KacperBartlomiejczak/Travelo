-- plan_change_requests RLS + accept_plan_change (plan-offline plan, step 6; D5-D7, D12-D15).
-- Run with `pnpm test:db`; rolled back at the end.
begin;

create schema test_helpers;
grant usage on schema test_helpers to anon, authenticated, service_role;

-- Acts as a signed-in user for the rest of the transaction, like a request with that user's JWT.
create function test_helpers.login(user_id uuid, anonymous boolean default false) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated', 'is_anonymous', anonymous)::text, true);
  perform set_config('role', 'authenticated', true);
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

-- The ids (last two digits) the current role sees in the test trip.
create function test_helpers.seen() returns text language sql as $$
  select coalesce(string_agg(right(id::text, 2), ',' order by id), '') from public.plan_change_requests
  where trip_id = '10000000-0000-4000-8000-000000000061'
$$;

grant execute on all functions in schema test_helpers to anon, authenticated, service_role;

-- Owner a1, linked friends f1 and f2, stranger b1 (owner of another trip), member of that other trip c1.
insert into auth.users (id) values
  ('00000000-0000-4000-a000-0000000006a1'),
  ('00000000-0000-4000-a000-0000000006f1'),
  ('00000000-0000-4000-a000-0000000006f2'),
  ('00000000-0000-4000-a000-0000000006b1'),
  ('00000000-0000-4000-a000-0000000006c1');
insert into public.trips (id, owner_id, name, destination, start_date, end_date, base_currency, daily_budget_minor, budget_updated_at) values
  ('10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006a1', 'A trip', 'BKK', '2026-11-03', '2026-11-15', 'THB', 100000, '2026-10-04T12:00:00Z'),
  ('10000000-0000-4000-8000-000000000062', '00000000-0000-4000-a000-0000000006b1', 'B trip', 'FCO', '2026-11-03', '2026-11-15', 'EUR', 100000, '2026-10-04T12:00:00Z');
insert into public.trip_members (id, trip_id, user_id, display_name, role, interests, daily_budget_minor) values
  ('20000000-0000-4000-8000-000000000061', '10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f1', 'Filip', 'viewer', '{}', 100000),
  ('20000000-0000-4000-8000-000000000062', '10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f2', 'Fela', 'viewer', '{}', 100000),
  ('20000000-0000-4000-8000-000000000063', '10000000-0000-4000-8000-000000000062', '00000000-0000-4000-a000-0000000006c1', 'Celina', 'viewer', '{}', 100000);
insert into public.trip_plans (trip_id, days, model, created_at) values
  ('10000000-0000-4000-8000-000000000061', '["old"]', 'gemini-test', '2026-10-04T12:00:00.123456Z');

-- Fixtures written as the connecting role (service role in production). 01-05: Filip's, 06: Fela's draft, 07: owner's draft.
insert into public.plan_change_requests (id, trip_id, requested_by, target, reason, status) values
  ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f1', '{"kind":"day","date":"2026-11-04"}', 'too_far', 'pending'),
  ('60000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f1', '{"kind":"day","date":"2026-11-05"}', 'too_far', 'accepted'),
  ('60000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f1', '{"kind":"day","date":"2026-11-06"}', 'too_far', 'rejected'),
  ('60000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f1', '{"kind":"day","date":"2026-11-07"}', 'too_far', 'expired'),
  ('60000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f1', '{"kind":"place","placeId":"p1"}', null, 'draft'),
  ('60000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f2', '{"kind":"day","date":"2026-11-08"}', 'been_there', 'draft'),
  ('60000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006a1', '{"kind":"day","date":"2026-11-09"}', 'not_for_me', 'draft');

select test_helpers.ok(
  (select relrowsecurity from pg_class where oid = 'public.plan_change_requests'::regclass),
  'Row Level Security is enabled on plan_change_requests');
select test_helpers.ok(
  (select replacement = '[]'::jsonb and created_at is not null from public.plan_change_requests where id = '60000000-0000-4000-8000-000000000001'),
  'replacement defaults to an empty list and created_at to now');

select test_helpers.ok(
  (select replaced_place_ids = '[]'::jsonb from public.plan_change_requests where id = '60000000-0000-4000-8000-000000000001'),
  'replaced_place_ids defaults to an empty list');
select test_helpers.throws(
  $q$update public.plan_change_requests set replaced_place_ids = null where id = '60000000-0000-4000-8000-000000000001'$q$,
  '23502', 'replaced_place_ids cannot be null');

-- Reads.
select test_helpers.login('00000000-0000-4000-a000-0000000006a1');
select test_helpers.ok(test_helpers.seen() = '01,02,03,04,07', 'the owner sees decided and pending rows and only their own draft');
select test_helpers.login('00000000-0000-4000-a000-0000000006f1');
select test_helpers.ok(test_helpers.seen() = '01,02,03,04,05', 'a friend sees only their own rows');
select test_helpers.login('00000000-0000-4000-a000-0000000006f2');
select test_helpers.ok(test_helpers.seen() = '06', 'another friend sees only their own rows');
select test_helpers.login('00000000-0000-4000-a000-0000000006b1');
select test_helpers.ok(test_helpers.seen() = '', 'a stranger sees nothing');
select test_helpers.login('00000000-0000-4000-a000-0000000006c1');
select test_helpers.ok(test_helpers.seen() = '', 'a member of another trip sees nothing');
select test_helpers.login('00000000-0000-4000-a000-0000000006d9', true);
select test_helpers.ok(test_helpers.seen() = '', 'an anonymous session sees nothing');
select test_helpers.login('00000000-0000-4000-a000-0000000006f1', true);
select test_helpers.ok(test_helpers.seen() = '', 'an anonymous session sees nothing, even with a known user id');
reset role;
set local role anon;
select test_helpers.throws('select * from public.plan_change_requests', '42501', 'anon cannot read requests');
select test_helpers.throws($q$delete from public.plan_change_requests$q$, '42501', 'anon cannot delete requests');
select test_helpers.throws(
  $q$insert into public.plan_change_requests (trip_id, requested_by, target, status)
     values ('10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f1', '{"kind":"place","placeId":"x"}', 'pending')$q$,
  '42501', 'anon cannot insert requests');
reset role;

-- Nobody writes through the Data API: neither the owner nor the requester, also on their own rows.
do $$
declare
  actor uuid;
begin
  foreach actor in array array['00000000-0000-4000-a000-0000000006a1', '00000000-0000-4000-a000-0000000006f1']::uuid[] loop
    perform test_helpers.login(actor);
    perform test_helpers.throws(format(
      $q$insert into public.plan_change_requests (trip_id, requested_by, target, status)
         values ('10000000-0000-4000-8000-000000000061', %L, '{"kind":"place","placeId":"x"}', 'pending')$q$, actor),
      '42501', 'authenticated cannot insert a request');
    perform test_helpers.throws($q$update public.plan_change_requests set status = 'accepted'$q$, '42501', 'authenticated cannot change a status');
    perform test_helpers.throws($q$update public.plan_change_requests set replacement = '[]'$q$, '42501', 'authenticated cannot update a request');
    perform test_helpers.throws($q$delete from public.plan_change_requests$q$, '42501', 'authenticated cannot delete a request');
    reset role;
  end loop;
end $$;

select test_helpers.ok(
  has_table_privilege('service_role', 'public.plan_change_requests', 'select')
    and has_table_privilege('service_role', 'public.plan_change_requests', 'insert')
    and has_table_privilege('service_role', 'public.plan_change_requests', 'update')
    and has_table_privilege('service_role', 'public.plan_change_requests', 'delete'),
  'service_role reads and writes requests');

-- Constraints.
select test_helpers.throws(
  $q$insert into public.plan_change_requests (trip_id, requested_by, target, reason, status)
     values ('10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f2', '{"date":"2026-11-04","kind":"day"}', 'too_far', 'pending')$q$,
  '23505', 'a second pending request for the same target is rejected, whoever asks and whatever the key order');
select test_helpers.throws(
  $q$insert into public.plan_change_requests (trip_id, requested_by, target, status)
     values ('10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f1', '{"kind":"place","placeId":"p2"}', 'draft')$q$,
  '23505', 'a second draft of the same user in the trip is rejected');
select test_helpers.throws(
  $q$update public.plan_change_requests set status = 'done' where id = '60000000-0000-4000-8000-000000000001'$q$,
  '23514', 'unknown status is rejected');
select test_helpers.throws(
  $q$update public.plan_change_requests set reason = 'because' where id = '60000000-0000-4000-8000-000000000001'$q$,
  '23514', 'unknown reason is rejected');
select test_helpers.throws(
  $q$update public.plan_change_requests set target = '{"kind":"week"}' where id = '60000000-0000-4000-8000-000000000001'$q$,
  '23514', 'unknown target kind is rejected');
select test_helpers.throws(
  $q$update public.plan_change_requests set target = '{}' where id = '60000000-0000-4000-8000-000000000001'$q$,
  '23514', 'a target without a kind is rejected');

-- The longest target (a 300-character placeId of 4-byte characters) fits the unique index.
insert into public.plan_change_requests (trip_id, requested_by, target, status) values
  ('10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f1',
   jsonb_build_object('kind', 'item', 'date', '2026-11-04', 'slot', 'afternoon', 'placeId', repeat(U&'\+01F600', 300)), 'pending');

-- accept_plan_change: service role only.
select test_helpers.ok(
  not has_function_privilege('authenticated', 'public.accept_plan_change(uuid, uuid, jsonb, timestamptz, timestamptz)', 'execute')
    and not has_function_privilege('anon', 'public.accept_plan_change(uuid, uuid, jsonb, timestamptz, timestamptz)', 'execute')
    and has_function_privilege('service_role', 'public.accept_plan_change(uuid, uuid, jsonb, timestamptz, timestamptz)', 'execute'),
  'only service_role executes accept_plan_change');
select test_helpers.login('00000000-0000-4000-a000-0000000006a1');
select test_helpers.throws(
  $q$select public.accept_plan_change('10000000-0000-4000-8000-000000000061', '60000000-0000-4000-8000-000000000001', '[]', now(), now())$q$,
  '42501', 'authenticated cannot execute accept_plan_change');
reset role;

create function test_helpers.accept(request uuid, version timestamptz, trip uuid default '10000000-0000-4000-8000-000000000061')
returns text language sql as $$
  select public.accept_plan_change(trip, request, '["new"]', version, '2026-10-05T12:00:00.5Z')
$$;
create function test_helpers.unchanged() returns boolean language sql as $$
  select days = '["old"]'::jsonb and created_at = '2026-10-04T12:00:00.123456Z' from public.trip_plans
  where trip_id = '10000000-0000-4000-8000-000000000061'
$$;

set local role service_role;
select test_helpers.ok(
  public.accept_plan_change('10000000-0000-4000-8000-000000000061', '60000000-0000-4000-8000-000000000001', '["new"]',
    '2026-10-04T12:00:00.123Z', now()) = 'plan_changed',
  'a plan changed meanwhile (even by microseconds) is reported');
reset role;
select test_helpers.ok(
  test_helpers.unchanged()
    and (select status from public.plan_change_requests where id = '60000000-0000-4000-8000-000000000001') = 'pending',
  'after plan_changed neither the plan nor the request changed');

select test_helpers.ok(
  (select bool_and(test_helpers.accept(r, '2026-10-04T12:00:00.123456Z') = 'not_pending')
   from unnest(array[
     '60000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000003',
     '60000000-0000-4000-8000-000000000004', '60000000-0000-4000-8000-000000000005',
     '60000000-0000-4000-8000-000000000099']::uuid[]) as r),
  'accepted, rejected, expired, draft and missing requests are not pending');
select test_helpers.ok(
  test_helpers.accept('60000000-0000-4000-8000-000000000001', '2026-10-04T12:00:00.123456Z',
    '10000000-0000-4000-8000-000000000062') = 'not_pending',
  'a request of another trip is not accepted');
select test_helpers.ok(test_helpers.unchanged(), 'refused accepts leave the plan alone');

set local role service_role;
select test_helpers.ok(
  public.accept_plan_change('10000000-0000-4000-8000-000000000061', '60000000-0000-4000-8000-000000000001', '["new"]',
    '2026-10-04T12:00:00.123456Z', '2026-10-05T12:00:00.5Z') = 'accepted',
  'a pending request on an unchanged plan is accepted');
reset role;
select test_helpers.ok(
  (select days = '["new"]'::jsonb and created_at = '2026-10-05T12:00:00.5Z' from public.trip_plans
   where trip_id = '10000000-0000-4000-8000-000000000061')
  and (select status from public.plan_change_requests where id = '60000000-0000-4000-8000-000000000001') = 'accepted',
  'the plan and the request changed together');
select test_helpers.ok(
  test_helpers.accept('60000000-0000-4000-8000-000000000001', '2026-10-05T12:00:00.5Z') = 'not_pending',
  'the same request cannot be accepted twice');

-- The owner's own draft is accepted directly (D6); a friend's draft is not.
create function test_helpers.status(request text) returns text language sql as $$
  select status from public.plan_change_requests where id = ('60000000-0000-4000-8000-0000000000' || request)::uuid
$$;
create function test_helpers.plan_is(expected jsonb, version timestamptz) returns boolean language sql as $$
  select days = expected and created_at = version from public.trip_plans
  where trip_id = '10000000-0000-4000-8000-000000000061'
$$;
insert into public.plan_change_requests (id, trip_id, requested_by, target, reason, status) values
  ('60000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f2', '{"kind":"day","date":"2026-11-09"}', 'too_far', 'pending');

set local role service_role;
select test_helpers.ok(
  public.accept_plan_change('10000000-0000-4000-8000-000000000061', '60000000-0000-4000-8000-000000000006', '["friend"]',
    '2026-10-05T12:00:00.5Z', now()) = 'not_pending',
  'a friend''s draft is not accepted');
select test_helpers.ok(
  public.accept_plan_change('10000000-0000-4000-8000-000000000061', '60000000-0000-4000-8000-000000000007', '["owner"]',
    '2026-10-04T12:00:00.123456Z', now()) = 'plan_changed',
  'the owner''s draft on a changed plan is reported');
reset role;
select test_helpers.ok(
  test_helpers.plan_is('["new"]', '2026-10-05T12:00:00.5Z')
    and test_helpers.status('06') = 'draft' and test_helpers.status('07') = 'draft',
  'refused drafts change neither the plan nor the drafts');

set local role service_role;
select test_helpers.ok(
  public.accept_plan_change('10000000-0000-4000-8000-000000000061', '60000000-0000-4000-8000-000000000007', '["owner"]',
    '2026-10-05T12:00:00.5Z', '2026-10-06T12:00:00Z') = 'accepted',
  'the owner''s draft is accepted while a friend''s request for the same target waits');
select test_helpers.ok(
  public.accept_plan_change('10000000-0000-4000-8000-000000000061', '60000000-0000-4000-8000-000000000007', '["again"]',
    '2026-10-06T12:00:00Z', now()) = 'not_pending',
  'the same draft cannot be accepted twice');
reset role;
select test_helpers.ok(
  test_helpers.plan_is('["owner"]', '2026-10-06T12:00:00Z')
    and test_helpers.status('07') = 'accepted' and test_helpers.status('08') = 'pending',
  'the plan and the owner''s draft changed together, the friend''s request still waits');

-- After a decision the same target may wait again.
insert into public.plan_change_requests (trip_id, requested_by, target, reason, status) values
  ('10000000-0000-4000-8000-000000000061', '00000000-0000-4000-a000-0000000006f2', '{"kind":"day","date":"2026-11-04"}', 'too_far', 'pending');

-- Discover places: add_place_proposal / accept_place_proposal (step 10b). Service role only, serialized per trip.
select test_helpers.ok(
  not has_function_privilege('authenticated', 'public.add_place_proposal(uuid, uuid, uuid, text, uuid[], int)', 'execute')
    and not has_function_privilege('anon', 'public.add_place_proposal(uuid, uuid, uuid, text, uuid[], int)', 'execute')
    and has_function_privilege('service_role', 'public.add_place_proposal(uuid, uuid, uuid, text, uuid[], int)', 'execute')
    and not has_function_privilege('authenticated', 'public.accept_place_proposal(uuid, uuid, uuid[], int)', 'execute')
    and not has_function_privilege('anon', 'public.accept_place_proposal(uuid, uuid, uuid[], int)', 'execute')
    and has_function_privilege('service_role', 'public.accept_place_proposal(uuid, uuid, uuid[], int)', 'execute'),
  'only service_role executes the place proposal functions');

create function test_helpers.propose(n int, place text, settled uuid[] default '{}', who text default 'f1', max int default 2)
returns text language sql as $$
  select public.add_place_proposal(('70000000-0000-4000-8000-00000000000' || n)::uuid, '10000000-0000-4000-8000-000000000061',
    ('00000000-0000-4000-a000-0000000006' || who)::uuid, place, settled, max)
$$;
create function test_helpers.take(n int, settled uuid[] default '{}', max int default 1,
  trip uuid default '10000000-0000-4000-8000-000000000061') returns text language sql as $$
  select public.accept_place_proposal(trip, ('70000000-0000-4000-8000-00000000000' || n)::uuid, settled, max)
$$;

set local role service_role;
select test_helpers.ok(test_helpers.propose(1, 'x1') = 'ok', 'a place proposal is added');
select test_helpers.ok(test_helpers.propose(2, 'x1', '{}', 'f2') = 'duplicate', 'the same place cannot wait twice, whoever asks');
select test_helpers.ok(test_helpers.propose(2, 'x2') = 'ok', 'a second place');
select test_helpers.ok(test_helpers.propose(3, 'x3') = 'limit_reached', 'the waiting places of one friend are limited');
select test_helpers.ok(test_helpers.propose(3, 'x3', '{}', 'f2') = 'ok', 'the limit is per friend');
select test_helpers.ok(test_helpers.take(1, '{}', 1, '10000000-0000-4000-8000-000000000062') = 'not_pending', 'not of another trip');
select test_helpers.ok(test_helpers.take(1) = 'accepted', 'a pending place is accepted');
select test_helpers.ok(test_helpers.take(1, '{}', 9) = 'not_pending', 'only once');
select test_helpers.ok(test_helpers.take(2) = 'limit_reached', 'accepted places waiting for a recalculation are limited');
select test_helpers.ok(test_helpers.propose(4, 'x1') = 'duplicate', 'an accepted place that waits cannot be proposed again');
select test_helpers.ok(test_helpers.take(2, array['70000000-0000-4000-8000-000000000001']::uuid[]) = 'accepted',
  'a settled one does not count');
select test_helpers.ok(test_helpers.propose(4, 'x1', array['70000000-0000-4000-8000-000000000001']::uuid[]) = 'ok',
  'a settled place can be proposed again');
reset role;
select test_helpers.ok(
  (select status = 'pending' and reason is null and replacement = '[]'::jsonb and target = '{"kind":"place","placeId":"x1"}'::jsonb
   from public.plan_change_requests where id = '70000000-0000-4000-8000-000000000004'),
  'the added row is a pending place request');
select test_helpers.ok(test_helpers.plan_is('["owner"]', '2026-10-06T12:00:00Z'), 'place proposals never touch the plan');
select test_helpers.login('00000000-0000-4000-a000-0000000006f2');
select test_helpers.ok(
  not exists (select 1 from public.plan_change_requests where requested_by <> '00000000-0000-4000-a000-0000000006f2')
    and exists (select 1 from public.plan_change_requests where id = '70000000-0000-4000-8000-000000000003'),
  'a friend sees only their own place proposals');
select test_helpers.throws($q$select test_helpers.propose(5, 'y')$q$, '42501', 'a friend cannot add a proposal directly');
reset role;

-- A friend who was unlinked sees nothing.
update public.trip_members set user_id = null where id = '20000000-0000-4000-8000-000000000061';
select test_helpers.login('00000000-0000-4000-a000-0000000006f1');
select test_helpers.ok(test_helpers.seen() = '', 'an unlinked friend sees nothing');
reset role;

-- Cascades.
delete from auth.users where id = '00000000-0000-4000-a000-0000000006f1';
select test_helpers.ok(
  not exists (select 1 from public.plan_change_requests where requested_by = '00000000-0000-4000-a000-0000000006f1'),
  'deleting an account removes its requests');
delete from public.trips where id = '10000000-0000-4000-8000-000000000061';
select test_helpers.ok(
  not exists (select 1 from public.plan_change_requests where trip_id = '10000000-0000-4000-8000-000000000061'),
  'deleting a trip removes its requests');

rollback;
