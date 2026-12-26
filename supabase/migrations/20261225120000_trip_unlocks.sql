-- PRO for one trip (trip-pro plan, step 1): one store transaction unlocks one trip. Mirrors TripUnlockSchema
-- (src/schemas/trip-unlock.ts). Written only by the service role (unlock Edge Function); the owner reads.

create table public.trip_unlocks (
  transaction_id text primary key check (transaction_id <> ''),
  -- set null, not cascade: the row outlives the trip so the same transaction cannot unlock another trip.
  trip_id uuid unique references public.trips (id) on delete set null,
  -- cascade: account deletion promises nothing of the user is kept.
  user_id uuid not null references auth.users (id) on delete cascade,
  is_sandbox boolean not null,
  created_at timestamptz not null default now()
);

create index trip_unlocks_user_id_idx on public.trip_unlocks (user_id);

alter table public.trip_unlocks enable row level security;

create policy "Owners read their trips' unlocks" on public.trip_unlocks
  for select to authenticated
  using (
    coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
    and (select private.is_trip_owner(trip_id))
  );

revoke all on public.trip_unlocks from public, anon, authenticated;
grant select on public.trip_unlocks to authenticated;
grant all on public.trip_unlocks to service_role;
