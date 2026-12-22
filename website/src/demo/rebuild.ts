// State machine of the "Rebuild the rest of today" demo.
export const REASON_IDS = ['rain', 'heat', 'closed', 'tired'] as const;
export type ReasonId = (typeof REASON_IDS)[number];
export type Step = 'form' | 'thinking' | 'preview' | 'done';
export const THINK_MS = 1400;

export type State = { step: Step; reasons: Record<ReasonId, boolean>; asked: ReasonId | null };
export type Event =
  | { type: 'toggle'; reason: ReasonId }
  | { type: 'ask' }
  | { type: 'thought' }
  | { type: 'replace' }
  | { type: 'keep' }
  | { type: 'reset' };

export const INITIAL: State = { step: 'form', reasons: { rain: true, heat: false, closed: false, tired: false }, asked: null };

// An event that does not fit the current step returns the same state object
export function reduce(s: State, e: Event): State {
  switch (e.type) {
    case 'toggle':
      if (s.step === 'thinking') return s;
      return { step: 'form', reasons: { ...s.reasons, [e.reason]: !s.reasons[e.reason] }, asked: null };
    case 'ask': {
      const asked = REASON_IDS.find((r) => s.reasons[r]);
      return s.step === 'form' && asked ? { ...s, step: 'thinking', asked } : s;
    }
    case 'thought':
      return s.step === 'thinking' ? { ...s, step: 'preview' } : s;
    case 'replace':
      return s.step === 'preview' ? { ...s, step: 'done' } : s;
    case 'keep':
      return s.step === 'preview' ? { ...s, step: 'form' } : s;
    case 'reset':
      return INITIAL;
  }
}

// Documented Google Maps URL: https://developers.google.com/maps/documentation/urls/get-started#search-action
export const mapsUrl = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
