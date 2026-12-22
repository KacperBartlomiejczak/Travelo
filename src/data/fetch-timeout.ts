/** How long a request may wait for the server (trips-supabase D14). */
export const REQUEST_TIMEOUT_MS = 20_000;

/** The `recommend-places` call waits longer: the server worst case is Places 10 s + Gemini 20 s + photos 5 s (places-legal-navbar D22). */
export const RECOMMEND_PLACES_TIMEOUT_MS = 45_000;

/** `generate-trip-plan` runs Places + Gemini (+ place details) in one request, so it gets the longest wait (ai-trip-plan step 8). */
export const GENERATE_TRIP_PLAN_TIMEOUT_MS = 120_000;

/** `replan-day` waits up to 60 s: the server worst case is RevenueCat 5 s + Places 10 s + Gemini 40 s (day-replan step 12a). */
export const REPLAN_DAY_TIMEOUT_MS = 60_000;

/** `adjust-plan` waits up to 60 s: the server needs up to 53 s (plan-offline step 7). */
export const ADJUST_PLAN_TIMEOUT_MS = 60_000;

/** `extract-ticket` may run a Gemini call on a file up to 5 MB (ticket-import-ai step 5). */
export const EXTRACT_TICKET_TIMEOUT_MS = 45_000;

const RECOMMEND_PLACES_PATH = '/functions/v1/recommend-places';
const EXTRACT_TICKET_PATH = '/functions/v1/extract-ticket';
const GENERATE_TRIP_PLAN_PATH = '/functions/v1/generate-trip-plan';
const REPLAN_DAY_PATH = '/functions/v1/replan-day';
const ADJUST_PLAN_PATH = '/functions/v1/adjust-plan';

/**
 * `fetch` that gives up after `ms`: a request the server never answers (e.g. a captive portal) is aborted, so
 * callers see a network failure instead of waiting forever. The caller's own signal still cancels it.
 */
export function withTimeout(fetchImpl: typeof fetch, ms: number): typeof fetch {
  return (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const limit = url.includes(GENERATE_TRIP_PLAN_PATH)
      ? Math.max(ms, GENERATE_TRIP_PLAN_TIMEOUT_MS)
      : url.includes(REPLAN_DAY_PATH)
        ? Math.max(ms, REPLAN_DAY_TIMEOUT_MS)
        : url.includes(ADJUST_PLAN_PATH)
          ? Math.max(ms, ADJUST_PLAN_TIMEOUT_MS)
          : url.includes(RECOMMEND_PLACES_PATH)
            ? Math.max(ms, RECOMMEND_PLACES_TIMEOUT_MS)
            : url.includes(EXTRACT_TICKET_PATH)
              ? Math.max(ms, EXTRACT_TICKET_TIMEOUT_MS)
              : ms;
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, limit);
    const callerSignal = init?.signal;
    if (callerSignal?.aborted) abort();
    else callerSignal?.addEventListener('abort', abort);
    return fetchImpl(input, { ...init, signal: controller.signal }).finally(() => {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', abort);
    });
  };
}
