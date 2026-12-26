-- trip_unlocks: one store purchase unlocks one trip; owner reads, only the service role writes (trip-pro plan, step 1).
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

grant execute on all functions in schema test_helpers to anon, authenticated, service_role;

-- Organizer O (trips u1, u2), linked viewer F on u1, stranger S (trip u3).
insert into auth.users (id) values
  ('00000000-0000-4000-a000-0000000000d1'),
  ('00000000-0000-4000-a000-0000000000d2'),
  ('00000000-0000-4000-a000-0000000000d3');
insert into public.trips (id, owner_id, name, destination, start_date, end_date, base_currency, daily_budget_minor, budget_updated_at) values
  ('10000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-a000-0000000000d1', 'O trip 1', 'BKK', '2026-11-03', '2026-11-15', 'THB', 100000, '2026-10-04T12:00:00Z'),
  ('10000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-a000-0000000000d1', 'O trip 2', 'BKK', '2026-11-03', '2026-11-15', 'THB', 100000, '2026-10-04T12:00:00Z'),
  ('10000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-a000-0000000000d3', 'S trip', 'BKK', '2026-11-03', '2026-11-15', 'THB', 100000, '2026-10-04T12:00:00Z');
insert into public.trip_members (id, trip_id, user_id, display_name, role, interests, daily_budget_minor) values
  ('20000000-0000-4000-8000-0000000000d1', '10000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-a000-0000000000d2', 'Filip', 'viewer', '{}', 100000);

-- Fixtures written as the connecting role (the service role in production).
insert into public.trip_unlocks (transaction_id, trip_id, user_id, is_sandbox) values
  ('tx-unlock-o1', '10000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-a000-0000000000d1', true),
  ('tx-unlock-s1', '10000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-a000-0000000000d3', false);

select test_helpers.ok(
  (select relrowsecurity from pg_class where oid = 'public.trip_unlocks'::regclass),
  'Row Level Security is enabled on trip_unlocks');
-- unlock-trip maps 23505 by these names (trip-pro, step 2).
select test_helpers.ok(
  exists (select 1 from pg_constraint where conrelid = 'public.trip_unlocks'::regclass and contype = 'p' and conname = 'trip_unlocks_pkey')
    and exists (select 1 from pg_constraint where conrelid = 'public.trip_unlocks'::regclass and contype = 'u'
                  and conname = 'trip_unlocks_trip_id_key'),
  'the unique constraints are named trip_unlocks_pkey and trip_unlocks_trip_id_key');

-- Reads: the owner sees only their own trip's unlock.
select test_helpers.login('00000000-0000-4000-a000-0000000000d1');
select test_helpers.ok(
  (select array_agg(transaction_id) from public.trip_unlocks) = array['tx-unlock-o1'],
  'the owner reads the unlock of their own trip and not the stranger''s');
select test_helpers.login('00000000-0000-4000-a000-0000000000d2');
select test_helpers.ok((select count(*) from public.trip_unlocks) = 0, 'a linked viewer reads no unlocks');
select test_helpers.login('00000000-0000-4000-a000-0000000000d3');
select test_helpers.ok(
  (select array_agg(transaction_id) from public.trip_unlocks) = array['tx-unlock-s1'],
  'the stranger reads only their own unlock');
select test_helpers.login('00000000-0000-4000-a000-0000000000d1', true);
select test_helpers.ok((select count(*) from public.trip_unlocks) = 0, 'an anonymous session reads no unlocks');
reset role;
set local role anon;
select test_helpers.throws('select * from public.trip_unlocks', '42501', 'the anon role cannot read unlocks');
reset role;

-- Writes: no client can insert, update or delete, not even the owner for their own trip.
select test_helpers.login('00000000-0000-4000-a000-0000000000d1');
select test_helpers.throws(
  $q$insert into public.trip_unlocks (transaction_id, trip_id, user_id, is_sandbox)
     values ('tx-own', '10000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-a000-0000000000d1', false)$q$,
  '42501', 'the owner cannot insert an unlock for their own trip');
select test_helpers.throws($q$update public.trip_unlocks set is_sandbox = false$q$, '42501', 'the owner cannot update unlocks');
select test_helpers.throws($q$delete from public.trip_unlocks$q$, '42501', 'the owner cannot delete unlocks');
select test_helpers.login('00000000-0000-4000-a000-0000000000d2');
select test_helpers.throws(
  $q$insert into public.trip_unlocks (transaction_id, trip_id, user_id, is_sandbox)
     values ('tx-viewer', '10000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-a000-0000000000d2', false)$q$,
  '42501', 'a viewer cannot insert unlocks');
select test_helpers.throws($q$update public.trip_unlocks set is_sandbox = false$q$, '42501', 'a viewer cannot update unlocks');
select test_helpers.throws($q$delete from public.trip_unlocks$q$, '42501', 'a viewer cannot delete unlocks');
select test_helpers.login('00000000-0000-4000-a000-0000000000d3');
select test_helpers.throws(
  $q$insert into public.trip_unlocks (transaction_id, trip_id, user_id, is_sandbox)
     values ('tx-stranger', '10000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-a000-0000000000d3', false)$q$,
  '42501', 'a stranger cannot insert unlocks');
select test_helpers.throws($q$update public.trip_unlocks set is_sandbox = true$q$, '42501', 'a stranger cannot update unlocks');
select test_helpers.throws($q$delete from public.trip_unlocks$q$, '42501', 'a stranger cannot delete unlocks');
reset role;

-- The service role writes and reads.
set local role service_role;
insert into public.trip_unlocks (transaction_id, trip_id, user_id, is_sandbox)
values ('tx-unlock-o2', '10000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-a000-0000000000d1', false);
select test_helpers.ok(
  (select count(*) from public.trip_unlocks where transaction_id in ('tx-unlock-o1', 'tx-unlock-o2', 'tx-unlock-s1')) = 3,
  'the service role inserts and reads unlocks');
delete from public.trip_unlocks where transaction_id = 'tx-unlock-o2';
reset role;

-- A paid trip stays the same trip: app roles cannot move it, whether unlocked (u1) or not (u2) (trip-pro, step 7).
select test_helpers.login('00000000-0000-4000-a000-0000000000d1');
select test_helpers.throws(format('update public.trips set %s where id = %L', change, trip), '42501',
         format('the owner cannot run "set %s" on %s', change, trip))
from (values ('destination = ''HKT'''), ('start_date = ''2027-01-01'''), ('end_date = ''2027-12-31'''),
             ('id = gen_random_uuid()'), ('created_at = now()')) as c(change),
     (values ('10000000-0000-4000-8000-0000000000d1'), ('10000000-0000-4000-8000-0000000000d2')) as t(trip);
update public.trips set name = 'Renamed', cover_image_uri = 'preset:majorka' where id = '10000000-0000-4000-8000-0000000000d1';
select public.set_trip_budget('10000000-0000-4000-8000-0000000000d1', 200000, '[]', '2030-01-01T00:00:00Z');
reset role;
select test_helpers.ok(
  (select name = 'Renamed' and cover_image_uri = 'preset:majorka' and daily_budget_minor = 200000
          and destination = 'BKK' and start_date = '2026-11-03' and end_date = '2026-11-15'
   from public.trips where id = '10000000-0000-4000-8000-0000000000d1'),
  'the owner still changes name, cover and the budget (through set_trip_budget), and nothing else');
set local role service_role;
update public.trips set destination = 'HKT', start_date = '2026-11-04', end_date = '2026-11-16'
where id = '10000000-0000-4000-8000-0000000000d2';
select test_helpers.ok(
  (select destination = 'HKT' and start_date = '2026-11-04' from public.trips where id = '10000000-0000-4000-8000-0000000000d2'),
  'the service role is not limited to those columns');
reset role;

-- Constraints.
select test_helpers.throws(
  $q$insert into public.trip_unlocks (transaction_id, trip_id, user_id, is_sandbox)
     values ('tx-unlock-o1', '10000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-a000-0000000000d1', true)$q$,
  '23505', 'one transaction cannot unlock a second trip');
select test_helpers.throws(
  $q$insert into public.trip_unlocks (transaction_id, trip_id, user_id, is_sandbox)
     values ('tx-unlock-o1b', '10000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-a000-0000000000d1', true)$q$,
  '23505', 'a trip is unlocked only once');
select test_helpers.throws(
  $q$insert into public.trip_unlocks (transaction_id, trip_id, user_id, is_sandbox)
     values ('', '10000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-a000-0000000000d1', true)$q$,
  '23514', 'an empty transaction id is rejected');
select test_helpers.throws(
  $q$insert into public.trip_unlocks (transaction_id, trip_id, user_id)
     values ('tx-no-sandbox', '10000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-a000-0000000000d1')$q$,
  '23502', 'is_sandbox has no default');

-- Deleting the trip keeps the row, so the transaction cannot be used again.
delete from public.trips where id = '10000000-0000-4000-8000-0000000000d1';
select test_helpers.ok(
  (select trip_id is null from public.trip_unlocks where transaction_id = 'tx-unlock-o1'),
  'deleting the trip keeps the unlock with trip_id null');
select test_helpers.throws(
  $q$insert into public.trip_unlocks (transaction_id, trip_id, user_id, is_sandbox)
     values ('tx-unlock-o1', '10000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-a000-0000000000d1', true)$q$,
  '23505', 'a transaction of a deleted trip cannot unlock another trip');
delete from public.trips where id = '10000000-0000-4000-8000-0000000000d3';
select test_helpers.ok(
  (select count(*) from public.trip_unlocks where transaction_id in ('tx-unlock-o1', 'tx-unlock-s1') and trip_id is null) = 2,
  'two unlocks without a trip coexist');
select test_helpers.login('00000000-0000-4000-a000-0000000000d1');
select test_helpers.ok((select count(*) from public.trip_unlocks) = 0, 'the owner no longer sees the unlock of a deleted trip');
reset role;

-- The signed-in owner deletes their own unlocked trip: the delete works and the unlock stays without a trip.
insert into public.trip_unlocks (transaction_id, trip_id, user_id, is_sandbox)
values ('tx-unlock-o2', '10000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-a000-0000000000d1', false);
select test_helpers.login('00000000-0000-4000-a000-0000000000d1');
delete from public.trips where id = '10000000-0000-4000-8000-0000000000d2';
reset role;
select test_helpers.ok(
  not exists (select 1 from public.trips where id = '10000000-0000-4000-8000-0000000000d2')
    and (select trip_id is null from public.trip_unlocks where transaction_id = 'tx-unlock-o2'),
  'the owner deletes their unlocked trip and the unlock stays with trip_id null');

rollback;
