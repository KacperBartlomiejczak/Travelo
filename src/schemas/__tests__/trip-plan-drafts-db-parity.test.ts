import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Database } from '@/data/database.types';
import { PlanSlotSchema } from '@/schemas/trip-plan';

// trip_plan_drafts parity (day-replan plan, step 2; D6): service-role-only table, slot check mirrors PlanSlotSchema,
// ai_usage accepts the day_replan kind, generated types match the migration.

const root = join(__dirname, '../../..');
const migrationsDir = join(root, 'supabase/migrations');
const migrationFile = readdirSync(migrationsDir).find((file) => file.endsWith('_trip_plan_drafts.sql'));
const code = (migrationFile ? readFileSync(join(migrationsDir, migrationFile), 'utf8') : '').replace(/--.*$/gm, '');
const generatedTypes = readFileSync(join(root, 'src/data/database.types.ts'), 'utf8');
const COLUMNS = ['created_at', 'date', 'from_slot', 'id', 'items', 'trip_id', 'user_id'];

describe('trip_plan_drafts database parity', () => {
  it('has a migration with RLS enabled, no policies and the table revoked from clients', () => {
    expect(migrationFile).toBeDefined();
    expect(code).toMatch(/alter table public\.trip_plan_drafts enable row level security/);
    expect(code).not.toMatch(/create policy/);
    expect(code).toMatch(/revoke all on public\.trip_plan_drafts from public, anon, authenticated/);
    expect(code).toMatch(/unique \(trip_id, user_id\)/);
  });

  it('from_slot check lists exactly the PlanSlotSchema values', () => {
    const list = code.match(/from_slot in \(([^)]*)\)/)?.[1] ?? '';
    expect([...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort()).toEqual([...PlanSlotSchema.options].sort());
  });

  it('ai_usage kind check includes day_replan and keeps the earlier kinds', () => {
    const list = code.match(/ai_usage_kind_check\s+check \(kind in \(([^)]*)\)/)?.[1] ?? '';
    expect([...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort()).toEqual(
      ['day_replan', 'places', 'ticket', 'ticket_rejected', 'trip_plan'],
    );
  });

  it('the generated Row type has the trip_plan_drafts columns', () => {
    const block = generatedTypes.match(/"trip_plan_drafts": \{\s*Row: \{([^}]*)\}/)?.[1] ?? '';
    expect([...block.matchAll(/"([a-z_]+)"\??:/g)].map((m) => m[1]).sort()).toEqual(COLUMNS);
    type Row = Database['public']['Tables']['trip_plan_drafts']['Row'];
    const columns: Record<keyof Row, true> = {
      created_at: true, date: true, from_slot: true, id: true, items: true, trip_id: true, user_id: true,
    };
    expect(Object.keys(columns).sort()).toEqual(COLUMNS);
  });
});
