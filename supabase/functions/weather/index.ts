// Thin Deno wiring for the destination weather (home-weather plan, step 2).
// SUPABASE_URL and the service role key are injected; GOOGLE_PLACES_API_KEY is a function secret (the same Google
// project serves the Weather API). A missing one fails at startup, not on the first request.
import { createClient } from '@supabase/supabase-js';
import airports from '../../../src/data/airports.json' with { type: 'json' };
import { handleWeather } from './handler.ts';
import { createPorts } from './ports.ts';

const required = (name: string): string => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing env ${name}`);
  return value;
};

const admin = createClient(required('SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const ports = createPorts({ admin, fetch, airports, env: { placesApiKey: required('GOOGLE_PLACES_API_KEY') } });

Deno.serve(async (req) => {
  const body = await req.json().catch(() => undefined);
  const { status, body: out } = await handleWeather(
    { method: req.method, authorization: req.headers.get('Authorization'), body },
    ports,
  );
  return Response.json(out, { status });
});
