// Thin Deno wiring for the trip unlock (trip-pro plan, step 2).
// SUPABASE_URL and the service role key are injected; REVENUECAT_SECRET_KEY is a function secret. A missing one fails
// at startup, not on the first request.
import { createClient } from '@supabase/supabase-js';
import { handleUnlockTrip } from './handler.ts';
import { createPorts } from './ports.ts';

const required = (name: string): string => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing env ${name}`);
  return value;
};

const admin = createClient(required('SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const ports = createPorts({
  admin,
  fetch,
  env: {
    revenueCatSecretKey: required('REVENUECAT_SECRET_KEY'),
    // Only the exact value "true" accepts sandbox (test) purchases; unset means they are rejected.
    allowSandbox: Deno.env.get('ALLOW_SANDBOX_PURCHASES') === 'true',
  },
});

Deno.serve(async (req) => {
  const body = await req.json().catch(() => undefined);
  const { status, body: out } = await handleUnlockTrip(
    { method: req.method, authorization: req.headers.get('Authorization'), body },
    ports,
  );
  return Response.json(out, { status });
});
