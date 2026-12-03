import { initialOf } from '../initial-of';

describe('initialOf', () => {
  it('returns the uppercased first letter', () => {
    expect(initialOf('ola')).toBe('O');
  });

  it('ignores leading whitespace', () => {
    expect(initialOf('  marek')).toBe('M');
  });

  it('uppercases Polish letters', () => {
    expect(initialOf('łucja')).toBe('Ł');
  });

  it('keeps a surrogate-pair character whole', () => {
    expect(initialOf('😀 Ann')).toBe('😀');
  });

  it('keeps a single character when uppercasing expands it', () => {
    expect(initialOf('ßen')).toBe('S');
  });

  it('falls back to ? for empty or whitespace-only names', () => {
    expect(initialOf('')).toBe('?');
    expect(initialOf('   ')).toBe('?');
  });
});
