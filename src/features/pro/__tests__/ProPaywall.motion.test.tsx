import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Dimensions, StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fetchAppTripUnlocked } from '@/data/app-trip-unlock';
import { ProPaywall } from '@/features/pro/ProPaywall';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import i18n from '@/i18n';
import { purchasesMock } from '@/test/mock-purchases';
import { lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

// The Reanimated mock finishes every animation at once and renders styles only once. These stand-ins record each timing
// (and who asked for a delay, a repeat, a cancel), let a test hold back the end of a timing, give every shared value a life
// of its own and evaluate the animated style when it is read, like the UI thread does on a device.
type Config = { duration?: number; easing?: unknown };
type Done = ((finished?: boolean) => void) | undefined;
const mockTimings: { to: number; config?: Config; done: Done }[] = [];
const mockDelays: number[] = [];
// `timing`: the timing the repeat wraps, to tell the border's turn from the skeleton cards' shimmer.
const mockRepeats: { times?: number; timing?: { to: number; config?: Config } }[] = [];
let mockCancels = 0;
// `hold`: the end of a timing is not reported until the test says so. `atStart`: a timing leaves its value where it was (0).
let mockHold = false;
let mockAtStart = false;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (to: number, config?: Config, done?: Done) => {
    mockTimings.push({ to, config, done });
    if (!mockHold) done?.(true);
    return mockAtStart ? 0 : to;
  },
  withDelay: (delay: number, animation: unknown) => {
    mockDelays.push(delay);
    return animation;
  },
  withRepeat: (animation: number, times?: number) => {
    mockRepeats.push({ times, timing: mockTimings[mockTimings.length - 1] });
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

jest.mock('@/providers/BudgetSync', () => ({ useIsOffline: () => false }));
jest.mock('@/providers/Purchases', () => ({ useIsPro: () => false, useProStatus: () => false, useIsProIdentityConfirmed: () => true }));

const { enter, exit, borderTurn } = tokens.motion.paywall;
const { reducedMaxDuration } = tokens.motion;
const TRIP_ID = '00000000-0000-4000-8000-0000000000aa';
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const WINDOW_HEIGHT = Dimensions.get('window').height;
let client: QueryClient;

const element = (visible: boolean) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <QueryClientProvider client={client}>
      <ProPaywall visible={visible} tripId={TRIP_ID} onClose={jest.fn()} />
    </QueryClientProvider>
  </SafeAreaProvider>
);
const settle = async () => {
  for (let round = 0; round < 4; round += 1) await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
};
async function open(visible = true) {
  const view = await render(element(visible));
  await settle();
  return {
    show: async (shown: boolean) => {
      await view.rerender(element(shown));
      await settle();
    },
  };
}
const timingTo = (to: number, duration: number) => mockTimings.filter((timing) => timing.to === to && timing.config?.duration === duration);
const flat = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
const translateY = () => {
  const transform = flat(screen.getByTestId('pro-paywall-panel')).transform as { translateY?: number }[] | undefined;
  return (transform ?? []).reduce((sum, entry) => sum + (entry.translateY ?? 0), 0);
};
const panelOpacity = () => flat(screen.getByTestId('pro-paywall-panel')).opacity;
const scrimOpacity = () => flat(screen.getByTestId('pro-paywall-scrim', { includeHiddenElements: true })).opacity;
// Only the border's endless turn: one linear timing to 1 over borderTurn.
const borderRepeats = () => mockRepeats.filter((repeat) => repeat.timing?.to === 1 && repeat.timing.config?.duration === tokens.motion.paywall.borderTurn);
const act1 = (fn: () => void) => act(async () => fn());

// The first render of a Modal loads react-native's lazy modules, which can take longer than a test's whole budget.
beforeAll(async () => {
  client = new QueryClient();
  await open();
  screen.unmount();
}, 60_000);

beforeEach(async () => {
  client = new QueryClient();
  mockTimings.length = 0;
  mockDelays.length = 0;
  mockRepeats.length = 0;
  mockCancels = 0;
  mockHold = false;
  mockAtStart = false;
  mockReduceMotion.mockReturnValue(false);
  jest.mocked(fetchAppTripUnlocked).mockReset().mockResolvedValue(false);
  await i18n.changeLanguage('pl');
});
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

describe('ProPaywall motion: the panel (trip-pro D5)', () => {
  it('slides up from the bottom of the window over motion.paywall.enter with easeOutStrong, while the scrim fades in', async () => {
    const bezier = jest.spyOn(Easing, 'bezier');
    mockAtStart = true;
    await open();
    expect(timingTo(1, enter)).toHaveLength(1);
    expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeOutStrong);
    expect(bezier.mock.results.map((result) => result.value)).toContain(timingTo(1, enter)[0]!.config?.easing);
    // Held at its start: below the window, scrim clear, the panel itself fully opaque (a slide, not a fade).
    expect(translateY()).toBe(WINDOW_HEIGHT);
    expect(scrimOpacity()).toBe(0);
    expect(panelOpacity() ?? 1).toBe(1);
  });

  it('rests in place with the scrim on once it has arrived', async () => {
    await open();
    expect(translateY()).toBe(0);
    expect(scrimOpacity()).toBe(1);
    expect(flat(screen.getByTestId('pro-paywall-scrim', { includeHiddenElements: true }))).toMatchObject({ backgroundColor: lightTheme.sheetScrim, position: 'absolute' });
  });

  it('has one entrance only: nothing inside waits for a delay or has a timing of its own at the same time', async () => {
    await open();
    expect(mockDelays).toEqual([]);
    expect(timingTo(1, enter)).toHaveLength(1);
  });

  it('slides out the same way over motion.paywall.exit, and keeps the Modal until the slide has finished', async () => {
    const bezier = jest.spyOn(Easing, 'bezier');
    const { show } = await open();
    mockHold = true;
    mockTimings.length = 0;
    await show(false);
    const leaving = timingTo(0, exit);
    expect(leaving).toHaveLength(1);
    expect(bezier.mock.results.map((result) => result.value)).toContain(leaving[0]!.config?.easing);
    expect(screen.getByTestId('pro-paywall-modal').props.visible).toBe(true);
    expect(screen.getByRole('header', { name: 'Travelo PRO' })).toBeTruthy();
    await act1(() => leaving[0]!.done?.(false)); // interrupted (opened again): stays
    expect(screen.getByTestId('pro-paywall-modal')).toBeTruthy();
    await act1(() => leaving[0]!.done?.(true));
    expect(screen.queryByTestId('pro-paywall-modal')).toBeNull();
  });

  it.each([[true], [null]])('with reduced motion (%s; null: not known yet) fades instead of sliding, in at most reducedMaxDuration', async (reduce) => {
    mockReduceMotion.mockReturnValue(reduce);
    mockAtStart = true;
    const { show } = await open();
    const entering = timingTo(1, enter).length ? timingTo(1, enter) : mockTimings.filter((timing) => timing.to === 1 && (timing.config?.duration ?? Infinity) <= reducedMaxDuration);
    expect(entering.length).toBeGreaterThan(0);
    expect(entering.every((timing) => (timing.config?.duration ?? Infinity) <= reducedMaxDuration)).toBe(true);
    expect(translateY()).toBe(0);
    expect(panelOpacity()).toBe(0);
    mockAtStart = false;
    mockTimings.length = 0;
    await show(false);
    const leaving = mockTimings.filter((timing) => timing.to === 0);
    expect(leaving.length).toBeGreaterThan(0);
    expect(leaving.every((timing) => (timing.config?.duration ?? Infinity) <= reducedMaxDuration)).toBe(true);
  });

  it('with reduced motion it rests fully visible', async () => {
    mockReduceMotion.mockReturnValue(true);
    await open();
    expect(translateY()).toBe(0);
    expect(panelOpacity()).toBe(1);
    expect(scrimOpacity()).toBe(1);
  });

  it('the durations of the tokens are the agreed ones', () => {
    expect(tokens.motion.paywall).toEqual({ enter: 420, exit: 220, borderTurn: 4000 });
  });
});

describe('ProPaywall motion: the yearly border (trip-pro D5)', () => {
  it('does not turn before the panel has arrived, then turns for ever, one turn per borderTurn, linear', async () => {
    mockHold = true;
    await open();
    expect(screen.getByTestId('spinning-border', { includeHiddenElements: true })).toBeTruthy();
    expect(borderRepeats()).toHaveLength(0);
    expect(timingTo(1, borderTurn)).toHaveLength(0);
    await act1(() => timingTo(1, enter)[0]!.done?.(true));
    expect(borderRepeats()).toHaveLength(1);
    expect(borderRepeats()[0]!.times).toBe(-1);
    expect(timingTo(1, borderTurn)).toHaveLength(1);
    expect(timingTo(1, borderTurn)[0]!.config?.easing).toBe(Easing.linear);
  });

  it('does not turn when the entrance was interrupted', async () => {
    mockHold = true;
    await open();
    await act1(() => timingTo(1, enter)[0]!.done?.(false));
    expect(borderRepeats()).toHaveLength(0);
  });

  it('stops as soon as it closes, even before the slide-out has finished, and does not start again', async () => {
    const { show } = await open();
    expect(borderRepeats()).toHaveLength(1);
    mockHold = true;
    const cancelsBefore = mockCancels;
    await show(false);
    expect(mockCancels).toBeGreaterThan(cancelsBefore);
    expect(borderRepeats()).toHaveLength(1);
  });

  it('turns again on the next opening, once that panel has arrived', async () => {
    const { show } = await open();
    await show(false);
    await show(true);
    expect(borderRepeats().length).toBeGreaterThanOrEqual(2);
  });

  it.each([[true], [null]])('stays a still gradient border with reduced motion (%s)', async (reduce) => {
    mockReduceMotion.mockReturnValue(reduce);
    await open();
    expect(borderRepeats()).toHaveLength(0);
    expect(timingTo(1, borderTurn)).toHaveLength(0);
    expect(screen.getByTestId('spinning-border-gradient', { includeHiddenElements: true })).toBeTruthy();
  });
});

// Emil's polish of the plan cards (trip-pro step 6c): press feedback, eased selection, a border that says which plan is chosen,
// and cards and messages that fade in instead of appearing in one frame.
describe('ProPaywall motion: the plan cards', () => {
  const { instant, fast } = tokens.motion.duration;
  const hidden = { includeHiddenElements: true };
  const MONTHLY = /^Miesięcznie/;
  const press = (name: RegExp) => fireEvent(screen.getByRole('radio', { name }), 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
  const release = (name: RegExp) => fireEvent(screen.getByRole('radio', { name }), 'pressOut');
  const pick = async (name: RegExp) => {
    await fireEvent.press(screen.getByRole('radio', { name }));
    await settle();
  };
  const colorTimings = () => mockTimings.filter((timing) => typeof timing.to === 'string' && timing.config?.duration === fast);
  const borderOpacity = () => flat(screen.getByTestId('spinning-border-spinner', hidden)).opacity;

  it('scales a pressed card by motion.press.chip over instant, easeOutStrong, and back on release; no opacity dip', async () => {
    const bezier = jest.spyOn(Easing, 'bezier');
    await open();
    mockTimings.length = 0;
    await press(MONTHLY);
    expect(timingTo(tokens.motion.press.chip, instant)).toHaveLength(1);
    expect(bezier.mock.results.map((result) => result.value)).toContain(timingTo(tokens.motion.press.chip, instant)[0]!.config?.easing);
    expect(flat(screen.getByRole('radio', { name: MONTHLY })).opacity).toBe(1);
    await release(MONTHLY);
    expect(timingTo(1, instant)).toHaveLength(1);
  });

  it.each([[true], [null]])('does not scale a pressed card with reduced motion (%s)', async (reduce) => {
    mockReduceMotion.mockReturnValue(reduce);
    await open();
    mockTimings.length = 0;
    await press(MONTHLY);
    expect(timingTo(tokens.motion.press.chip, instant)).toHaveLength(0);
  });

  it('eases the fill and the border colour of the chosen card over fast with easeOutStrong', async () => {
    const bezier = jest.spyOn(Easing, 'bezier');
    await open();
    mockTimings.length = 0;
    await pick(MONTHLY);
    const colours = colorTimings().map((timing) => timing.to);
    expect(colours).toEqual(expect.arrayContaining([lightTheme.primarySoft, lightTheme.primary]));
    expect(bezier.mock.results.map((result) => result.value)).toContain(colorTimings()[0]!.config?.easing);
  });

  it.each([[true], [null]])('switches the colours at once with reduced motion (%s)', async (reduce) => {
    mockReduceMotion.mockReturnValue(reduce);
    await open();
    mockTimings.length = 0;
    await pick(MONTHLY);
    expect(colorTimings()).toHaveLength(0);
  });

  it('keeps the yearly border turning but dims its gradient to restOpacity while another plan is chosen, and brings it back', async () => {
    await open();
    expect(borderOpacity()).toBe(1);
    expect(borderRepeats()).toHaveLength(1);
    await pick(MONTHLY);
    expect(borderOpacity()).toBe(tokens.components.paywall.restOpacity);
    expect(borderRepeats()).toHaveLength(1);
    mockTimings.length = 0;
    await pick(/^Rocznie/);
    expect(borderOpacity()).toBe(1);
    expect(timingTo(1, fast).length).toBeGreaterThan(0);
  });

  it('with reduced motion the dimming is at once too', async () => {
    mockReduceMotion.mockReturnValue(true);
    await open();
    mockTimings.length = 0;
    await pick(MONTHLY);
    expect(borderOpacity()).toBe(tokens.components.paywall.restOpacity);
    expect(timingTo(tokens.components.paywall.restOpacity, fast)).toHaveLength(0);
  });

  it('fades all the cards in together, once the prices are there: clear at the start of the fade, whole at its end', async () => {
    mockAtStart = true;
    await open();
    expect(flat(screen.getByTestId('pro-paywall-plans', hidden)).opacity).toBe(0);
    await screen.unmount();
    mockAtStart = false;
    await open();
    expect(flat(screen.getByTestId('pro-paywall-plans', hidden)).opacity).toBe(1);
  });

  it.each([[true], [null]])('shows the cards at once with reduced motion (%s)', async (reduce) => {
    mockReduceMotion.mockReturnValue(reduce);
    mockAtStart = true; // anything still animating would stay clear
    await open();
    expect(flat(screen.getByTestId('pro-paywall-plans', hidden)).opacity).toBe(1);
  });

  it('fades a message under the button in over fast, and shows it at once with reduced motion', async () => {
    purchasesMock.getOfferings.mockRejectedValue(new Error('offline'));
    mockAtStart = true;
    await open();
    expect(screen.getByText('Nie udało się wczytać cen.')).toBeTruthy();
    expect(flat(screen.getByTestId('pro-paywall-message', hidden)).opacity).toBe(0);
    await screen.unmount();
    mockReduceMotion.mockReturnValue(true);
    await open();
    expect(flat(screen.getByTestId('pro-paywall-message', hidden)).opacity).toBe(1);
  });
});

describe('ProPaywall motion: the offer leaves for the welcome', () => {
  const { fast } = tokens.motion.duration;
  const buyYearly = async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Kontynuuj' }));
    await settle();
  };

  it('fades out over fast with easeOutStrong, ignores touches meanwhile, and goes once the fade is over', async () => {
    const bezier = jest.spyOn(Easing, 'bezier');
    await open();
    mockHold = true;
    mockTimings.length = 0;
    await buyYearly();
    expect(screen.getByTestId('pro-welcome-screen')).toBeTruthy();
    const leaving = timingTo(0, fast);
    expect(leaving).toHaveLength(1);
    expect(bezier.mock.results.map((result) => result.value)).toContain(leaving[0]!.config?.easing);
    const offer = screen.getByTestId('pro-paywall-offer', { includeHiddenElements: true });
    expect(offer.props.pointerEvents).toBe('none');
    expect(offer.props['aria-hidden']).toBe(true);
    expect(flat(offer).opacity).toBe(0);
    await act1(() => leaving[0]!.done?.(false));
    expect(screen.getByTestId('pro-paywall-offer', { includeHiddenElements: true })).toBeTruthy();
    await act1(() => leaving[0]!.done?.(true));
    expect(screen.queryByTestId('pro-paywall-offer', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('pro-welcome-screen')).toBeTruthy();
  });

  // The welcome stays mounted while the panel slides out (Android back, "Super!"): it must not buzz for a paywall already closed.
  it('gives no haptic when the paywall is closed before the crown moment, though the welcome is still mounted', async () => {
    jest.mocked(Haptics.notificationAsync).mockClear();
    const { show } = await open();
    await buyYearly();
    expect(screen.getByTestId('pro-welcome-screen')).toBeTruthy();
    mockHold = true; // the slide-out never ends: the welcome stays mounted
    await show(false);
    expect(screen.getByTestId('pro-welcome-screen')).toBeTruthy();
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, tokens.motion.proWelcome.crownAt + 200))));
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('fades within reducedMaxDuration with reduced motion', async () => {
    mockReduceMotion.mockReturnValue(true);
    await open();
    mockTimings.length = 0;
    await buyYearly();
    const leaving = timingTo(0, reducedMaxDuration);
    expect(leaving).toHaveLength(1);
  });
});
