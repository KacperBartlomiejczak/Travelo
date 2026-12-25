import {
  TRIP_PRO_PRODUCT_ID,
  TripUnlockSchema,
  UnlockTripErrorSchema,
  UnlockTripRequestSchema,
  UnlockTripResponseSchema,
} from '../trip-unlock';

const tripId = '11111111-1111-4111-8111-111111111111';

describe('UnlockTripRequestSchema', () => {
  it('accepts a trip id', () => {
    expect(UnlockTripRequestSchema.parse({ tripId })).toEqual({ tripId });
  });

  it.each([{}, { tripId: 'not-a-uuid' }])('rejects %j', (input) => {
    expect(UnlockTripRequestSchema.safeParse(input).success).toBe(false);
  });
});

describe('UnlockTripResponseSchema', () => {
  it.each(['unlocked', 'already_unlocked', 'no_purchase'])('accepts %s', (status) => {
    expect(UnlockTripResponseSchema.safeParse({ status }).success).toBe(true);
  });

  it('rejects an unknown status', () => {
    expect(UnlockTripResponseSchema.safeParse({ status: 'boom' }).success).toBe(false);
  });
});

describe('TripUnlockSchema', () => {
  it.each(['2026-12-25T12:00:00Z', '2026-12-25T13:00:00+01:00'])('accepts createdAt %s', (createdAt) => {
    expect(TripUnlockSchema.parse({ tripId, createdAt })).toEqual({ tripId, createdAt });
  });

  it.each([
    { createdAt: '2026-12-25T12:00:00' },
    { createdAt: 'yesterday' },
    { tripId: 'not-a-uuid' },
    { tripId: undefined },
  ])('rejects %j', (patch) => {
    expect(TripUnlockSchema.safeParse({ tripId, createdAt: '2026-12-25T12:00:00Z', ...patch }).success).toBe(false);
  });
});

describe('UnlockTripErrorSchema', () => {
  it.each(['invalid_input', 'unauthorized', 'forbidden', 'upstream_failed'])('accepts %s', (error) => {
    expect(UnlockTripErrorSchema.safeParse({ error }).success).toBe(true);
  });

  it('rejects an unknown code', () => {
    expect(UnlockTripErrorSchema.safeParse({ error: 'pro_required' }).success).toBe(false);
  });
});

describe('TRIP_PRO_PRODUCT_ID', () => {
  it('is the store product of PRO for one trip', () => {
    expect(TRIP_PRO_PRODUCT_ID).toBe('trip_pro');
  });
});
