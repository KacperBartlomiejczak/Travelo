import { type ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, Keyboard, Platform, StyleSheet, Text, View, type EmitterSubscription, type KeyboardEvent } from 'react-native';
import { Easing } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/BottomSheet';
import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// The Reanimated mock finishes every animation at once and renders styles only once. These stand-ins record each timing /
// spring config, let a test hold back the end of a timing, and evaluate the animated style when it is read, so a shared
// value written by the drag shows up without a render (like the UI thread does on a device).
type Config = { duration?: number; easing?: unknown };
type Done = ((finished?: boolean) => void) | undefined;
const finishAtOnce = (toValue: number, _config?: object, done?: Done) => {
  done?.(true);
  return toValue;
};
const mockWithTiming = jest.fn(finishAtOnce);
const mockWithSpring = jest.fn(finishAtOnce);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: number, config?: object, done?: Done) => mockWithTiming(toValue, config, done),
  withSpring: (toValue: number, config?: object, done?: Done) => mockWithSpring(toValue, config, done),
  // The stock mock makes a new shared value on every render; on a device it lives as long as the component.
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
beforeEach(() => {
  mockWithTiming.mockClear().mockImplementation(finishAtOnce);
  mockWithSpring.mockClear();
});
const timingTo = (toValue: number) => mockWithTiming.mock.calls.filter(([value]) => value === toValue).map(([, config]) => config as Config);
const sheetAt = (visible: boolean) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <BottomSheet visible={visible} title="Tytuł" onClose={jest.fn()}>
      <Text>content</Text>
    </BottomSheet>
  </SafeAreaProvider>
);

// The first render of a Modal loads react-native's lazy modules and takes ~1 s idle, 4-6 s on a loaded machine, which is the
// whole 5 s budget of the first test. Pay it here, with its own generous timeout, so every test measures only itself.
beforeAll(async () => {
  await renderSheet();
  screen.unmount();
}, 60_000);

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

afterEach(() => jest.restoreAllMocks());

function renderSheet(visible = true) {
  const onClose = jest.fn();
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <BottomSheet visible={visible} title="Ile chcecie wydać na osobę?" onClose={onClose}>
        <Text>content</Text>
      </BottomSheet>
    </SafeAreaProvider>,
  ).then(() => onClose);
}

describe('BottomSheet (DESIGN §8.10)', () => {
  it('shows its title as a header and its content when visible', async () => {
    await renderSheet();
    expect(screen.getByRole('header', { name: 'Ile chcecie wydać na osobę?' })).toBeTruthy();
    expect(screen.getByText('content')).toBeTruthy();
  });

  it('renders nothing when hidden', async () => {
    await renderSheet(false);
    expect(screen.queryByText('content')).toBeNull();
  });

  it('has the 36 × 4 neutral400 handle, 24dp top corners, 20dp content padding, 12dp top padding, max 90 % high, on surfaceElevated at level 3', async () => {
    await renderSheet();
    const { bottomSheet } = tokens.components;
    expect(screen.getByTestId('bottom-sheet-handle', { includeHiddenElements: true })).toHaveStyle({
      width: bottomSheet.handleWidth,
      height: bottomSheet.handleHeight,
      borderRadius: tokens.radii.pill,
      backgroundColor: tokens.neutral[400],
    });
    expect([bottomSheet.handleWidth, bottomSheet.handleHeight, bottomSheet.radius]).toEqual([36, 4, 24]);
    expect(screen.getByTestId('bottom-sheet')).toHaveStyle({
      borderTopLeftRadius: bottomSheet.radius,
      borderTopRightRadius: bottomSheet.radius,
      maxHeight: '90%',
      paddingTop: bottomSheet.topPadding,
      paddingHorizontal: bottomSheet.contentPadding,
      backgroundColor: lightTheme.surfaceElevated,
      ...lightTheme.elevation.level3,
    });
    expect(StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style).paddingBottom).toBe(34 + tokens.spacing[4]);
  });

  it('draws the title as h4 in textPrimary', async () => {
    await renderSheet();
    expect(screen.getByRole('header', { name: 'Ile chcecie wydać na osobę?' })).toHaveStyle({
      ...tokens.typography.scale.h4,
      color: lightTheme.textPrimary,
    });
  });

  it('can show a leading element and a subtitle in the title row, next to the close button', async () => {
    const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <BottomSheet visible title="Warsaw → Bangkok" subtitle="3–15 lis · 13 dni" leading={<View testID="lead" />} onClose={jest.fn()}>
          <Text>content</Text>
        </BottomSheet>
      </SafeAreaProvider>,
    );
    const row = screen.getByTestId('bottom-sheet-title-row');
    expect(within(row).getByTestId('lead')).toBeTruthy();
    expect(within(row).getByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    expect(within(row).getByText('3–15 lis · 13 dni')).toHaveStyle({ ...tokens.typography.scale.caption, color: lightTheme.textSecondary });
    expect(within(row).getByRole('button', { name: 'Zamknij' })).toBeTruthy();
  });

  it('uses the dark theme in dark mode', async () => {
    await render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
        <BottomSheet visible title="Tytuł" onClose={jest.fn()}>
          <Text>content</Text>
        </BottomSheet>
      </SafeAreaProvider>,
      { wrapper: DarkThemeScope },
    );
    // Dark mode: a border instead of a shadow (DESIGN §5).
    expect(screen.getByTestId('bottom-sheet')).toHaveStyle({ backgroundColor: darkTheme.surfaceElevated, ...darkTheme.elevation.level3 });
    expect(StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style).shadowOpacity).toBe(0);
    expect(screen.getByRole('header', { name: 'Tytuł' })).toHaveStyle({ color: darkTheme.textPrimary });
  });

  it('has a 48dp close button in the title row that calls onClose; the scrim is then hidden from screen readers', async () => {
    const onClose = await renderSheet();
    const close = screen.getByRole('button', { name: 'Zamknij' });
    expect(StyleSheet.flatten(close.props.style).minHeight ?? StyleSheet.flatten(close.props.style).height).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
    await fireEvent.press(close);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('button', { name: 'Zamknij', includeHiddenElements: true })).toHaveLength(2);
  });

  it('dismissible={false}: no close button, the scrim stays inert and contained behind accessibilityViewIsModal', async () => {
    const onClose = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
        <BottomSheet visible title="Tytuł" onClose={onClose} dismissible={false}>
          <Text>content</Text>
        </BottomSheet>
      </SafeAreaProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Zamknij' })).toBeNull();
    const scrims = screen.getAllByRole('button', { name: 'Zamknij', includeHiddenElements: true });
    expect(scrims).toHaveLength(1);
    await fireEvent.press(scrims[0]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on a backdrop tap; the scrim is the sheetScrim colour of the mode', async () => {
    const onClose = await renderSheet();
    const backdrop = screen.getAllByRole('button', { name: 'Zamknij', includeHiddenElements: true })[0];
    expect(StyleSheet.flatten(backdrop.props.style)).toMatchObject({ backgroundColor: lightTheme.sheetScrim });
    await fireEvent.press(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // D14: the scrim fills the whole modal and lies under the sheet, so it also dims the area behind the rounded top corners.
  describe('scrim layout (theme-split-and-profile-prefill D14)', () => {
    type Element = ReturnType<typeof screen.getByTestId>;
    // Index of the direct child of the keyboard-avoiding frame that holds `element`.
    const slot = (element: Element) => {
      const frame = screen.getByTestId('bottom-sheet-keyboard');
      let node: Element | null = element;
      while (node && node.parent !== frame) node = node.parent;
      return frame.children.indexOf(node as Element);
    };

    it('fills the whole modal, behind the sheet, in the sheetScrim colour (not a flex block above the sheet)', async () => {
      await renderSheet();
      const style = StyleSheet.flatten(screen.getAllByRole('button', { name: 'Zamknij', includeHiddenElements: true })[0].props.style);
      expect(style).toMatchObject({ ...StyleSheet.flatten(StyleSheet.absoluteFill), backgroundColor: lightTheme.sheetScrim });
      expect(style.flex).toBeUndefined();
    });

    it('is rendered before the sheet, so it is under it', async () => {
      await renderSheet();
      const scrim = slot(screen.getAllByRole('button', { name: 'Zamknij', includeHiddenElements: true })[0]);
      const sheet = slot(screen.getByTestId('bottom-sheet'));
      expect(scrim).toBeGreaterThanOrEqual(0);
      expect(sheet).toBeGreaterThan(scrim);
    });

    it('puts the sheet at the bottom of the modal', async () => {
      await renderSheet();
      expect(StyleSheet.flatten(screen.getByTestId('bottom-sheet-keyboard').props.style)).toMatchObject({ flex: 1, justifyContent: 'flex-end' });
    });

    it('does not close when something inside the sheet is pressed', async () => {
      const onClose = jest.fn();
      const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
      await render(
        <SafeAreaProvider initialMetrics={metrics}>
          <BottomSheet visible title="Tytuł" onClose={onClose}>
            <Text onPress={() => {}}>row</Text>
          </BottomSheet>
        </SafeAreaProvider>,
      );
      await fireEvent.press(screen.getByText('row'));
      await fireEvent.press(screen.getByRole('header', { name: 'Tytuł' }));
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  it('slides in over motion.sheet.open and out over motion.sheet.close, both easeOutStrong, to its resting place', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    const view = await render(sheetAt(true));
    await act(async () => {});
    expect(screen.getByTestId('bottom-sheet-modal').props.animationType).toBe('none');
    expect(timingTo(1).at(-1)).toMatchObject({ duration: tokens.motion.sheet.open });
    expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeOutStrong);
    expect(timingTo(1).at(-1)?.easing).toBe(bezier.mock.results.at(-1)?.value);
    expect(StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style).transform).toEqual([{ translateY: 0 }, { translateY: 0 }]);
    mockWithTiming.mockClear();
    await view.rerender(sheetAt(false));
    expect(timingTo(0).at(-1)).toMatchObject({ duration: tokens.motion.sheet.close });
    expect(timingTo(0).at(-1)?.easing).toBe(bezier.mock.results.at(-1)?.value);
  });

  it('keeps the Modal until the slide-out has finished, then unmounts it', async () => {
    const pending: Done[] = [];
    const view = await render(sheetAt(true));
    mockWithTiming.mockImplementation((toValue, _config, done) => {
      pending.push(done);
      return toValue;
    });
    await view.rerender(sheetAt(false));
    expect(screen.getByText('content')).toBeTruthy();
    expect(screen.getByTestId('bottom-sheet-modal').props.visible).toBe(true);
    await act(async () => pending.at(-1)?.(false)); // interrupted (e.g. reopened): stays
    expect(screen.getByText('content')).toBeTruthy();
    await act(async () => pending.at(-1)?.(true));
    expect(screen.queryByText('content')).toBeNull();
  });

  it('appears without movement when the system asks to reduce motion, fading over at most reducedMaxDuration (DESIGN §7.3)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await renderSheet();
    await act(async () => {});
    expect(StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style).transform).toEqual([{ translateY: 0 }, { translateY: 0 }]);
    // DESIGN §8.10 / §7.3: reduced motion fades the sheet in over at most reducedMaxDuration, with no vertical travel.
    expect(timingTo(1).length).toBeGreaterThan(0);
    expect(timingTo(1).at(-1)?.duration).toBeLessThanOrEqual(tokens.motion.reducedMaxDuration);
    expect(StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style)).toHaveProperty('opacity', 1);
  });

  it('with reduced motion it fades out over at most reducedMaxDuration and then goes', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const view = await render(sheetAt(true));
    await act(async () => {});
    mockWithTiming.mockClear();
    await view.rerender(sheetAt(false));
    expect(timingTo(0).length).toBeGreaterThan(0);
    expect(timingTo(0).at(-1)?.duration).toBeLessThanOrEqual(tokens.motion.reducedMaxDuration);
    await waitFor(() => expect(screen.queryByText('content')).toBeNull());
  });

  it('is edge to edge with 20dp content padding, like the 1C trip menu mockup (no side inset)', async () => {
    await renderSheet();
    const style = StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style);
    expect(style).toMatchObject({ width: '100%', paddingHorizontal: tokens.components.bottomSheet.contentPadding });
    expect(tokens.components.bottomSheet.contentPadding).toBe(20);
    expect(style.margin ?? style.marginHorizontal ?? 0).toBe(0);
  });

  it('when the system cannot say whether to reduce motion, it still opens at rest', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('no native module'));
    await renderSheet();
    await act(async () => {});
    expect(StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style).transform).toEqual([{ translateY: 0 }, { translateY: 0 }]);
  });

  it('closes on the system back button', async () => {
    const onClose = await renderSheet();
    await fireEvent(screen.getByTestId('bottom-sheet-modal'), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sets accessibilityViewIsModal on the sheet container for iOS VoiceOver containment', async () => {
    await renderSheet();
    expect(screen.getByTestId('bottom-sheet').props.accessibilityViewIsModal).toBe(true);
  });

  it('treats pending reduce-motion (null) as reduced motion so there is no slide flash before OS answers', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise<boolean>(() => {}));
    mockWithTiming.mockImplementation((_toValue) => 0);
    await render(sheetAt(true));
    expect(StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style).transform).toEqual([{ translateY: 0 }, { translateY: 0 }]);
    expect(timingTo(1).at(-1)?.duration).toBeLessThanOrEqual(tokens.motion.reducedMaxDuration);
  });

  it('animates translateY across the measured sheet height from onLayout, falling back to windowHeight before first layout', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    mockWithTiming.mockImplementation((_toValue) => 0);
    await render(sheetAt(true));
    await act(async () => {});
    const transformBefore = StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style).transform as { translateY: number }[];
    expect(transformBefore[1].translateY).toBe(Dimensions.get('window').height);

    await fireEvent(screen.getByTestId('bottom-sheet'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 320 } },
    });
    const transformAfter = StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style).transform as { translateY: number }[];
    expect(transformAfter[1].translateY).toBe(320);
  });
});

describe('BottomSheet onDismissed (modal presented only after this one is gone)', () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const sheet = (visible: boolean, onDismissed: () => void) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <BottomSheet visible={visible} title="Tytuł" onClose={jest.fn()} onDismissed={onDismissed}>
        <Text>content</Text>
      </BottomSheet>
    </SafeAreaProvider>
  );

  it('on iOS, fires when the Modal reports it has dismissed, not when visible turns false', async () => {
    expect(Platform.OS).toBe('ios');
    const onDismissed = jest.fn();
    const view = await render(sheet(true, onDismissed));
    const modalOnDismiss = screen.getByTestId('bottom-sheet-modal').props.onDismiss;
    await view.rerender(sheet(false, onDismissed));
    expect(onDismissed).not.toHaveBeenCalled();
    modalOnDismiss();
    expect(onDismissed).toHaveBeenCalledTimes(1);
  });

  it('on Android, fires when visible turns false after it was open, and not on a first hidden render', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const onDismissed = jest.fn();
    const view = await render(sheet(false, onDismissed));
    expect(onDismissed).not.toHaveBeenCalled();
    await view.rerender(sheet(true, onDismissed));
    expect(onDismissed).not.toHaveBeenCalled();
    await view.rerender(sheet(false, onDismissed));
    expect(onDismissed).toHaveBeenCalledTimes(1);
  });
});

// wizard-keyboard D5: the sheet sits right above the keyboard, on both platforms. Keyboard events have no native side
// in Jest: the test captures the listeners and fires them itself.
describe('BottomSheet and the keyboard (wizard-keyboard D5)', () => {
  const SCREEN_HEIGHT = 844;
  const KEYBOARD_HEIGHT = 300;
  let keyboardListeners: Record<string, ((event: KeyboardEvent) => void)[]> = {};

  beforeEach(() => {
    keyboardListeners = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      const keyboardListener = listener as (event: KeyboardEvent) => void;
      (keyboardListeners[name] ??= []).push(keyboardListener);
      return { remove: () => {} } as EmitterSubscription;
    });
  });

  async function emitKeyboard(name: string, height: number) {
    const event = { endCoordinates: { screenX: 0, screenY: SCREEN_HEIGHT - height, width: 390, height } } as KeyboardEvent;
    await act(async () => {
      for (const listener of keyboardListeners[name] ?? []) listener(event);
    });
  }

  // The modal is translucent: the part that makes room for the keyboard fills the window from its top edge, like the
  // keyboard's own coordinates, so the sheet needs no vertical offset.
  async function layoutWindow() {
    await fireEvent(screen.getByTestId('bottom-sheet-keyboard'), 'layout', {
      persist: () => {},
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: SCREEN_HEIGHT } },
    });
  }

  function paddingBottom() {
    return StyleSheet.flatten(screen.getByTestId('bottom-sheet-keyboard').props.style).paddingBottom ?? 0;
  }

  function expectWholeSheetInside() {
    const frame = within(screen.getByTestId('bottom-sheet-keyboard'));
    expect(frame.getByRole('header', { name: 'Ile chcecie wydać na osobę?' })).toBeTruthy();
    expect(frame.getByText('content')).toBeTruthy();
    expect(frame.getByTestId('bottom-sheet')).toBeTruthy();
  }

  it('on Android, lifts the whole sheet by the keyboard height and puts it back when the keyboard hides', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderSheet();
    await layoutWindow();
    expect(paddingBottom()).toBe(0);
    expectWholeSheetInside();

    await emitKeyboard('keyboardDidShow', KEYBOARD_HEIGHT);
    await waitFor(() => expect(paddingBottom()).toBe(KEYBOARD_HEIGHT));

    await emitKeyboard('keyboardDidHide', 0);
    await waitFor(() => expect(paddingBottom()).toBe(0));
  });

  it('on iOS, lifts the whole sheet by the keyboard height and puts it back when the keyboard hides', async () => {
    expect(Platform.OS).toBe('ios');
    await renderSheet();
    await layoutWindow();
    expect(paddingBottom()).toBe(0);
    expectWholeSheetInside();

    await emitKeyboard('keyboardWillShow', KEYBOARD_HEIGHT);
    await waitFor(() => expect(paddingBottom()).toBe(KEYBOARD_HEIGHT));

    await emitKeyboard('keyboardWillHide', 0);
    await waitFor(() => expect(paddingBottom()).toBe(0));
  });
});

// trip-edit-menu D18: the sheet follows a finger dragged down from its header (handle and title). P31-a: it closes when the
// release, projected with the finger's momentum, passes half the sheet height.
// Jest has no responder system, so the helper below plays its part for one finger, the way RN's ResponderEventPlugin does:
// on touch start it asks the touched element's ancestors, capture phase from the root down and then bubble phase from the
// touched element up, whether one of them wants to become the responder; the first that does gets the grant. While
// there is a responder, moves and the release go to it. Only without a responder are the move handlers (capture, then
// bubble) asked. Handlers are read from the elements again at every step, because the real system also uses the props of
// the current render.
describe('BottomSheet swipe down (trip-edit-menu D18)', () => {
  type Element = ReturnType<typeof screen.getByTestId>;
  type Handler = (event: unknown) => unknown;

  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const TITLE = 'Ile chcecie wydać na osobę?';

  const translateY = () => {
    const transform = StyleSheet.flatten(screen.getByTestId('bottom-sheet').props.style).transform as { translateY: number }[];
    return transform[0].translateY;
  };

  // RN's <Modal> gives its host view `onStartShouldSetResponder={() => true}` (Libraries/Modal/Modal.js), "so that no
  // responder events bubble out of the modal". Jest's Modal has no such handler, so this View stands in for it: it
  // claims every touch that nothing below it claims first.
  const sheetWith = (visible: boolean, onClose: () => void, content: ReactNode = <Text>content</Text>, dismissible?: boolean) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <View testID="modal-host" onStartShouldSetResponder={() => true}>
        <BottomSheet visible={visible} title={TITLE} onClose={onClose} dismissible={dismissible}>
          {content}
        </BottomSheet>
      </View>
    </SafeAreaProvider>
  );
  // The tests measure a 400dp sheet, so half of it (the close threshold) is 200dp.
  const layoutSheet = () =>
    fireEvent(screen.getByTestId('bottom-sheet'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 400 } } });
  async function open(onClose = jest.fn()) {
    await render(sheetWith(true, onClose));
    await layoutSheet();
    return onClose;
  }
  const springTo = (toValue: number) => mockWithSpring.mock.calls.filter(([value]) => value === toValue).map(([, config]) => config as { velocity?: number });

  // The host elements from the root down to `touched`.
  function chainTo(touched: Element): Element[] {
    const chain: Element[] = [];
    for (let node: Element | null = touched; node; node = node.parent) if (typeof node.type === 'string') chain.unshift(node);
    return chain;
  }

  function finger(getTouched: () => Element, startX = 100, startY = 300) {
    let responder: Element | null = null;
    let time = 0;
    let bank = {
      startPageX: startX,
      startPageY: startY,
      startTimeStamp: 0,
      currentPageX: startX,
      currentPageY: startY,
      currentTimeStamp: 0,
      previousPageX: startX,
      previousPageY: startY,
      previousTimeStamp: 0,
    };
    const event = (touches = 1) => ({
      nativeEvent: {
        touches: Array.from({ length: touches }, () => ({ pageX: bank.currentPageX, pageY: bank.currentPageY })),
      },
      touchHistory: {
        numberActiveTouches: touches,
        indexOfSingleActiveTouch: 0,
        mostRecentTimeStamp: bank.currentTimeStamp,
        touchBank: [{ touchActive: true, ...bank }],
      },
    });
    // The first element that answers `true`: capture handlers from the root down, then bubble handlers from the target up.
    const negotiate = (capture: string, bubble: string, touches = 1): Element | null => {
      const chain = chainTo(getTouched());
      for (const node of chain) if ((node.props[capture] as Handler | undefined)?.(event(touches)) === true) return node;
      for (const node of [...chain].reverse()) if ((node.props[bubble] as Handler | undefined)?.(event(touches)) === true) return node;
      return null;
    };
    const grant = (node: Element | null, touches = 1) => {
      responder = node;
      (node?.props.onResponderGrant as Handler | undefined)?.(event(touches));
    };
    return {
      async down(touches = 1) {
        await act(async () => grant(negotiate('onStartShouldSetResponderCapture', 'onStartShouldSetResponder', touches), touches));
      },
      async moveBy(dx: number, dy: number, dt = 200, touches = 1) {
        time += dt;
        bank = {
          ...bank,
          previousPageX: bank.currentPageX,
          previousPageY: bank.currentPageY,
          previousTimeStamp: bank.currentTimeStamp,
          currentPageX: bank.currentPageX + dx,
          currentPageY: bank.currentPageY + dy,
          currentTimeStamp: time,
        };
        await act(async () => {
          if (responder) (responder.props.onResponderMove as Handler)(event(touches));
          else grant(negotiate('onMoveShouldSetResponderCapture', 'onMoveShouldSetResponder', touches), touches);
        });
      },
      async up(touches = 1) {
        await act(async () => {
          (responder?.props.onResponderRelease as Handler | undefined)?.(event(touches));
          responder = null;
        });
      },
      get responder() {
        return responder;
      },
    };
  }

  const header = () => screen.getByTestId('bottom-sheet-header');
  const handle = () => screen.getByTestId('bottom-sheet-handle', { includeHiddenElements: true });
  const title = () => screen.getByRole('header', { name: TITLE });
  const drag = async (touched: () => Element, distance: number) => {
    const f = finger(touched);
    await f.down();
    await f.moveBy(0, distance);
    return f;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    // RN's Jest setup makes this a jest.fn, and `restoreAllMocks` does not undo the `true` an earlier test sets on it.
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('has the handle and the title in one drag area that is a native view of its own, so Android hits all of it', async () => {
    await open();
    expect(within(header()).getByRole('header', { name: TITLE })).toBeTruthy();
    expect(within(header()).getByTestId('bottom-sheet-handle', { includeHiddenElements: true })).toBeTruthy();
    // A View with no background or border is flattened away (ViewShadowNode.cpp), and then on Android only the 36 × 4
    // handle is hit.
    expect(header().props.collapsable).toBe(false);
    expect(screen.getByTestId('bottom-sheet')).not.toBe(header());
  });

  // The cause found on the Android emulator: the Modal's host view claims every touch at its start, so it is the
  // responder when the finger moves, and the responder system then only asks the ancestors of that responder whether
  // they want the move. A header that only offers to take the gesture once it has moved is never asked.
  it.each([
    ['handle', handle],
    ['title', title],
  ])('takes the touch at its start when it begins on the %s, before the Modal can', async (_, touched) => {
    await open();
    const f = finger(touched);
    await f.down();
    expect(f.responder).toBe(header());
  });

  it('follows a finger dragged down from the handle', async () => {
    await open();
    expect(translateY()).toBe(0);
    const f = await drag(handle, 40);
    expect(translateY()).toBe(40);
    await f.moveBy(0, 25);
    expect(translateY()).toBe(65);
  });

  it('follows a finger dragged down from the title', async () => {
    await open();
    await drag(title, 40);
    expect(translateY()).toBe(40);
  });

  it('applies rubber-band damping when the finger comes back up past the start and springs back on release', async () => {
    const onClose = await open();
    const f = await drag(title, 30);
    await f.moveBy(0, -90); // total dy = -60
    const y1 = translateY();
    expect(y1).toBeLessThan(0);
    expect(y1).toBeGreaterThan(-24);
    expect(Math.abs(y1)).toBeLessThan(60);

    await f.moveBy(0, -60); // another 60dp upward (total dy = -120)
    const y2 = translateY();
    expect(y2).toBeLessThan(y1);
    expect(Math.abs(y2 - y1)).toBeLessThan(Math.abs(y1)); // increasing resistance for equal increment
    expect(y2).toBeGreaterThan(-24);

    mockWithSpring.mockClear();
    await f.up();
    expect(onClose).not.toHaveBeenCalled();
    expect(mockWithSpring).toHaveBeenCalledTimes(1);
    expect(translateY()).toBe(0);
  });

  it('closes on a quick downward flick whose projection passes half the sheet, and slides out with the finger velocity', async () => {
    const onClose = jest.fn();
    const view = await render(sheetWith(true, onClose));
    await layoutSheet();
    const f = finger(title);
    await f.down();
    await f.moveBy(0, 20, 16); // vy = 1.25 dp/ms: 20 + 1250 / 1000 * 499 ≈ 644 > 200
    expect(onClose).not.toHaveBeenCalled();
    await f.up();
    expect(onClose).toHaveBeenCalledTimes(1);
    mockWithSpring.mockClear();
    mockWithTiming.mockClear();
    await view.rerender(sheetWith(false, onClose));
    expect(timingTo(0)).toHaveLength(0);
    const progressSpring = springTo(0).at(-1);
    expect(progressSpring).toMatchObject(tokens.motion.spring.gentle);
    expect(progressSpring?.velocity).toBeCloseTo(-1250 / 400);
    await waitFor(() => expect(screen.queryByText('content')).toBeNull());
  });

  it('with reduce motion a flick close fades out over at most reducedMaxDuration, without a spring, at offset 0', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const onClose = jest.fn();
    const view = await render(sheetWith(true, onClose));
    await layoutSheet();
    const f = finger(title);
    await f.down();
    await f.moveBy(0, 20, 16);
    mockWithSpring.mockClear();
    mockWithTiming.mockClear();
    await f.up();
    expect(onClose).toHaveBeenCalledTimes(1);
    await view.rerender(sheetWith(false, onClose));
    expect(mockWithSpring).not.toHaveBeenCalled();
    expect(timingTo(0).at(-1)?.duration).toBeLessThanOrEqual(tokens.motion.reducedMaxDuration);
    expect(translateY()).toBe(0);
  });

  it('does not reuse a flick velocity the parent ignored when it later closes by the close button', async () => {
    const onClose = jest.fn();
    const view = await render(sheetWith(true, onClose));
    await layoutSheet();
    const f = finger(title);
    await f.down();
    await f.moveBy(0, 20, 16);
    await f.up();
    expect(onClose).toHaveBeenCalledTimes(1); // the parent keeps the sheet open
    await fireEvent.press(screen.getByRole('button', { name: 'Zamknij' }));
    mockWithSpring.mockClear();
    mockWithTiming.mockClear();
    await view.rerender(sheetWith(false, onClose));
    expect(timingTo(0).at(-1)).toMatchObject({ duration: tokens.motion.sheet.close });
    expect(mockWithSpring).not.toHaveBeenCalled();
  });

  it('still closes over motion.sheet.close with a timing when the close button is pressed after a drag', async () => {
    const onClose = jest.fn();
    const view = await render(sheetWith(true, onClose));
    await layoutSheet();
    await fireEvent.press(screen.getByRole('button', { name: 'Zamknij' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    mockWithSpring.mockClear();
    mockWithTiming.mockClear();
    await view.rerender(sheetWith(false, onClose));
    expect(timingTo(0).at(-1)).toMatchObject({ duration: tokens.motion.sheet.close });
    expect(mockWithSpring).not.toHaveBeenCalled();
  });

  it('ignores pan movement and does not dismiss when multiple fingers are active', async () => {
    const onClose = await open();
    const f = finger(title);
    await f.down();
    await f.moveBy(0, 30);
    expect(translateY()).toBe(30);

    await f.moveBy(0, 80, 16, 2); // second finger active: ignore jump
    expect(translateY()).toBe(30);

    await f.up(2); // release with >1 active touches: settle, do not close
    expect(onClose).not.toHaveBeenCalled();
    expect(translateY()).toBe(0);
  });

  it('closes once, when slowly released past half the sheet', async () => {
    const onClose = await open();
    const f = finger(title);
    await f.down();
    await f.moveBy(0, 210, 2000);
    expect(onClose).not.toHaveBeenCalled();
    await f.up();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when released after a drag from the handle whose projection passes half the sheet', async () => {
    const onClose = await open();
    const f = await drag(handle, 80); // 80 + 0.4 dp/ms * 499 ≈ 280 > 200
    await f.up();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open and springs back with spring.gentle (no bounce) and the finger velocity when the projection stays under half', async () => {
    const onClose = await open();
    const f = await drag(title, 50); // 50 + 0.25 dp/ms * 499 ≈ 175 < 200
    expect(translateY()).toBe(50);
    mockWithSpring.mockClear();
    await f.up();
    expect(onClose).not.toHaveBeenCalled();
    // animating, not jumping
    expect(mockWithSpring).toHaveBeenCalledTimes(1);
    expect(mockWithSpring.mock.calls[0][0]).toBe(0);
    expect(mockWithSpring.mock.calls[0][1]).toMatchObject(tokens.motion.spring.gentle);
    expect((mockWithSpring.mock.calls[0][1] as { velocity: number }).velocity).toBeCloseTo(250);
    expect(tokens.motion.spring.gentle.overshootClamping).toBe(true);
    expect(translateY()).toBe(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('still follows the finger with reduce motion, but goes back at once', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const onClose = await open();
    const f = await drag(title, 50);
    expect(translateY()).toBe(50);
    mockWithSpring.mockClear();
    await f.up();
    expect(mockWithSpring).not.toHaveBeenCalled();
    expect(translateY()).toBe(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('goes back to its place when the system takes the gesture away', async () => {
    const onClose = await open();
    await drag(title, 50);
    await act(async () => {
      const terminate = header().props.onResponderTerminate as Handler;
      terminate({ nativeEvent: { touches: [] }, touchHistory: { numberActiveTouches: 0, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: 0, touchBank: [] } });
    });
    await act(async () => {
      jest.advanceTimersByTime(tokens.motion.duration.standard + 50);
    });
    expect(translateY()).toBe(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ignores a sideways move and a mostly sideways one (even fast), and does not close on them', async () => {
    const onClose = await open();
    for (const [dx, dy, dt] of [
      [60, 12, 16],
      [150, 70, 16],
    ]) {
      const f = finger(title);
      await f.down();
      await f.moveBy(dx, dy, dt);
      expect(translateY()).toBe(0);
      await f.up();
    }
    expect(translateY()).toBe(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('treats a tap or a little finger jitter on the title or the handle as a tap, not a close', async () => {
    const onClose = await open();
    for (const touched of [title, handle]) {
      const f = finger(touched);
      await f.down();
      await f.moveBy(0, 3);
      await f.up();
    }
    await act(async () => {
      jest.advanceTimersByTime(tokens.motion.duration.standard + 50);
    });
    expect(translateY()).toBe(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps the gesture and closes through the latest onClose when the parent re-renders during the drag', async () => {
    const first = jest.fn();
    const second = jest.fn();
    const view = await render(sheetWith(true, first));
    await layoutSheet();
    const f = finger(title);
    await f.down();
    await f.moveBy(0, 30);
    await view.rerender(sheetWith(true, second)); // callers pass a new inline lambda on every render
    expect(translateY()).toBe(30);
    await f.moveBy(0, 40, 16); // a flick: 70 + 2.5 dp/ms * 499 > 200
    expect(translateY()).toBe(70);
    await f.up();
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it('opens at its resting place again after it was swiped closed', async () => {
    const view = await render(sheetWith(true, () => {}));
    const f = await drag(title, 90);
    await f.up();
    await view.rerender(sheetWith(false, () => {}));
    await view.rerender(sheetWith(true, () => {}));
    expect(translateY()).toBe(0);
  });

  it('leaves the content below the header working', async () => {
    const onPress = jest.fn();
    await render(sheetWith(true, () => {}, <Text onPress={onPress}>row</Text>));
    expect(within(header()).queryByText('row')).toBeNull(); // the drag area is only the header
    await fireEvent.press(screen.getByText('row'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  // pr10-review step 7b: a sheet that must not be dismissed (a delete is in flight) ignores every way of closing it.
  describe('when not dismissible', () => {
    const openLocked = async () => {
      const onClose = jest.fn();
      await render(sheetWith(true, onClose, <Text>content</Text>, false));
      return onClose;
    };

    it('ignores a backdrop tap', async () => {
      const onClose = await openLocked();
      await fireEvent.press(screen.getByRole('button', { name: 'Zamknij', includeHiddenElements: true }));
      expect(onClose).not.toHaveBeenCalled();
    });

    it('ignores the system back button', async () => {
      const onClose = await openLocked();
      await fireEvent(screen.getByTestId('bottom-sheet-modal'), 'requestClose');
      expect(onClose).not.toHaveBeenCalled();
    });

    it('does not close on a fast downward flick and springs back with the finger velocity', async () => {
      const onClose = await openLocked();
      const f = finger(title);
      await f.down();
      await f.moveBy(0, 20, 16);
      mockWithSpring.mockClear();
      await f.up();
      expect(onClose).not.toHaveBeenCalled();
      expect(springTo(0).at(-1)?.velocity).toBeCloseTo(1250);
      expect(translateY()).toBe(0);
    });

    it('follows the finger past 60dp but springs back when released, without closing', async () => {
      const onClose = await openLocked();
      const f = await drag(title, 80);
      expect(translateY()).toBe(80);
      await f.up();
      expect(onClose).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(tokens.motion.duration.standard + 50);
      });
      expect(translateY()).toBe(0);
      expect(onClose).not.toHaveBeenCalled();
    });

    it('springs back at once with reduce motion', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
      const onClose = await openLocked();
      const f = await drag(title, 80);
      await f.up();
      expect(translateY()).toBe(0);
      expect(onClose).not.toHaveBeenCalled();
    });

    it('closes by swipe, backdrop and back button again once it becomes dismissible during its life', async () => {
      const onClose = jest.fn();
      const view = await render(sheetWith(true, onClose, <Text>content</Text>, false));
      await layoutSheet();
      await view.rerender(sheetWith(true, onClose, <Text>content</Text>, true));
      const f = await drag(title, 80);
      await f.up();
      expect(onClose).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByRole('button', { name: 'Zamknij' }));
      expect(onClose).toHaveBeenCalledTimes(2);
      await fireEvent(screen.getByTestId('bottom-sheet-modal'), 'requestClose');
      expect(onClose).toHaveBeenCalledTimes(3);
    });

    it('is locked again when it becomes non-dismissible during its life', async () => {
      const onClose = jest.fn();
      const view = await render(sheetWith(true, onClose));
      await view.rerender(sheetWith(true, onClose, <Text>content</Text>, false));
      const f = await drag(title, 80);
      await f.up();
      expect(onClose).not.toHaveBeenCalled();
    });
  });
});

// friends-edit step 5: an optional footer pinned under content that scrolls on its own.
describe('BottomSheet footer', () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const withFooter = (footer?: ReactNode) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <BottomSheet visible title="Tytuł" onClose={jest.fn()} footer={footer}>
        <Text>content</Text>
      </BottomSheet>
    </SafeAreaProvider>
  );

  it('shows the footer under the content, inside the sheet', async () => {
    await render(withFooter(<Text>footer</Text>));
    expect(within(screen.getByTestId('bottom-sheet')).getByText('footer')).toBeTruthy();
    expect(screen.getByText('content')).toBeTruthy();
  });

  it('scrolls the content on its own: the content is in a ScrollView and the footer is not', async () => {
    await render(withFooter(<Text>footer</Text>));
    const scroll = screen.getByTestId('bottom-sheet-scroll');
    expect(within(scroll).getByText('content')).toBeTruthy();
    expect(within(scroll).queryByText('footer')).toBeNull();
    const style = StyleSheet.flatten(scroll.props.style);
    expect(style.flexShrink === 1 || style.flex === 1).toBe(true); // it gives way, so the footer is never pushed off the sheet
  });

  it('keeps taps working with the keyboard open (the scroll area does not swallow the first tap)', async () => {
    await render(withFooter(<Text>footer</Text>));
    expect(screen.getByTestId('bottom-sheet-scroll').props.keyboardShouldPersistTaps).toBe('handled');
  });

  it('keeps the title row out of the scroll area, so the sheet can still be dragged from its header', async () => {
    await render(withFooter(<Text>footer</Text>));
    expect(within(screen.getByTestId('bottom-sheet-scroll')).queryByRole('header')).toBeNull();
    expect(within(screen.getByTestId('bottom-sheet-header')).getByRole('header', { name: 'Tytuł' })).toBeTruthy();
  });

  it('without a footer nothing changes: no ScrollView is added around the content', async () => {
    await render(withFooter());
    expect(screen.queryByTestId('bottom-sheet-scroll')).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toContain('RCTScrollView'); // no scroll view of any kind
    expect(screen.getByText('content')).toBeTruthy();
  });
});
