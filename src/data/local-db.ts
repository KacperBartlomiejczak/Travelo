import { openDatabaseAsync, type SQLiteBindValue } from 'expo-sqlite';

/** The part of expo-sqlite's database the app uses (tests use Node's SQLite behind the same shape). */
export interface LocalDb {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: SQLiteBindValue[]): Promise<{ changes: number }>;
  getFirstAsync<T>(sql: string, params: SQLiteBindValue[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params: SQLiteBindValue[]): Promise<T[]>;
}

/** Versioned local migrations: index + 1 = version. Never edit one after release; add a new one. */
const MIGRATIONS = [
  `create table trip_overview_cache (
     trip_id text primary key not null,
     overview_json text not null,
     cached_at text not null
   );
   create table trip_budget_changes (
     trip_id text primary key not null,
     amount_minor integer not null,
     currency text not null,
     updated_at text not null,
     sync_status text not null,
     sync_error text,
     attempts integer not null default 0,
     last_attempt_at text
   );`,
  // trips-drawer: the side panel's list copy (one row) and the trip the organizer chose (one row).
  `create table trip_list_cache (
     id integer primary key not null check (id = 1),
     list_json text not null,
     cached_at text not null
   );
   create table selected_trip (
     id integer primary key not null check (id = 1),
     trip_id text not null
   );`,
  // trip-photos: the phone's copy of each trip's photo list (signed URLs included), so the strip shows offline.
  `create table trip_photos_cache (
     trip_id text primary key not null,
     photos_json text not null,
     cached_at text not null
   );`,
  // auth-onboarding: the signed-in user's own profile (one row), so the app opens offline after a restart.
  `create table my_profile_cache (
     id integer primary key not null check (id = 1),
     profile_json text not null,
     cached_at text not null
   );`,
  // expenses: a row is its own outbox entry (it carries its sync state), like trip_budget_changes. Money: integer minor + currency.
  `create table expenses (
     id text primary key not null,
     trip_id text not null,
     member_id text,
     name text not null,
     amount_minor integer not null,
     currency text not null,
     category text not null,
     spent_on text not null,
     created_at text not null,
     updated_at text not null,
     deleted_at text,
     sync_status text not null,
     sync_error text,
     attempts integer not null default 0,
     last_attempt_at text
   );
   create index expenses_trip_id on expenses (trip_id);`,
  // daily-budget: a queued budget change also carries the friends' daily amounts. Old-shape changes are dropped (the server already
  // holds the migrated amounts); old trip copies fail to parse and are read again from the server.
  `delete from trip_budget_changes;
   alter table trip_budget_changes add column members_json text not null default '[]';`,
  // plan-offline: the phone's copy of each trip's plan (placeIds, no Google content) and place coordinates, kept at most 30 days.
  `create table trip_plan_cache (
     trip_id text primary key not null,
     plan_json text not null,
     cached_at text not null
   );
   create table place_location_cache (
     place_id text primary key not null,
     latitude real not null,
     longitude real not null,
     cached_at text not null
   );`,
];

export async function migrateLocalDb(db: LocalDb): Promise<void> {
  const current = (await db.getFirstAsync<{ user_version: number }>('pragma user_version', []))?.user_version ?? 0;
  for (let version = current + 1; version <= MIGRATIONS.length; version++) {
    try {
      await db.execAsync(`begin; ${MIGRATIONS[version - 1]} pragma user_version = ${version}; commit;`);
    } catch (error) {
      await db.execAsync('rollback').catch(() => {});
      throw error;
    }
  }
}

/**
 * The app's SQLite database (budget changes and trip copies, trips-supabase D1, D6; the chosen trip, trips-drawer D2, D3;
 * photo list copies, trip-photos D8; the own profile copy, auth-onboarding D9; expenses; trip plan copies and place
 * coordinates, plan-offline). Never Google place names, addresses or links (Google Maps Platform terms).
 */
export async function openLocalDb(): Promise<LocalDb> {
  const db = await openDatabaseAsync('travelo.db');
  await migrateLocalDb(db);
  return db;
}
