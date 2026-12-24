import {
  GeneratedReplanSchema,
  REPLANS_PER_DAY,
  ReplanDayApplyResponseSchema,
  ReplanDayProposeResponseSchema,
  ReplanDayRequestSchema,
} from '../day-replan';

const tripId = '11111111-1111-4111-8111-111111111111';
const draftId = '22222222-2222-4222-8222-222222222222';
const propose = {
  action: 'propose',
  tripId,
  date: '2026-12-10',
  fromSlot: 'afternoon',
  reasons: ['rain'],
  locale: 'pl',
};
const item = {
  placeId: 'abc',
  slot: 'evening',
  reason: 'Dry indoors',
  forPeople: ['owner'],
};

describe('ReplanDayRequestSchema', () => {
  it('parses valid propose and apply', () => {
    expect(ReplanDayRequestSchema.safeParse(propose).success).toBe(true);
    expect(
      ReplanDayRequestSchema.safeParse({
        ...propose,
        reasons: ['other', 'tired'],
        otherText: '  sore feet ',
      }).success,
    ).toBe(true);
    expect(ReplanDayRequestSchema.safeParse({ action: 'apply', tripId, draftId }).success).toBe(true);
    expect(REPLANS_PER_DAY).toBe(5);
  });

  it('trims otherText', () => {
    const r = ReplanDayRequestSchema.parse({
      ...propose,
      reasons: ['other'],
      otherText: '  wet ',
    });
    expect(r.action === 'propose' && r.otherText).toBe('wet');
  });

  it.each([
    ['other without text', { ...propose, reasons: ['other'] }],
    ['other with blank text', { ...propose, reasons: ['other'], otherText: '   ' }],
    ['text over 120', { ...propose, reasons: ['other'], otherText: 'x'.repeat(121) }],
    ['duplicate reasons', { ...propose, reasons: ['rain', 'rain'] }],
    ['empty reasons', { ...propose, reasons: [] }],
    ['otherText without other', { ...propose, otherText: 'hi' }],
    ['missing locale', { ...propose, locale: undefined }],
    ['unsupported locale', { ...propose, locale: 'de' }],
    ['blank otherText without other', { ...propose, otherText: '  ' }],
    ['unknown action', { action: 'delete', tripId, draftId }],
  ])('rejects %s', (_name, input) => {
    expect(ReplanDayRequestSchema.safeParse(input).success).toBe(false);
  });
});

describe('response schemas', () => {
  it('parse valid samples', () => {
    expect(
      ReplanDayProposeResponseSchema.safeParse({
        draftId,
        items: [item],
        places: [
          {
            placeId: 'abc',
            name: 'Museum',
            address: null,
            googleMapsUri: 'https://maps.google.com/?cid=1',
          },
        ],
        remainingToday: 4,
      }).success,
    ).toBe(true);
    expect(
      ReplanDayApplyResponseSchema.safeParse({
        tripId,
        days: [{ date: '2026-12-10', cityIata: 'KRK', items: [item] }],
        model: 'gemini',
        createdAt: '2026-12-09T10:00:00+01:00',
      }).success,
    ).toBe(true);
    expect(
      GeneratedReplanSchema.safeParse({
        items: [{ ...item, forPeople: ['P1'] }],
      }).success,
    ).toBe(true);
    expect(GeneratedReplanSchema.safeParse({ items: [] }).success).toBe(false);
  });
});

describe('ReplanDayRequestSchema locale', () => {
  it('accepts id and rejects de', () => {
    expect(ReplanDayRequestSchema.safeParse({ ...propose, locale: 'id' }).success).toBe(true);
    expect(ReplanDayRequestSchema.safeParse({ ...propose, locale: 'de' }).success).toBe(false);
  });
});
