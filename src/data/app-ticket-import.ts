import { supabase } from './supabase';
import { extractTicket } from './ticket-import';

import type { ExtractTicketRequest } from '@/schemas';

/** Reads one ticket through the `extract-ticket` Edge Function on the app's Supabase client. */
export const extractAppTicket = (request: ExtractTicketRequest) => extractTicket(request, { supabase });
