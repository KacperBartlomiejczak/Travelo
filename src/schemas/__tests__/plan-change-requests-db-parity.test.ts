import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Database } from '@/data/database.types';
import { PlanAdjustReasonSchema, PlanChangeStatusSchema, PlanChangeTargetSchema } from '@/schemas/plan-adjust';

// plan_change_requests / trip_plans.settings parity (plan-offline plan, step 6): checks mirror the Zod enums,
// generated types match the migration. Access rules are tested in supabase/tests/plan_change_requests.sql.

const root = join(__dirname, '../../..');
const migrationsDir = join(root, 'supabase/migrations');
const migrationFile = readdirSync(migrationsDir).find((file) => file.endsWith('_plan_change_requests.sql'));
const code = (migrationFile ? readFileSync(join(migrationsDir, migrationFile), 'utf8') : '').replace(/--.*$/gm, '');
const generatedTypes = readFileSync(join(root, 'src/data/database.types.ts'), 'utf8');
const COLUMNS = ['created_at', 'id', 'reason', 'replaced_place_ids', 'replacement', 'requested_by', 'status', 'target', 'trip_id'];

const listed = (pattern: RegExp) =>
  [...(code.match(pattern)?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();

describe('plan_change_requests database parity', () => {
  it('status check lists exactly the PlanChangeStatusSchema values', () => {
    expect(listed(/check \(status in \(([^)]*)\)/)).toEqual([...PlanChangeStatusSchema.options].sort());
  });

  it('reason check lists exactly the PlanAdjustReasonSchema values', () => {
    expect(listed(/check \(reason in \(([^)]*)\)/)).toEqual([...PlanAdjustReasonSchema.options].sort());
  });

  it('target kind check lists exactly the PlanChangeTargetSchema kinds', () => {
    const kinds = PlanChangeTargetSchema.options.map((option) => option.shape.kind.value);
    expect(listed(/target ->> 'kind', ''\) in \(([^)]*)\)/)).toEqual(kinds.sort());
  });

  it('the generated Row type has the plan_change_requests columns', () => {
    const block = generatedTypes.match(/"plan_change_requests": \{\s*Row: \{([^}]*)\}/)?.[1] ?? '';
    expect([...block.matchAll(/"([a-z_]+)"\??:/g)].map((m) => m[1]).sort()).toEqual(COLUMNS);
    type Row = Database['public']['Tables']['plan_change_requests']['Row'];
    const columns: Record<keyof Row, true> = {
      created_at: true, id: true, reason: true, replaced_place_ids: true, replacement: true, requested_by: true, status: true, target: true, trip_id: true,
    };
    expect(Object.keys(columns).sort()).toEqual(COLUMNS);
  });

  it('the generated trip_plans Row has the nullable settings column', () => {
    const block = generatedTypes.match(/"trip_plans": \{\s*Row: \{([^}]*)\}/)?.[1] ?? '';
    expect(block).toMatch(/"settings": Json \| null/);
    const settings: Database['public']['Tables']['trip_plans']['Row']['settings'] = null;
    expect(settings).toBeNull();
  });

  it('the generated Functions entry has the place proposal functions', () => {
    for (const [name, params] of [
      ['add_place_proposal', ['p_id', 'p_limit', 'p_place_id', 'p_settled', 'p_trip_id', 'p_user_id']],
      ['accept_place_proposal', ['p_limit', 'p_request_id', 'p_settled', 'p_trip_id']],
    ] as const) {
      const args = generatedTypes.match(new RegExp(`"${name}":\\s*\\{ Args: \\{([^}]*)\\}`))?.[1] ?? '';
      expect([...args.matchAll(/"([a-z_]+)":/g)].map((m) => m[1]).sort()).toEqual(params);
    }
  });

  it('the generated Functions entry has accept_plan_change', () => {
    const args = generatedTypes.match(/"accept_plan_change":\s*\{ Args: \{([^}]*)\}/)?.[1] ?? '';
    expect([...args.matchAll(/"([a-z_]+)":/g)].map((m) => m[1]).sort()).toEqual(
      ['p_days', 'p_expected_version', 'p_next_created_at', 'p_request_id', 'p_trip_id'],
    );
  });
});
