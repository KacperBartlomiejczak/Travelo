import { supabase } from './supabase';
import { fetchWeather } from './weather';

import type { WeatherRequest } from '@/schemas';

/** `fetchWeather` on the app's Supabase client. */
export const fetchAppWeather = (request: WeatherRequest) => fetchWeather(request, { supabase });
