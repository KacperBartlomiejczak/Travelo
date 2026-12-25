import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Database } from '@/data/database.types';
import { TripUnlockSchema } from '@/schemas/trip-unlock';

// trip_unlocks parity (trip-pro plan, step 1): one purchase unlocks one trip, the owner reads, only the service role writes.

const root = join(__dirname, '../../..');
const migrationsDir = join(root, 'supabase/migrations');
const migrationFile = readdirSync(migrationsDir).find((file) => file.endsWith('_trip_unlocks.sql'));
const code = (migrationFile ? readFileSync(join(migrationsDir, migrationFile), 'utf8') : '').replace(/--.*$/gm, '');
const generatedTypes = readFileSync(join(root, 'src/data/database.types.ts'), 'utf8');
const COLUMNS = ['created_at', 'is_sandbox', 'transaction_id', 'trip_id', 'user_id'];

describe('trip_unlocks database parity', () => {
  it('has a migration with RLS enabled and one owner select policy', () => {
    expect(migrationFile).toBeDefined();
    expect(code).toMatch(/alter table public\.trip_unlocks enable row level security/);
    expect(code.match(/create policy/g)).toHaveLength(1);
    expect(code).toMatch(/create policy[^;]*on public\.trip_unlocks\s+for select\s+to authenticated/);
    expect(code).toMatch(/is_anonymous/);
    expect(code).toMatch(/private\.is_trip_owner\(trip_id\)/);
  });

  it('revokes everything from clients, grants authenticated select only and the service role all', () => {
    expect(code).toMatch(/revoke all on (table )?public\.trip_unlocks from public, anon, authenticated/);
    const grants = [...code.matchAll(/grant ([a-z, ]+) on (table )?public\.trip_unlocks to authenticated/g)];
    expect(grants.map((m) => m[1].trim())).toEqual(['select']);
    expect(code).toMatch(/grant all on (table )?public\.trip_unlocks to service_role/);
  });

  it('keys the table by transaction and allows one unlock per trip', () => {
    expect(code).toMatch(/transaction_id text primary key/);
    expect(code).toMatch(/trip_id uuid unique references public\.trips \(id\) on delete set null/);
    expect(code).toMatch(/user_id uuid not null references auth\.users \(id\) on delete cascade/);
    expect(code).toMatch(/is_sandbox boolean not null(?! default)/);
  });

  it('the generated Row type has the trip_unlocks columns', () => {
    const block = generatedTypes.match(/"?trip_unlocks"?: \{\s*Row: \{([^}]*)\}/)?.[1] ?? '';
    expect([...block.matchAll(/"?([a-z_]+)"?\??:/g)].map((m) => m[1]).sort()).toEqual(COLUMNS);
    expect(block).toMatch(/"?trip_id"?: string \| null/);
    expect(block).toMatch(/"?is_sandbox"?: boolean/);
    type Row = Database['public']['Tables']['trip_unlocks']['Row'];
    const columns: Record<keyof Row, true> = {
      created_at: true, is_sandbox: true, transaction_id: true, trip_id: true, user_id: true,
    };
    expect(Object.keys(columns).sort()).toEqual(COLUMNS);
  });

  it('TripUnlockSchema fields map to trip_id and created_at', () => {
    const toColumn = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    expect(Object.keys(TripUnlockSchema.shape).map(toColumn).sort()).toEqual(['created_at', 'trip_id']);
  });
});
