import * as Haptics from 'expo-haptics';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { processColor, StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { ProWelcome } from '@/features/pro/ProWelcome';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

let mockScheme = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 47, left: 0, right: 0, bottom: 34 }),
}));

// The Reanimated mock jumps animations to their target; these stand-ins record each timing (and the delay wrapping it), give every
// shared value a life of its own and evaluate animated styles when they are read, like the UI thread does on a device.
// `atStart`: every timing leaves its value at 0, so the styles show where each animation starts. `flight`: where the lap is.
type Config = { duration?: number; easing?: unknown };
const mockTimings: { to: number; config?: Config; delay?: number }[] = [];
let mockCancels = 0;
let mockAtStart = false;
let mockFlight: number | null = null;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (to: number, config?: Config) => {
    mockTimings.push({ to, config });
    if (config?.duration === jest.requireActual('@/theme/tokens').motion.proWelcome.flight && mockFlight !== null) return mockFlight;
    return mockAtStart ? 0 : to;
  },
  withDelay: (delay: number, animation: unknown) => {
    mockTimings[mockTimings.length - 1]!.delay = delay; // the wrapped withTiming is evaluated just before
    return animation;
  },
  cancelAnimation: () => {
    mockCancels += 1;
  },
  useSharedValue: (init: number) => {
    const { useRef } = jest.requireActual<typeof import('react')>('react');
    const shared = useRef<{ value: number; get: () => number; set: (next: number) => void } | null>(null);
    shared.current ??= {
      value: init,
      get() {
        return this.value;
      },
      set(next: number) {
        this.value = next;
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
jest.mock('@/hooks/useReduceMotion');
const mockReduceMotion = jest.mocked(useReduceMotion);

// The two welcomes of Travelo PRO: after a subscription and after PRO for one trip (trip-pro step 6b). Same look and entrance as
// the old route; step 6c changes the motion, so only its current values are pinned here.
const COPY = {
  subscription: {
    pl: { title: 'Witaj w Travelo PRO', body: 'Dziękujemy, że wspierasz Travelo. Twoja subskrypcja jest już aktywna.', done: 'Super!' },
    en: { title: 'Welcome to Travelo PRO', body: 'Thanks for supporting Travelo. Your subscription is now active.', done: 'Great!' },
  },
  trip: {
    pl: { title: 'PRO odblokowane', body: 'Funkcje PRO działają już w tej podróży.', done: 'Gotowe' },
    en: { title: 'PRO unlocked', body: 'PRO features now work in this trip.', done: 'Done' },
  },
} as const;
const KINDS = ['subscription', 'trip'] as const;

async function setup(kind: 'trip' | 'subscription' = 'subscription') {
  const onDone = jest.fn();
  await render(<ProWelcome kind={kind} onDone={onDone} />);
  return { onDone };
}
const hidden = { includeHiddenElements: true };
const { motion } = tokens;
const at = motion.proWelcome;
const R = (128 - tokens.iconography.strokeWidth) / 2; // the ring's radius, which the plane rides
const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style) as Record<string, unknown>;
const transformOf = (testID: string) => (flat(testID).transform ?? []) as Record<string, number | string>[];
const translate = (testID: string, axis: 'translateX' | 'translateY') => transformOf(testID).find((entry) => axis in entry)?.[axis] as number;
const rotate = (testID: string) => transformOf(testID).find((entry) => 'rotate' in entry)?.rotate;
// Opacity and how far a rising part still has to travel (0 = in place).
const rising = (testID: string) => ({ opacity: flat(testID).opacity, translateY: translate(testID, 'translateY') });
const withDelayOf = (delay: number) => mockTimings.filter((timing) => timing.delay === delay);

beforeEach(async () => {
  mockScheme = 'light';
  mockTimings.length = 0;
  mockCancels = 0;
  mockAtStart = false;
  mockFlight = null;
  mockReduceMotion.mockReturnValue(false);
  await i18n.changeLanguage('pl');
});

describe('ProWelcome', () => {
  it.each(KINDS)('%s: shows the title as a header, the body and the button (PL), on the canvas', async (kind) => {
    await setup(kind);
    const copy = COPY[kind].pl;
    expect(screen.getByRole('header', { name: copy.title })).toBeTruthy();
    expect(screen.getByText(copy.body)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.done })).toBeEnabled();
    expect(screen.getByTestId('pro-welcome-screen')).toHaveStyle({ backgroundColor: lightTheme.background });
  });

  it.each(KINDS)('%s: speaks English on an English phone', async (kind) => {
    await i18n.changeLanguage('en');
    await setup(kind);
    const copy = COPY[kind].en;
    expect(screen.getByRole('header', { name: copy.title })).toBeTruthy();
    expect(screen.getByText(copy.body)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.done })).toBeTruthy();
  });

  it.each(KINDS)('%s: the subscription says nothing about a trip, the trip one says so', async (kind) => {
    await setup(kind);
    const trip = screen.queryByText(/w tej podróży/);
    if (kind === 'trip') expect(trip).toBeTruthy();
    else expect(trip).toBeNull();
  });

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('%s: Alpine look, PRO art in solid brand green (D8)', async (mode, theme) => {
    mockScheme = mode;
    await setup();
    expect(screen.getByTestId('pro-welcome-screen')).toHaveStyle({ backgroundColor: theme.background });
    expect(screen.getByTestId('pro-welcome-disk', hidden)).toHaveStyle({ backgroundColor: theme.primary });
    expect(screen.getByRole('header', { name: 'Witaj w Travelo PRO' })).toHaveStyle({ ...tokens.typography.scale.display, color: theme.textPrimary });
    expect(screen.getByText(/Dziękujemy/)).toHaveStyle({ ...tokens.typography.scale.bodyLarge, color: theme.textSecondary });
  });

  it.each(KINDS)('%s: the button calls onDone once and does not navigate', async (kind) => {
    const { onDone } = await setup(kind);
    await fireEvent.press(screen.getByRole('button', { name: COPY[kind].pl.done }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('hides the art from screen readers', async () => {
    await setup();
    expect(screen.queryByTestId('pro-welcome-art')).toBeNull();
    expect(screen.getByTestId('pro-welcome-art', hidden).props['aria-hidden']).toBe(true);
  });

  it('fills the scroll area, so the art is centred and the button sits at the bottom', async () => {
    await setup();
    expect(StyleSheet.flatten(screen.getByTestId('pro-welcome-column').props.style)).toMatchObject({ flexGrow: 1 });
  });

  it('scrolls when the text is huge', async () => {
    await setup();
    expect(screen.getByTestId('pro-welcome-content').type).toBe('RCTScrollView');
  });
});

// Trip-pro D6, step 6c. A plane flies one lap round a 128 dp circle and draws the ring behind it (one progress value); the disk fills as
// the plane lands as the small badge; the crown draws itself with a haptic; rays burst; title, text and button rise.
describe('ProWelcome: the choreography', () => {
  const pass = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
  const notify = () => jest.mocked(Haptics.notificationAsync);

  beforeEach(() => {
    jest.useFakeTimers();
    notify().mockClear();
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('takes its timings from motion.proWelcome', () => {
    expect(at).toEqual({ flight: 700, fillAt: 620, crownAt: 760, raysAt: 960, titleAt: 900, bodyAt: 960, buttonAt: 1000, rise: { title: 12, body: 8, button: 6 } });
  });

  it('runs the timeline: one flight at t0 (easeInOut), disk, crown, rays, title, body and button on their marks', async () => {
    const bezier = jest.spyOn(Easing, 'bezier');
    await setup();
    const easeOf = (curve: readonly number[]) => bezier.mock.results[bezier.mock.calls.findIndex((call) => call.join() === curve.join())]!.value;
    const { standard, emphasis } = motion.duration;
    const flights = mockTimings.filter((timing) => timing.config?.duration === at.flight);
    expect(flights).toHaveLength(1); // ring and plane share this ONE progress value
    expect(flights[0]).toMatchObject({ to: 1, config: { easing: easeOf(motion.easing.easeInOut) } });
    expect(flights[0]!.delay).toBeUndefined();
    const reveal = { to: 1, config: { duration: standard, easing: easeOf(motion.easing.easeOutStrong) } };
    expect(withDelayOf(at.fillAt)).toEqual([{ ...reveal, delay: at.fillAt }]);
    expect(withDelayOf(at.crownAt)).toEqual([{ to: 1, config: { duration: emphasis, easing: easeOf(motion.easing.easeOutStrong) }, delay: at.crownAt }]);
    expect(withDelayOf(at.raysAt)).toContainEqual({ ...reveal, delay: at.raysAt });
    expect(withDelayOf(at.bodyAt)).toContainEqual({ ...reveal, delay: at.bodyAt }); // rays and body share a mark
    expect(withDelayOf(at.titleAt)).toEqual([{ ...reveal, delay: at.titleAt }]);
    expect(withDelayOf(at.buttonAt)).toEqual([{ ...reveal, delay: at.buttonAt }]);
    // One timing per value: flight, fill, crown, rays, title, body, button (the root fade is for reduced motion only).
    expect(mockTimings).toHaveLength(7);
  });

  it('starts hidden: the disk clear at enterScale, the plane at the lower right pointing along the clockwise path, the rest waiting below', async () => {
    mockAtStart = true;
    await setup();
    expect(flat('pro-welcome-disk')).toMatchObject({ opacity: 0, transform: [{ scale: motion.enterScale }] });
    expect(flat('pro-welcome-badge').opacity).toBe(0);
    expect(translate('pro-welcome-plane', 'translateX')).toBeCloseTo(R * Math.SQRT1_2, 5);
    expect(translate('pro-welcome-plane', 'translateY')).toBeCloseTo(R * Math.SQRT1_2, 5);
    expect(rotate('pro-welcome-plane')).toBe('180deg');
    expect(rising('pro-welcome-title')).toEqual({ opacity: 0, translateY: at.rise.title });
    expect(rising('pro-welcome-body')).toEqual({ opacity: 0, translateY: at.rise.body });
    expect(rising('pro-welcome-action')).toEqual({ opacity: 0, translateY: at.rise.button });
    expect(flat('pro-welcome-rays').opacity).toBe(0);
  });

  it('ends in the final picture: disk and badge in place, the plane back at the lower right and upright, text in place, rays gone', async () => {
    await setup();
    expect(flat('pro-welcome-disk')).toMatchObject({ opacity: 1, transform: [{ scale: 1 }] });
    expect(flat('pro-welcome-badge').opacity).toBe(1);
    expect(translate('pro-welcome-plane', 'translateX')).toBeCloseTo(R * Math.SQRT1_2, 5);
    expect(translate('pro-welcome-plane', 'translateY')).toBeCloseTo(R * Math.SQRT1_2, 5);
    expect(rotate('pro-welcome-plane')).toBe('720deg'); // two turns of the compass = upright, like the crown tile's badge
    for (const part of ['pro-welcome-title', 'pro-welcome-body', 'pro-welcome-action']) expect(rising(part)).toEqual({ opacity: 1, translateY: 0 });
    expect(flat('pro-welcome-rays').opacity).toBe(0);
  });

  it.each([
    [0.25, -R * Math.SQRT1_2, R * Math.SQRT1_2, '270deg'], // lower left: clockwise from the lower right, over the bottom
    [0.5, -R * Math.SQRT1_2, -R * Math.SQRT1_2, '360deg'], // upper left
    [0.75, R * Math.SQRT1_2, -R * Math.SQRT1_2, '450deg'], // upper right
  ])('flies clockwise with its nose along the path: at %s of the lap it is at (%d, %d) turned %s', async (progress, x, y, turned) => {
    mockFlight = progress;
    await setup();
    expect(translate('pro-welcome-plane', 'translateX')).toBeCloseTo(x, 5);
    expect(translate('pro-welcome-plane', 'translateY')).toBeCloseTo(y, 5);
    expect(rotate('pro-welcome-plane')).toBe(turned);
  });

  it('turns the plane upright only in the last stretch, so it lands as the badge', async () => {
    mockFlight = 0.925; // half way through the landing: 135 + 333 + 45 + 90
    await setup();
    expect(parseFloat(String(rotate('pro-welcome-plane')))).toBeCloseTo(603, 5);
  });

  it('draws a brand-green ring and a crown in onPrimary, six rays, no AI colours', async () => {
    await setup();
    const [ring] = screen.container.queryAll((node) => node.type === 'RNSVGCircle');
    expect(ring?.props.stroke).toEqual({ type: 0, payload: processColor(lightTheme.primary) });
    // The plane (a lucide icon) is a path too, in primary; the crown is its outline and its base line, in onPrimary.
    const crown = screen.container.queryAll((node) => node.type === 'RNSVGPath' && node.props.stroke?.payload === processColor(lightTheme.onPrimary));
    expect(crown).toHaveLength(2);
    const rays = screen.container.queryAll((node) => node.type === 'RNSVGLine');
    expect(rays).toHaveLength(6);
    for (const ray of rays) expect(ray.props.stroke).toEqual({ type: 0, payload: processColor(lightTheme.primary) });
  });

  it('is the same in dark, with the dark theme\'s greens', async () => {
    mockScheme = 'dark';
    await setup();
    const [ring] = screen.container.queryAll((node) => node.type === 'RNSVGCircle');
    expect(ring?.props.stroke).toEqual({ type: 0, payload: processColor(darkTheme.primary) });
    expect(screen.container.queryAll((node) => node.type === 'RNSVGPath' && node.props.stroke?.payload === processColor(darkTheme.onPrimary))).toHaveLength(2);
  });

  it('gives the success haptic once, when the crown starts drawing, not at mount', async () => {
    await setup();
    expect(notify()).not.toHaveBeenCalled();
    await pass(at.crownAt - 1);
    expect(notify()).not.toHaveBeenCalled();
    await pass(1);
    expect(notify()).toHaveBeenCalledTimes(1);
    expect(notify()).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
    await pass(5000);
    expect(notify()).toHaveBeenCalledTimes(1);
  });

  // The paywall keeps the welcome mounted while its panel slides out; a closed welcome must not buzz.
  it('gives no haptic when it is hidden before the crown moment, nor later', async () => {
    const view = await render(<ProWelcome kind="trip" onDone={() => {}} visible />);
    await pass(at.crownAt - 100);
    await view.rerender(<ProWelcome kind="trip" onDone={() => {}} visible={false} />);
    await pass(5000);
    expect(notify()).not.toHaveBeenCalled();
  });

  it.each([[false], [true]])('a welcome that mounts hidden never buzzes (reduced motion: %s)', async (reduce) => {
    mockReduceMotion.mockReturnValue(reduce);
    await render(<ProWelcome kind="trip" onDone={() => {}} visible={false} />);
    await pass(5000);
    expect(notify()).not.toHaveBeenCalled();
  });

  it('is visible by default: the haptic still comes without the prop', async () => {
    await setup();
    await pass(at.crownAt);
    expect(notify()).toHaveBeenCalledTimes(1);
  });

  it('lets the button be pressed from the first frame, even while it is still clear', async () => {
    mockAtStart = true;
    const { onDone } = await setup();
    expect(screen.getByTestId('pro-welcome-action', hidden).props.pointerEvents).not.toBe('none');
    await fireEvent.press(screen.getByRole('button', { name: 'Super!' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('closing midway cancels every animation and the haptic timer', async () => {
    await setup();
    mockCancels = 0;
    await screen.unmount();
    expect(mockCancels).toBeGreaterThanOrEqual(8); // flight, fill, crown, rays, title, body, button, root fade
    await pass(at.crownAt * 2);
    expect(notify()).not.toHaveBeenCalled();
  });

  it('hides the art from screen readers and does not announce by itself (the paywall announces the title once)', async () => {
    await setup();
    expect(screen.getByTestId('pro-welcome-art', hidden).props['aria-hidden']).toBe(true);
    expect(screen.queryByTestId('pro-welcome-art')).toBeNull();
  });

  describe.each([[true], [null]])('with reduce motion (%s; null: not known yet)', (reduce) => {
    beforeEach(() => mockReduceMotion.mockReturnValue(reduce));

    it('shows the final picture at once, with only a fade of at most reducedMaxDuration', async () => {
      mockAtStart = true; // anything still animating would stay at its start
      await setup();
      expect(mockTimings).toHaveLength(1);
      expect(mockTimings[0]!.delay).toBeUndefined();
      expect(mockTimings[0]!.config?.duration).toBeLessThanOrEqual(motion.reducedMaxDuration);
      expect(flat('pro-welcome-disk')).toMatchObject({ opacity: 1, transform: [{ scale: 1 }] });
      expect(rotate('pro-welcome-plane')).toBe('720deg');
      for (const part of ['pro-welcome-title', 'pro-welcome-body', 'pro-welcome-action']) expect(rising(part)).toEqual({ opacity: 1, translateY: 0 });
      expect(flat('pro-welcome-screen').opacity).toBe(0); // start of the fade
    });

    it('gives the haptic at once, and not again later', async () => {
      await setup();
      expect(notify()).toHaveBeenCalledTimes(1);
      await pass(5000);
      expect(notify()).toHaveBeenCalledTimes(1);
    });
  });

  it('decides once at mount: reduce motion answering false later does not start the sequence', async () => {
    mockReduceMotion.mockReturnValue(null);
    const view = await render(<ProWelcome kind="trip" onDone={() => {}} />);
    mockReduceMotion.mockReturnValue(false);
    await view.rerender(<ProWelcome kind="trip" onDone={() => {}} />);
    expect(mockTimings.length).toBeGreaterThan(0);
    for (const { config, delay } of mockTimings) {
      expect(delay).toBeUndefined();
      expect(config?.duration).toBeLessThanOrEqual(motion.reducedMaxDuration);
    }
  });
});
