import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MAX_COMPANIONS } from '@/schemas';

// Zod ↔ database parity for editing trip members (prompts/friends-edit/plan.md, step 3): the member limit in SQL is the
// app's MAX_COMPANIONS, the error codes the app maps exist in the migration, and the generated types know both functions.

const root = join(__dirname, '../../..');
const migrationPath = join(root, 'supabase/migrations/20261226120000_trip_member_edit.sql');
const migration = existsSync(migrationPath) ? readFileSync(migrationPath, 'utf8') : '';
const generatedTypes = readFileSync(join(root, 'src/data/database.types.ts'), 'utf8');

describe('Zod ↔ database parity: trip member edit', () => {
  it('has the migration', () => {
    expect(existsSync(migrationPath)).toBe(true);
  });

  it('the SQL member limit equals MAX_COMPANIONS', () => {
    expect(migration).toMatch(new RegExp(`>=\\s*${MAX_COMPANIONS}\\b`));
  });

  it.each(['FI004', 'FI005', '22023'])('the migration raises %s', (code) => {
    expect(migration).toContain(code);
  });

  it('the generated types know both functions with their arguments', () => {
    expect(generatedTypes).toMatch(/"add_trip_member":\s*\{ Args: \{ "member": Json \}; Returns: undefined\s*\}/);
    expect(generatedTypes).toMatch(/"remove_trip_member":\s*\{ Args: \{ "member_id": string,\s*"trip_id": string \}; Returns: undefined\s*\}/);
  });
});
