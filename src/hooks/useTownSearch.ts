import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { searchAppTowns } from '@/data/app-town-search';
import { TripPlanCallError } from '@/data/trip-plan';
import { useIsOffline } from '@/providers/BudgetSync';
import { TownSearchRequestSchema, type Locale } from '@/schemas';

export const TOWN_SEARCH_DELAY_MS = 400;
const MEMORY_MS = 5 * 60_000;

type Params = { tripId: string; text: string; locale: Locale; enabled: boolean };

/**
 * Town autocomplete for the AI plan form: one request 400 ms after the last change, answers kept in memory for
 * 5 minutes (each search counts toward the daily limit; Google terms forbid storing them), never retried by itself.
 */
export function useTownSearch({ tripId, text, locale, enabled }: Params) {
  const offline = useIsOffline();
  const parsed = TownSearchRequestSchema.shape.query.safeParse(text);
  const query = parsed.success ? parsed.data : null;
  const [debounced, setDebounced] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), TOWN_SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const searchable = enabled && query !== null;
  // Keyed on the current text, so an answer in memory shows at once and a late one for older text never does.
  const result = useQuery({
    queryKey: ['town-search', tripId, locale, query] as const,
    queryFn: () => searchAppTowns({ tripId, query: query ?? '', locale }),
    // Asks only while there is neither an answer nor a failure: a failure waits for retry(), an answer is not re-asked (daily limit).
    enabled: (q) => searchable && !offline && debounced === query && q.state.status === 'pending',
    networkMode: 'always',
    retry: false,
    gcTime: MEMORY_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const failure = result.error instanceof TripPlanCallError ? result.error.kind : 'failed';
  const status = !searchable
    ? 'idle'
    : offline
      ? 'offline'
      : result.isFetching
        ? 'loading'
        : result.data
          ? result.data.length > 0
            ? 'results'
            : 'empty'
          : result.isError
            ? failure === 'limit_reached'
              ? 'limit'
              : failure === 'pro_required'
                ? 'pro_required'
                : failure === 'offline'
                  ? 'offline'
                  : 'error'
            : 'loading';

  return {
    status,
    towns: status === 'results' ? (result.data ?? []) : [],
    retry: () => {
      if (searchable && !offline && result.isError) void result.refetch();
    },
  } as const;
}
