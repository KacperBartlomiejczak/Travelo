import { extractAppTicket } from '../app-ticket-import';
import { extractTicket } from '../ticket-import';

// jest.setup.ts replaces the wrapper for every other test; this one checks the real thing.
jest.unmock('@/data/app-ticket-import');
jest.mock('@/data/supabase', () => ({ supabase: { marker: 'app-client' } }));
jest.mock('@/data/ticket-import', () => ({ extractTicket: jest.fn(async () => ({ segments: [] })) }));

describe('extractAppTicket', () => {
  it('reads the ticket on the app Supabase client', async () => {
    const request = { mimeType: 'application/pdf' as const, dataBase64: 'JVBERi0=' };
    await extractAppTicket(request);
    expect(extractTicket).toHaveBeenCalledWith(request, { supabase: { marker: 'app-client' } });
  });
});
