// Thin Deno wiring for plan changes (plan-offline plan, step 7). Same secrets as replan-day.
// SUPABASE_URL and the service role key are injected; GOOGLE_PLACES_API_KEY, GEMINI_API_KEY, GEMINI_PLAN_MODEL and
// REVENUECAT_SECRET_KEY are function secrets. A missing one fails at startup, not on the first request.
import { createClient } from '@supabase/supabase-js';
import airports from '../../../src/data/airports.json' with { type: 'json' };
import { handleAdjustPlan } from './handler.ts';
import { createAdjustPorts } from './ports.ts';

const required = (name: string): string => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing env ${name}`);
  return value;
};

const admin = createClient(required('SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const ports = createAdjustPorts({
  admin,
  fetch,
  airports,
  env: {
    placesApiKey: required('GOOGLE_PLACES_API_KEY'),
    geminiApiKey: required('GEMINI_API_KEY'),
    geminiModel: required('GEMINI_PLAN_MODEL'),
    revenueCatSecretKey: required('REVENUECAT_SECRET_KEY'),
  },
});

Deno.serve(async (req) => {
  const body = await req.json().catch(() => undefined);
  const { status, body: out } = await handleAdjustPlan(
    { method: req.method, authorization: req.headers.get('Authorization'), body },
    ports,
  );
  return Response.json(out, { status });
});
