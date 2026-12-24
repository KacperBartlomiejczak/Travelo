import { supabase } from './supabase';
import { searchTowns } from './town-search';

import type { TownSearchRequest } from '@/schemas';

/** `searchTowns` on the app's Supabase client. */
export const searchAppTowns = (request: TownSearchRequest) => searchTowns(supabase, request);
