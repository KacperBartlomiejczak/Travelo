import { FunctionsFetchError, FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';

import { WeatherErrorSchema, WeatherRequestSchema, WeatherResponseSchema, type WeatherRequest, type WeatherResponse } from '@/schemas';

import type { Database } from './database.types';

/** What the card switches on: the daily limit is spent, no answer, not signed in, or anything else (incl. an invalid answer). */
export type WeatherErrorKind = 'limit_reached' | 'offline' | 'unauthorized' | 'failed';

export class WeatherFetchError extends Error {
  constructor(
    readonly kind: WeatherErrorKind,
    message: string,
  ) {
    super(message);
  }
}

/** The error code the Edge Function put in its body, or null when there is none or it is unreadable. */
async function serverCode(response: Response): Promise<string | null> {
  try {
    const body = WeatherErrorSchema.safeParse(await response.json());
    return body.success ? body.data.error : null;
  } catch {
    return null;
  }
}

/** Asks the `weather` Edge Function (home-weather step 3). */
export async function fetchWeather(request: WeatherRequest, { supabase }: { supabase: SupabaseClient<Database> }): Promise<WeatherResponse> {
  const body = WeatherRequestSchema.safeParse(request);
  if (!body.success) throw new WeatherFetchError('failed', body.error.message);
  const { data, error } = await supabase.functions.invoke('weather', { body: body.data });
  if (error) {
    if (error instanceof FunctionsFetchError) throw new WeatherFetchError('offline', error.message);
    if (error instanceof FunctionsHttpError) {
      const code = await serverCode(error.context);
      if (error.context.status === 429 && code === 'limit_reached') throw new WeatherFetchError('limit_reached', error.message);
      if (error.context.status === 401 || code === 'unauthorized') throw new WeatherFetchError('unauthorized', error.message);
    }
    throw new WeatherFetchError('failed', error.message);
  }
  const response = WeatherResponseSchema.safeParse(data);
  if (!response.success) throw new WeatherFetchError('failed', response.error.message);
  return response.data;
}
