import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { processColor, StyleSheet, Text } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { SpinningBorder } from '@/features/pro/SpinningBorder';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { lightTheme } from '@/theme/theme';
import { aiGradients, brand, tokens } from '@/theme/tokens';

// The Reanimated mock jumps animations to their target; these stand-ins record every call handed to Reanimated, give each
// shared value a life of its own (the stock mock makes a new one on every render) and evaluate the animated style when it is
// read, like the UI thread does on a device.
type Config = { duration?: number; easing?: unknown };
const mockTimings: { to: number; config?: Config }[] = [];
const mockRepeats: { times?: number; reverse?: boolean }[] = [];
const mockCancels: unknown[] = [];
// Every value the turn is given, in order (the stand-in below logs each assignment to `value`).
const mockAssigned: number[] = [];
// What the timing hands back as the value of the shared value (the target, unless a test wants a point in the turn).
let mockTimingValue: number | null = null;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (to: number, config?: Config) => {
    mockTimings.push({ to, config });
    return mockTimingValue ?? to;
  },
  withRepeat: (animation: number, times?: number, reverse?: boolean) => {
    mockRepeats.push({ times, reverse });
    return animation;
  },
  cancelAnimation: (value: unknown) => {
    mockCancels.push(value);
  },
  useSharedValue: (init: number) => {
    const { useRef } = jest.requireActual<typeof import('react')>('react');
    const shared = useRef<{ current: number; value: number; get: () => number; set: (next: number) => void } | null>(null);
    shared.current ??= {
      current: init,
      get value() {
        return this.current;
      },
      set value(next: number) {
        mockAssigned.push(next);
        this.current = next;
      },
      get() {
        return this.current;
      },
      set(next: number) {
        this.current = next;
      },
    };
    return shared.current;
  },
  useAnimatedStyle: (updater: () => Record<string, unknown>) => {
    const live = {};
    for (const key of Object.keys(updater())) Object.defineProperty(live, key, { enumerable: true, get: () => updater()[key] });
    return live;
  },
}));
let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));
jest.mock('@/hooks/useReduceMotion');
const mockReduceMotion = jest.mocked(useReduceMotion);

const hidden = { includeHiddenElements: true };
const RADIUS = 16;
const SURFACE = '#ABCDEF';
const { borderTurn } = tokens.motion.paywall;
// The turn only: the colours and the dimming ease over `fast` through their own timings.
const turnTimings = () => mockTimings.filter((timing) => timing.config?.duration === borderTurn);
const flat = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
const rotation = () => {
  const transform = flat(screen.getByTestId('spinning-border-spinner', hidden)).transform as Record<string, string>[] | undefined;
  return transform?.find((entry) => 'rotate' in entry)?.rotate;
};
const element = (turning: boolean, emphasized?: boolean) => (
  <SpinningBorder turning={turning} emphasized={emphasized} radius={RADIUS} surface={SURFACE}>
    <Text>card</Text>
  </SpinningBorder>
);

beforeEach(() => {
  mockScheme = 'light';
  mockAssigned.length = 0;
  mockTimings.length = 0;
  mockRepeats.length = 0;
  mockCancels.length = 0;
  mockAssigned.length = 0;
  mockTimingValue = null;
  mockReduceMotion.mockReturnValue(false);
});

describe('SpinningBorder: the frame', () => {
  it('draws a 2 dp border: the rounded frame clips, the surface sits inside it, the content is readable', async () => {
    await render(element(false));
    expect(flat(screen.getByTestId('spinning-border'))).toMatchObject({ borderRadius: RADIUS, overflow: 'hidden', padding: 2 });
    expect(flat(screen.getByTestId('spinning-border-surface'))).toMatchObject({ backgroundColor: SURFACE, borderRadius: RADIUS - 2 });
    expect(screen.getByText('card')).toBeOnTheScreen();
  });

  it('is a brand-green gradient from the brand tokens, not the AI gradient: forest, pine, emerald, mint in light', async () => {
    await render(element(false));
    const { colors } = screen.getByTestId('spinning-border-gradient', hidden).props as { colors: number[] };
    const brandColors = [brand.forest, brand.pine, brand.emerald, brand.mint].map((color) => processColor(color));
    expect(colors).toEqual(brandColors);
    // Brand emerald is also the AI gradient's first stop, so only the AI gradient's own turquoise and violet prove it is not that one.
    const aiOnly = aiGradients.signature.colors.filter((color) => !(Object.values(brand) as string[]).includes(color));
    expect(aiOnly.length).toBeGreaterThan(0);
    for (const color of aiOnly) expect(colors).not.toContain(processColor(color));
  });

  it('has one highlight: a ramp from a dark pine tail to a bright mint end, never the same colours back again (no second highlight, no seam)', async () => {
    await render(element(false));
    const { colors, locations } = screen.getByTestId('spinning-border-gradient', hidden).props as { colors: number[]; locations: number[] };
    expect(new Set(colors).size).toBe(colors.length);
    expect(colors.at(-1)).toBe(processColor(brand.mint));
    expect(locations).toHaveLength(colors.length);
    expect(locations[0]).toBe(0);
    expect(locations.at(-1)).toBe(1);
    expect([...locations].sort((a, b) => a - b)).toEqual(locations);
  });

  it('in dark it starts at pine, the lighter brand greens, so the tail does not vanish into the surface', async () => {
    mockScheme = 'dark';
    await render(element(false));
    const { colors } = screen.getByTestId('spinning-border-gradient', hidden).props as { colors: number[] };
    expect(colors).toEqual([brand.pine, brand.emerald, brand.mint].map((color) => processColor(color)));
    expect(colors).not.toContain(processColor(brand.forest));
  });

  it('sits on the neutral border colour, which the gradient shows through while it is dimmed', async () => {
    await render(element(false));
    expect(flat(screen.getByTestId('spinning-border'))).toMatchObject({ backgroundColor: lightTheme.border });
  });

  it('turns a square that covers the card whatever its size: side at least the diagonal, centred', async () => {
    await render(element(false));
    await fireEvent(screen.getByTestId('spinning-border'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 100 } } });
    const spinner = flat(screen.getByTestId('spinning-border-spinner', hidden));
    const diagonal = Math.hypot(200, 100);
    expect(spinner.width).toBe(spinner.height);
    expect(spinner.width as number).toBeGreaterThanOrEqual(diagonal);
    expect(spinner.width as number).toBeLessThan(diagonal + 2);
    expect(spinner.position).toBe('absolute');
    expect(spinner.left as number).toBeCloseTo((200 - (spinner.width as number)) / 2, 0);
    expect(spinner.top as number).toBeCloseTo((100 - (spinner.height as number)) / 2, 0);
  });

  it('is decorative: hidden from screen readers and takes no touches', async () => {
    await render(element(true));
    expect(screen.queryByTestId('spinning-border-spinner')).toBeNull();
    const spinner = screen.getByTestId('spinning-border-spinner', hidden);
    expect(spinner.props['aria-hidden']).toBe(true);
    expect(spinner.props.pointerEvents).toBe('none');
  });
});

describe('SpinningBorder: motion allowed', () => {
  it('does not turn before it is told the panel has arrived', async () => {
    await render(element(false));
    await act(async () => {});
    expect(mockRepeats).toHaveLength(0);
    expect(turnTimings()).toHaveLength(0);
    expect(rotation()).toBe('0deg');
  });

  it('turns for ever, one turn per motion.paywall.borderTurn, linear, once it is told so', async () => {
    const view = await render(element(false));
    await view.rerender(element(true));
    expect(turnTimings()).toHaveLength(1);
    expect(turnTimings()[0]!.to).toBe(1);
    expect(turnTimings()[0]!.config?.duration).toBe(borderTurn);
    expect(turnTimings()[0]!.config?.easing).toBe(Easing.linear);
    expect(mockRepeats).toHaveLength(1);
    expect(mockRepeats[0]!.times).toBe(-1);
    expect(mockRepeats[0]!.reverse).toBeFalsy();
  });

  it('sets the turn to 0 before it starts, so a restart after a stop midway never begins at the old angle', async () => {
    const view = await render(element(true));
    await view.rerender(element(false));
    await view.rerender(element(true));
    // Per start: the reset, then the loop's value.
    expect(mockAssigned).toEqual([0, 1, 0, 1]);
  });

  it('is fully bright when emphasized, and dims to restOpacity over fast with easeOutStrong when not, still turning', async () => {
    const bezier = jest.spyOn(Easing, 'bezier');
    const view = await render(element(true, true));
    expect(flat(screen.getByTestId('spinning-border-spinner', hidden)).opacity).toBe(1);
    mockTimings.length = 0;
    await view.rerender(element(true, false));
    expect(flat(screen.getByTestId('spinning-border-spinner', hidden)).opacity).toBe(tokens.components.paywall.restOpacity);
    const dimming = mockTimings.filter((timing) => timing.to === tokens.components.paywall.restOpacity);
    expect(dimming.length).toBeGreaterThan(0);
    expect(dimming[0]!.config?.duration).toBe(tokens.motion.duration.fast);
    expect(bezier.mock.results.map((result) => result.value)).toContain(dimming[0]!.config?.easing);
    expect(mockRepeats).toHaveLength(1);
    jest.restoreAllMocks();
  });

  it('turns from the first render when it is already told so', async () => {
    await render(element(true));
    expect(mockRepeats).toHaveLength(1);
  });

  it('turns clockwise: the rotation grows with the progress of the turn, a whole turn being 360 degrees', async () => {
    mockTimingValue = 0.25;
    await render(element(true));
    expect(rotation()).toBe('90deg');
  });

  it('stops when told to, and does not start again by itself', async () => {
    const view = await render(element(true));
    expect(mockCancels).toHaveLength(0);
    await view.rerender(element(false));
    expect(mockCancels.length).toBeGreaterThan(0);
    await act(async () => {});
    expect(mockRepeats).toHaveLength(1);
  });

  it('starts again when told so again', async () => {
    const view = await render(element(true));
    await view.rerender(element(false));
    await view.rerender(element(true));
    expect(mockRepeats).toHaveLength(2);
  });

  it('stops when it goes away', async () => {
    const view = await render(element(true));
    await view.unmount();
    expect(mockCancels.length).toBeGreaterThan(0);
  });
});

describe('SpinningBorder: reduced motion', () => {
  it.each([[true], [null]])('is a still gradient border, however told, when reduce motion is %s (null: not known yet)', async (reduce) => {
    mockReduceMotion.mockReturnValue(reduce);
    const view = await render(element(false));
    await view.rerender(element(true));
    await act(async () => {});
    expect(mockRepeats).toHaveLength(0);
    expect(mockTimings).toHaveLength(0);
    expect(rotation()).toBe('0deg');
    expect(screen.getByTestId('spinning-border-gradient', hidden)).toBeTruthy();
  });

  it('starts turning once the answer turns out to be "no reduced motion"', async () => {
    mockReduceMotion.mockReturnValue(null);
    const view = await render(element(true));
    expect(mockRepeats).toHaveLength(0);
    mockReduceMotion.mockReturnValue(false);
    await view.rerender(element(true));
    expect(mockRepeats).toHaveLength(1);
  });

  it('stops when the system starts asking to reduce motion', async () => {
    const view = await render(element(true));
    mockReduceMotion.mockReturnValue(true);
    await view.rerender(element(true));
    expect(mockCancels.length).toBeGreaterThan(0);
    expect(mockRepeats).toHaveLength(1);
  });
});
