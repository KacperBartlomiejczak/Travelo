import { projectOffset, shouldClose } from '@/components/sheetGesture';

describe('sheetGesture (P31-a momentum projection)', () => {
  it('projects a still release to where it is', () => {
    expect(projectOffset(40, 0)).toBe(40);
  });

  it('projects 1000 dp/s about 499 dp further (UIScrollView normal deceleration)', () => {
    expect(projectOffset(0, 1000)).toBeCloseTo(499, 0);
  });

  it.each([
    [40, 0, false],
    [20, 1000, true],
    [250, 0, true],
    [150, -800, false],
  ])('shouldClose(%p, %p, 400) === %p', (offset, velocity, expected) => {
    expect(shouldClose(offset, velocity, 400)).toBe(expected);
  });
});
