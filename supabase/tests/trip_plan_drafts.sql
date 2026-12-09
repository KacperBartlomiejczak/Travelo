-- trip_plan_drafts lockdown + day_replan quota kind (day-replan plan, step 2; D6). Run with `pnpm test:db`; rolled back at the end.
begin;

create schema test_helpers;
grant usage on schema test_helpers to anon, authenticated;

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

grant execute on all functions in schema test_helpers to anon, authenticated;

insert into auth.users (id) values
  ('00000000-0000-4000-a000-00000000000a'),
  ('00000000-0000-4000-a000-00000000000c');
insert into public.trips (id, owner_id, name, destination, start_date, end_date, base_currency,
                          daily_budget_minor, budget_updated_at)
values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-a000-00000000000a', 'Warsaw → Bangkok', 'BKK',
        '2026-11-03', '2026-11-15', 'THB', 3000000, '2026-10-04T12:00:00Z');
insert into public.trip_members (id, trip_id, user_id, display_name, role, interests, daily_budget_minor)
values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-a000-00000000000c', 'Celina', 'viewer', '{}', 100000);

-- Fixture written as the connecting role (service role in production).
insert into public.trip_plan_drafts (trip_id, user_id, date, from_slot, items) values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-a000-00000000000a', '2026-11-05', 'afternoon', '[]');

select test_helpers.ok(
  (select relrowsecurity from pg_class where oid = 'public.trip_plan_drafts'::regclass),
  'Row Level Security is enabled on trip_plan_drafts');
select test_helpers.throws(
  $q$insert into public.trip_plan_drafts (trip_id, user_id, date, from_slot, items)
     values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-a000-00000000000a', '2026-11-06', 'morning', '[]')$q$,
  '23505', 'one draft per trip and user');
select test_helpers.throws(
  $q$insert into public.trip_plan_drafts (trip_id, user_id, date, from_slot, items)
     values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-a000-00000000000c', '2026-11-06', 'night', '[]')$q$,
  '23514', 'from_slot outside morning/afternoon/evening is rejected');

-- No Data API access at all: owner, linked viewer, anon.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
select test_helpers.throws('select * from public.trip_plan_drafts', '42501', 'owner cannot read drafts');
select test_helpers.throws(
  $q$insert into public.trip_plan_drafts (trip_id, user_id, date, from_slot, items)
     values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-a000-00000000000a', '2026-11-06', 'morning', '[]')$q$,
  '42501', 'owner cannot insert drafts');
select test_helpers.throws($q$update public.trip_plan_drafts set items = '[]'$q$, '42501', 'owner cannot update drafts');
select test_helpers.throws($q$delete from public.trip_plan_drafts$q$, '42501', 'owner cannot delete drafts');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000c","role":"authenticated"}', true);
select test_helpers.throws('select * from public.trip_plan_drafts', '42501', 'viewer cannot read drafts');
reset role;
set local role anon;
select test_helpers.throws('select * from public.trip_plan_drafts', '42501', 'anon cannot read drafts');
reset role;

-- day_replan is a valid quota kind with its own counter.
select test_helpers.ok(
  public.consume_ai_quota('00000000-0000-4000-a000-00000000000a', 5, 'day_replan') = 4,
  'day_replan kind is accepted and counted');

-- Cascades: deleting the trip deletes its drafts.
delete from public.trips where id = '10000000-0000-4000-8000-000000000001';
select test_helpers.ok(not exists (select 1 from public.trip_plan_drafts), 'deleting a trip cascades to its drafts');

rollback;
