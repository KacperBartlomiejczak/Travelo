import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, Linking, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fetchAppTripUnlocked, unlockAppTrip } from '@/data/app-trip-unlock';
import { TripPlanCallError } from '@/data/trip-plan';
import { ProPaywall } from '@/features/pro/ProPaywall';
import i18n from '@/i18n';
import {
  customerInfoFixture,
  monthlyPackageFixture,
  offeringFixture,
  offeringsFixture,
  oneTripPackageFixture,
  PURCHASES_ERROR_CODE,
  purchasesError,
  purchaseAnswer,
  purchasesMock,
  yearlyPackageFixture,
} from '@/test/mock-purchases';
import { darkTheme, lightTheme } from '@/theme/theme';
import { layout, semantic, spacing } from '@/theme/tokens';

let mockOffline = false;
jest.mock('@/providers/BudgetSync', () => ({ useIsOffline: () => mockOffline }));
// The RevenueCat status: null until it answered for this session.
let mockPro: boolean | null = false;
let mockConfirmed = true;
jest.mock('@/providers/Purchases', () => ({ useIsPro: () => mockPro === true, useProStatus: () => mockPro, useIsProIdentityConfirmed: () => mockConfirmed }));
let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

// Jest's own window reports fontScale 2; tests set the scale they mean (1 = the normal layout, above 1.3 = large text).
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
// Internal key of the "payment not recorded yet" flag (src/hooks/useTripPro.ts); only the "no packages while waiting" case needs it.
const PAYMENT_WAITING_KEY = ['trip-pro-payment-waiting'];

const PRICE_ERROR = 'Nie udało się wczytać cen.';
const UNAVAILABLE = 'Zakup PRO jest teraz niedostępny.';
const RESTORE_NONE = 'Nie znaleźliśmy aktywnej subskrypcji.';
const PENDING = 'Płatność czeka na zatwierdzenie. Gdy sklep ją potwierdzi, naciśnij przycisk jeszcze raz, a podróż się odblokuje.';
const UNRECORDED = 'Masz opłacone PRO, które jeszcze się nie odblokowało. Spróbuj ponownie za chwilę, a użyjemy go w tej podróży.';
const OFFLINE = 'Połącz się z internetem, żeby odblokować PRO.';
const UNCONFIRMED = 'Nie udało się jeszcze potwierdzić Twojego konta. Spróbuj ponownie za chwilę.';
const FAILED = 'Nie udało się dokończyć zakupu. Jeśli sklep pobrał opłatę, spróbuj ponownie za chwilę: najpierw sprawdzimy wcześniejszą płatność.';
const SUB_PENDING = 'Płatność czeka na zatwierdzenie. Gdy sklep ją potwierdzi, PRO włączy się samo.';
const SUB_FAILED = 'Nie udało się dokończyć zakupu. Jeśli sklep pobrał opłatę, użyj „Przywróć zakupy”.';
const INACTIVE = 'Subskrypcja nie jest aktywna na tym koncie. Jeśli masz ją w sklepie, użyj „Przywróć zakupy”.';
const RESTORE_FAILED = 'Nie udało się przywrócić zakupów. Spróbuj ponownie za chwilę.';
const OPEN_FAILED = 'Nie udało się otworzyć linku. Spróbuj ponownie.';
const ALL_MESSAGES = [PRICE_ERROR, UNAVAILABLE, RESTORE_NONE, PENDING, UNRECORDED, OFFLINE, UNCONFIRMED, FAILED, SUB_PENDING, SUB_FAILED, INACTIVE, RESTORE_FAILED, OPEN_FAILED];

// The label of a plan card: name, price, the small line, and the badge when it has one, joined with ", ".
const ONE_LABEL = 'Jednorazowo, 5,99 $, tylko ta podróż';
const MONTHLY_LABEL = 'Miesięcznie, 9,99 $, miesięcznie';
const YEARLY_LABEL = 'Rocznie, 79,99 $, 6,67 $ / mies., Najlepsza oferta';
const ONE = /^Jednorazowo/;
const MONTHLY = /^Miesięcznie/;
const YEARLY = /^Rocznie/;

let seq = 0;
let TRIP_ID = '';
let client: QueryClient;
const unlockMock = jest.mocked(unlockAppTrip);

// Real timers: TanStack Query tells its observers on a zero-delay timer, so a few of them are waited out.
const settle = async () => {
  for (let round = 0; round < 4; round += 1) await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// `trip: false` is the paywall opened from Settings (no tripId).
async function setup({ visible = true, trip = true } = {}) {
  const onClose = jest.fn();
  const element = (shown: boolean) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}>
        <ProPaywall visible={shown} tripId={trip ? TRIP_ID : undefined} onClose={onClose} />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
  const view = await render(element(visible));
  await settle();
  return {
    onClose,
    show: async (shown: boolean) => {
      await view.rerender(element(shown));
      await settle();
    },
  };
}

const card = (name: string | RegExp) => screen.getByRole('radio', { name });
const proceed = () => screen.getByRole('button', { name: 'Kontynuuj' });
const restore = () => screen.getByRole('button', { name: 'Przywróć zakupy' });
const terms = () => screen.getByRole('link', { name: 'Regulamin' });
const privacy = () => screen.getByRole('link', { name: 'Prywatność' });
const close = () => screen.getByRole('button', { name: 'Zamknij' });
const pick = async (name: RegExp) => {
  await fireEvent.press(card(name));
};
const pressProceed = async () => {
  await fireEvent.press(proceed());
  await settle();
};
const buyOneTrip = async () => {
  await pick(ONE);
  await pressProceed();
};
const errorIcon = () => screen.queryByTestId('adjust-error-icon', { includeHiddenElements: true });
const said = (text: string) => jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.filter(([message]) => message === text).length;
const flat = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
const hidden = { includeHiddenElements: true };
const isChecked = (node: { props: { accessibilityState?: { checked?: boolean } } }) => node.props.accessibilityState?.checked === true;
// The node and its ancestors, nearest first, up to (not including) the node `until` accepts.
const chain = (node: { parent: unknown }, until: (candidate: { props: Record<string, unknown> }) => boolean) => {
  const found: { props: Record<string, unknown> }[] = [];
  for (let current = node as { props: Record<string, unknown>; parent: unknown } | null; current && !until(current); current = current.parent as typeof current) found.push(current);
  return found;
};
const styleOf = (node: { props: Record<string, unknown> }) => (StyleSheet.flatten(node.props.style as never) ?? {}) as Record<string, unknown>;
const order = (...texts: string[]) => {
  const tree = JSON.stringify(screen.toJSON());
  const at = texts.map((text) => tree.indexOf(text));
  at.forEach((position, index) => expect([texts[index], position]).not.toEqual([texts[index], -1]));
  expect(at).toEqual([...at].sort((a, b) => a - b));
};

beforeEach(async () => {
  seq += 1;
  TRIP_ID = `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
  client = new QueryClient();
  mockOffline = false;
  mockPro = false;
  mockConfirmed = true;
  mockScheme = 'light';
  mockFontScale = 1;
  await i18n.changeLanguage('pl');
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {}).mockClear();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined).mockClear();
  jest.mocked(fetchAppTripUnlocked).mockReset().mockResolvedValue(false);
  unlockMock.mockReset().mockResolvedValue('no_purchase');
});
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

describe('ProPaywall: content', () => {
  it('from a trip: the headline, the trip subline, six benefits in order, then the footer', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'Travelo PRO' })).toBeOnTheScreen();
    expect(screen.getByText('Dla tej podróży albo dla każdej, którą organizujesz.')).toBeOnTheScreen();
    const benefits = [
      'Konkretne miejscowości w planie',
      'Dostosowanie dnia, pory albo miejsca',
      'Miejsca z „Odkryj” w planie',
      'Przebudowa reszty dnia przez AI',
      'Odznaka PRO przy subskrypcji',
      'Wspierasz niezależną aplikację podróżniczą',
    ];
    for (const text of benefits) expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.queryByText('Wcześniejszy dostęp do nowości PRO')).toBeNull();
    order('Travelo PRO', 'Dla tej podróży albo dla każdej, którą organizujesz.', ...benefits, YEARLY_LABEL, 'Kontynuuj', 'Przywróć zakupy', 'Regulamin', 'Prywatność');
  });

  it('from Settings: its own subline and the badge on the profile, still six benefits', async () => {
    await setup({ trip: false });
    expect(screen.getByText('Działa w każdej podróży, którą organizujesz.')).toBeOnTheScreen();
    expect(screen.queryByText('Dla tej podróży albo dla każdej, którą organizujesz.')).toBeNull();
    expect(screen.getByText('Odznaka PRO na Twoim profilu')).toBeOnTheScreen();
    expect(screen.queryByText('Odznaka PRO przy subskrypcji')).toBeNull();
    for (const text of [
      'Konkretne miejscowości w planie',
      'Dostosowanie dnia, pory albo miejsca',
      'Miejsca z „Odkryj” w planie',
      'Przebudowa reszty dnia przez AI',
      'Wspierasz niezależną aplikację podróżniczą',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.queryByText('Wcześniejszy dostęp do nowości PRO')).toBeNull();
  });

  it('has the crown tile and the plane for decoration only, hidden from screen readers', async () => {
    await setup();
    expect(screen.queryByTestId('pro-paywall-crown')).toBeNull();
    expect(screen.getByTestId('pro-paywall-crown', hidden).props['aria-hidden']).toBe(true);
  });

  it('with a trip says under the button that one-time does not renew; from Settings that the subscription does', async () => {
    await setup();
    expect(screen.getByText("Jednorazowo: bez odnawiania. Subskrypcję anulujesz w każdej chwili.")).toBeOnTheScreen();
    expect(screen.queryByText('Odnawia się automatycznie. Anuluj w każdej chwili.')).toBeNull();
    await screen.unmount();
    await setup({ trip: false });
    expect(screen.getByText('Odnawia się automatycznie. Anuluj w każdej chwili.')).toBeOnTheScreen();
    expect(screen.queryByText(/bez odnawiania/)).toBeNull();
  });

  it('keeps the benefits in a scroll area without an indicator, and the footer outside of it', async () => {
    await setup();
    const benefits = screen.getByTestId('pro-paywall-benefits');
    expect(benefits.type).toBe('RCTScrollView');
    expect(benefits.props.showsVerticalScrollIndicator).toBe(false);
    expect(within(benefits).queryByRole('radio')).toBeNull();
    expect(within(benefits).queryByRole('button', { name: 'Kontynuuj' })).toBeNull();
    expect(within(benefits).getByText('Konkretne miejscowości w planie')).toBeOnTheScreen();
    expect(within(screen.getByTestId('pro-paywall-footer')).getByRole('button', { name: 'Kontynuuj' })).toBeOnTheScreen();
  });

  it('scrolls the benefits only when they do not fit', async () => {
    await setup();
    const benefits = screen.getByTestId('pro-paywall-benefits');
    await fireEvent(benefits, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 600 } } });
    await fireEvent(benefits, 'contentSizeChange', 300, 400);
    expect(screen.getByTestId('pro-paywall-benefits').props.scrollEnabled).toBe(false);
    await fireEvent(benefits, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 300 } } });
    await fireEvent(benefits, 'contentSizeChange', 300, 500);
    expect(screen.getByTestId('pro-paywall-benefits').props.scrollEnabled).toBe(true);
  });

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('%s: theme tokens for the panel, the headline, the main button', async (mode, theme) => {
    mockScheme = mode;
    await setup();
    expect(screen.getByTestId('pro-paywall-panel')).toHaveStyle({ backgroundColor: theme.background });
    expect(screen.getByRole('header', { name: 'Travelo PRO' })).toHaveStyle({ color: theme.textPrimary });
    expect(proceed()).toHaveStyle({ backgroundColor: theme.primary });
    expect(screen.queryByTestId('ai-button-gradient')).toBeNull();
  });

  it('reads in English and Indonesian', async () => {
    await i18n.changeLanguage('en');
    await setup();
    expect(screen.getByRole('header', { name: 'Travelo PRO' })).toBeOnTheScreen();
    expect(screen.getByText('For this trip or for every trip you organize.')).toBeOnTheScreen();
    expect(card('One-time, 5,99 $, this trip only')).toBeOnTheScreen();
    expect(card('Monthly, 9,99 $, per month')).toBeOnTheScreen();
    expect(card('Yearly, 79,99 $, 6,67 $ / month, Best value')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Restore purchases' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Close' })).toBeOnTheScreen();
    await screen.unmount();
    await i18n.changeLanguage('id');
    await setup();
    expect(screen.getByText('Untuk perjalanan ini atau untuk setiap perjalanan yang Anda selenggarakan.')).toBeOnTheScreen();
    expect(card('Sekali bayar, 5,99 $, perjalanan ini saja')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Lanjutkan' })).toBeOnTheScreen();
  });
});

describe('ProPaywall: close button', () => {
  it('is a 48 dp button called "Zamknij" that closes', async () => {
    const { onClose } = await setup();
    const button = flat(close());
    expect((button.width ?? button.minWidth) as number).toBeGreaterThanOrEqual(48);
    expect((button.height ?? button.minHeight) as number).toBeGreaterThanOrEqual(48);
    await fireEvent.press(close());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // trip-pro D4: no row of its own, so the sixth benefit fits above the footer on a normal phone.
  it('sits in the top right corner over the content, in no row of its own', async () => {
    await setup();
    const corner = chain(close(), (node) => node.props.testID === 'pro-paywall-offer').find((node) => styleOf(node).position === 'absolute');
    expect(corner).toBeDefined();
    expect(styleOf(corner!).top).toBeDefined();
    expect(styleOf(corner!)).not.toHaveProperty('left');
    expect(styleOf(corner!).right).toBeDefined();
    // The scroll area is the only flexible part of the offer: nothing is stacked above it.
    expect(styleOf(screen.getByTestId('pro-paywall-benefits'))).toMatchObject({ flex: 1 });
  });

  it('is still the first thing a screen reader meets, before the headline', async () => {
    await setup();
    order('Zamknij', 'Travelo PRO');
  });

  it('keeps the content a tight column: spacing[3] between the crown, the headline and the card', async () => {
    await setup();
    expect(styleOf({ props: { style: screen.getByTestId('pro-paywall-benefits').props.contentContainerStyle } })).toMatchObject({ gap: spacing[3] });
  });

  it('closes on the system back button too', async () => {
    const { onClose } = await setup();
    await fireEvent(screen.getByTestId('pro-paywall-modal'), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('is a transparent full-screen Modal of its own, over everything', async () => {
    await setup();
    expect(screen.getByTestId('pro-paywall-modal').props).toMatchObject({ visible: true, transparent: true, animationType: 'none', statusBarTranslucent: true });
    expect(screen.getByTestId('pro-paywall-panel').props.accessibilityViewIsModal).toBe(true);
  });
});

describe('ProPaywall: plan cards', () => {
  it('with a trip: three radios in a radiogroup, in the order one-time, monthly, yearly, with name, price, small line and badge in the label', async () => {
    await setup();
    const group = screen.getByTestId('pro-paywall-plans');
    expect(group.props.accessibilityRole).toBe('radiogroup');
    expect(screen.getAllByRole('radio').map((node) => node.props.accessibilityLabel)).toEqual([ONE_LABEL, MONTHLY_LABEL, YEARLY_LABEL]);
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
  });

  it('from Settings: two radios, monthly then yearly, never one-time', async () => {
    await setup({ trip: false });
    expect(screen.getAllByRole('radio').map((node) => node.props.accessibilityLabel)).toEqual([MONTHLY_LABEL, YEARLY_LABEL]);
    expect(purchasesMock.getOfferings).toHaveBeenCalledTimes(1);
  });

  it('from Settings reads the current offering, not the trip one', async () => {
    const current = offeringFixture('default', {
      monthly: { ...monthlyPackageFixture, product: { ...monthlyPackageFixture.product, priceString: '8,99 $' } } as never,
      annual: yearlyPackageFixture,
    });
    purchasesMock.getOfferings.mockResolvedValue(offeringsFixture({ current }));
    await setup({ trip: false });
    expect(card('Miesięcznie, 8,99 $, miesięcznie')).toBeOnTheScreen();
    await screen.unmount();
    await setup();
    expect(card(MONTHLY_LABEL)).toBeOnTheScreen();
  });

  it('selects yearly at first, and only yearly has the badge', async () => {
    await setup();
    expect([card(ONE), card(MONTHLY), card(YEARLY)].map(isChecked)).toEqual([false, false, true]);
    expect(screen.getAllByText('Najlepsza oferta')).toHaveLength(1);
    expect(within(card(YEARLY)).getByText('Najlepsza oferta')).toBeOnTheScreen();
  });

  it('moves the selection to the card that is pressed, one at a time', async () => {
    await setup();
    await pick(ONE);
    expect([card(ONE), card(MONTHLY), card(YEARLY)].map(isChecked)).toEqual([true, false, false]);
    await pick(MONTHLY);
    expect([card(ONE), card(MONTHLY), card(YEARLY)].map(isChecked)).toEqual([false, true, false]);
    await pick(YEARLY);
    expect([card(ONE), card(MONTHLY), card(YEARLY)].map(isChecked)).toEqual([false, false, true]);
  });

  it('shows only prices the store gave, never a fixed one', async () => {
    const trip = offeringFixture('trip', {
      oneTrip: { ...oneTripPackageFixture, product: { ...oneTripPackageFixture.product, priceString: '5,49 €' } } as never,
      monthly: { ...monthlyPackageFixture, product: { ...monthlyPackageFixture.product, priceString: '9,49 €' } } as never,
      annual: {
        ...yearlyPackageFixture,
        product: { ...yearlyPackageFixture.product, priceString: '75,00 €', pricePerMonthString: '6,25 €' },
      } as never,
    });
    purchasesMock.getOfferings.mockResolvedValue(offeringsFixture({ trip }));
    await setup();
    expect(card('Jednorazowo, 5,49 €, tylko ta podróż')).toBeOnTheScreen();
    expect(card('Miesięcznie, 9,49 €, miesięcznie')).toBeOnTheScreen();
    expect(card('Rocznie, 75,00 €, 6,25 € / mies., Najlepsza oferta')).toBeOnTheScreen();
    expect(screen.queryByText(/\$/)).toBeNull();
  });

  it.each([
    ['one-time', { monthly: monthlyPackageFixture, annual: yearlyPackageFixture }, [MONTHLY_LABEL, YEARLY_LABEL]],
    ['monthly', { oneTrip: oneTripPackageFixture, annual: yearlyPackageFixture }, [ONE_LABEL, YEARLY_LABEL]],
    ['yearly', { oneTrip: oneTripPackageFixture, monthly: monthlyPackageFixture }, [ONE_LABEL, MONTHLY_LABEL]],
  ])('a missing %s package has no card, the others stay', async (_name, packages, labels) => {
    purchasesMock.getOfferings.mockResolvedValue(offeringsFixture({ trip: offeringFixture('trip', packages) }));
    await setup();
    expect(screen.getAllByRole('radio').map((node) => node.props.accessibilityLabel)).toEqual(labels);
  });

  // ASSUMPTION (Kacper to confirm): without a yearly package the first card that is left is selected.
  it('without a yearly package the first card left is selected, and the button buys it', async () => {
    purchasesMock.getOfferings.mockResolvedValue(offeringsFixture({ trip: offeringFixture('trip', { oneTrip: oneTripPackageFixture, monthly: monthlyPackageFixture }) }));
    await setup();
    expect(isChecked(card(ONE))).toBe(true);
    expect(screen.queryByText('Najlepsza oferta')).toBeNull();
    unlockMock.mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('unlocked');
    await pressProceed();
    expect(purchasesMock.purchasePackage.mock.calls).toEqual([[oneTripPackageFixture]]);
  });

  // The badge is wider than its card (by up to spacing[2] a side), so "Najlepsza oferta" is not cut; the card's text is untouched.
  it('the badge is one line, padded with spacing[2], may stick out of its card by spacing[2] a side, and shrinks rather than cuts', async () => {
    await setup();
    const label = within(card(YEARLY)).getByText('Najlepsza oferta');
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.adjustsFontSizeToFit).toBe(true);
    expect(label.props.minimumFontScale).toBeGreaterThanOrEqual(0.75);
    expect(label.props.minimumFontScale).toBeLessThanOrEqual(0.85);
    expect(label.props.ellipsizeMode).not.toBe('tail');
    const around = chain(label as never, (node) => node.props.accessibilityLabel === YEARLY_LABEL);
    expect(around.some((node) => styleOf(node).paddingHorizontal === spacing[2])).toBe(true);
    const bleed = around.find((node) => styleOf(node).left === -spacing[2] && styleOf(node).right === -spacing[2]);
    expect(bleed).toBeDefined();
    // Never past the screen edge: the gutter is wider than the bleed.
    expect(Math.min(layout.compactGutter, layout.screenGutter)).toBeGreaterThanOrEqual(spacing[2]);
  });

  it('every card is at least 44 dp high', async () => {
    await setup();
    for (const node of screen.getAllByRole('radio')) {
      const style = flat(node);
      const slop = (node.props.hitSlop as { top?: number; bottom?: number } | undefined) ?? {};
      expect(((style.minHeight ?? style.height ?? 0) as number) + (slop.top ?? 0) + (slop.bottom ?? 0)).toBeGreaterThanOrEqual(44);
    }
  });
});

// design-context.md "Dynamic type": at 1.3x the cards grow, they do not shrink or cut. Jest's own fontScale is 2, so it is set here.
describe('ProPaywall: large text', () => {
  const plans = () => screen.getByTestId('pro-paywall-plans');

  it.each([[1], [1.3]])('at %s the cards stand side by side, one line each, shrinking before they cut', async (scale) => {
    mockFontScale = scale;
    await setup();
    expect(styleOf(plans()).flexDirection).toBe('row');
    for (const text of ['Jednorazowo', '5,99 $']) {
      const node = within(card(ONE)).getByText(text);
      expect(node.props.numberOfLines).toBe(1);
      expect(node.props.adjustsFontSizeToFit).toBe(true);
    }
  });

  it.each([[1.31], [1.5], [2]])('above 1.3 (%s) the cards stack in a column at full width and their text wraps and grows', async (scale) => {
    mockFontScale = scale;
    await setup();
    expect(styleOf(plans()).flexDirection).toBe('column');
    for (const node of screen.getAllByRole('radio')) {
      const style = styleOf(node);
      expect(style.width === '100%' || style.alignSelf === 'stretch').toBe(true);
      expect(style.maxHeight).toBeUndefined();
      expect(((style.minHeight ?? 0) as number) >= 44).toBe(true);
    }
    for (const text of ['Jednorazowo', '5,99 $', 'tylko ta podróż']) {
      const node = within(card(ONE)).getByText(text);
      expect(node.props.numberOfLines).toBeUndefined();
      expect(node.props.adjustsFontSizeToFit).toBeFalsy();
    }
  });

  it.each([[1], [1.5]])('at %s the yearly card keeps its turning border and its badge, and stays the selected one', async (scale) => {
    mockFontScale = scale;
    await setup();
    expect(screen.getAllByTestId('spinning-border', hidden)).toHaveLength(1);
    expect(within(card(YEARLY)).getByText('Najlepsza oferta')).toBeOnTheScreen();
    expect(screen.getAllByText('Najlepsza oferta')).toHaveLength(1);
    expect(isChecked(card(YEARLY))).toBe(true);
  });

  it.each([
    [1, 'row'],
    [1.3, 'row'],
    [1.5, 'column'],
  ] as const)('the skeleton at %s is a %s of cards, like the cards', async (scale, direction) => {
    mockFontScale = scale;
    purchasesMock.getOfferings.mockReturnValue(new Promise(() => {}));
    await setup();
    expect(styleOf(screen.getByTestId('pro-paywall-skeletons', hidden)).flexDirection).toBe(direction);
    expect(screen.getAllByTestId('pro-paywall-skeleton-card', hidden)).toHaveLength(3);
  });
});

describe('ProPaywall: only while open', () => {
  it('reads nothing and mounts nothing until it is opened', async () => {
    const { show } = await setup({ visible: false });
    expect(purchasesMock.getOfferings).not.toHaveBeenCalled();
    expect(screen.queryByRole('header', { name: 'Travelo PRO' })).toBeNull();
    expect(screen.queryByTestId('pro-paywall-modal')).toBeNull();
    await show(true);
    expect(purchasesMock.getOfferings).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('header', { name: 'Travelo PRO' })).toBeOnTheScreen();
  });

  it('every opening starts clean: yearly selected, no old message', async () => {
    mockConfirmed = false;
    const { show } = await setup();
    await pick(MONTHLY);
    await pressProceed();
    expect(screen.getByText(UNCONFIRMED)).toBeOnTheScreen();
    await show(false);
    await show(true);
    expect(screen.queryByText(UNCONFIRMED)).toBeNull();
    expect(isChecked(card(YEARLY))).toBe(true);
    expect(isChecked(card(MONTHLY))).toBe(false);
  });
});

describe('ProPaywall: states', () => {
  it('while the prices load: skeleton cards (three with a trip), no radios, the button busy and disabled, the links work', async () => {
    purchasesMock.getOfferings.mockReturnValue(new Promise(() => {}));
    await setup();
    expect(screen.getAllByTestId('pro-paywall-skeleton-card', hidden)).toHaveLength(3);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(proceed()).toBeDisabled();
    expect(proceed().props.accessibilityState).toMatchObject({ busy: true });
    expect(terms()).toBeEnabled();
    expect(privacy()).toBeEnabled();
  });

  it('from Settings the skeleton has two cards', async () => {
    purchasesMock.getOfferings.mockReturnValue(new Promise(() => {}));
    await setup({ trip: false });
    expect(screen.getAllByTestId('pro-paywall-skeleton-card', hidden)).toHaveLength(2);
  });

  it('when the prices fail: a message with an error icon and retry, the button disabled, no skeleton; retry loads them', async () => {
    purchasesMock.getOfferings.mockRejectedValueOnce(new Error('store down'));
    await setup();
    expect(screen.getByText(PRICE_ERROR)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(screen.queryAllByTestId('pro-paywall-skeleton-card', hidden)).toHaveLength(0);
    expect(proceed()).toBeDisabled();
    expect(screen.queryByRole('radio')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    await settle();
    expect(screen.queryByText(PRICE_ERROR)).toBeNull();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(proceed()).toBeEnabled();
    expect(purchasesMock.getOfferings).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['the offering is missing', () => offeringsFixture({ trip: null })],
    ['every package is missing', () => offeringsFixture({ trip: offeringFixture('trip', {}) })],
  ])('when %s: the "unavailable" text, no cards, the button disabled', async (_name, answer) => {
    purchasesMock.getOfferings.mockResolvedValue(answer());
    await setup();
    expect(screen.getByText(UNAVAILABLE)).toBeOnTheScreen();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(proceed()).toBeDisabled();
    expect(screen.queryByText(PRICE_ERROR)).toBeNull();
  });

  it('from Settings with no current offering it is unavailable too', async () => {
    purchasesMock.getOfferings.mockResolvedValue(offeringsFixture({ current: null }));
    await setup({ trip: false });
    expect(screen.getByText(UNAVAILABLE)).toBeOnTheScreen();
    expect(proceed()).toBeDisabled();
  });

  it('offline: the offline text and the main button disabled', async () => {
    mockOffline = true;
    await setup();
    expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(proceed()).toBeDisabled();
  });

  it('has none of the messages when everything is known and enabled', async () => {
    await setup();
    expect(proceed()).toBeEnabled();
    for (const text of ALL_MESSAGES) expect(screen.queryByText(text)).toBeNull();
    expect(errorIcon()).toBeNull();
  });

  it('puts the message right under the button, above the renewal line', async () => {
    mockOffline = true;
    await setup();
    order('Kontynuuj', OFFLINE, 'Jednorazowo: bez odnawiania', 'Przywróć zakupy');
  });
});

describe('ProPaywall: a payment waiting for the server', () => {
  it('shows "finish", works without any package, and says why', async () => {
    client.setQueryData(PAYMENT_WAITING_KEY, [TRIP_ID]);
    purchasesMock.getOfferings.mockResolvedValue(offeringsFixture({ trip: null }));
    await setup();
    expect(screen.getByText(UNRECORDED)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Dokończ odblokowanie' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Kontynuuj' })).toBeNull();
    expect(screen.queryByText(UNAVAILABLE)).toBeNull();
  });

  it('"finish" asks only the server and never pays twice', async () => {
    unlockMock.mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('unlocked');
    await setup();
    await buyOneTrip();
    expect(purchasesMock.purchasePackage).toHaveBeenCalledTimes(1);
    expect(screen.getByText(UNRECORDED)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kontynuuj' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Dokończ odblokowanie' }));
    await settle();
    expect(purchasesMock.purchasePackage).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('header', { name: 'PRO odblokowane' })).toBeOnTheScreen();
  });

  it('selects the one-time card at first while a payment waits, and the others still subscribe', async () => {
    client.setQueryData(PAYMENT_WAITING_KEY, [TRIP_ID]);
    await setup();
    expect([card(ONE), card(MONTHLY), card(YEARLY)].map(isChecked)).toEqual([true, false, false]);
    expect(screen.getByRole('button', { name: 'Dokończ odblokowanie' })).toBeEnabled();
    await pick(YEARLY);
    expect(screen.queryByRole('button', { name: 'Dokończ odblokowanie' })).toBeNull();
    expect(screen.queryByText(UNRECORDED)).toBeNull();
    await pressProceed();
    expect(purchasesMock.purchasePackage.mock.calls).toEqual([[yearlyPackageFixture]]);
    expect(unlockMock).not.toHaveBeenCalled();
  });

  it('"finish" returns when the one-time card is selected again', async () => {
    client.setQueryData(PAYMENT_WAITING_KEY, [TRIP_ID]);
    await setup();
    await pick(MONTHLY);
    await pick(ONE);
    expect(screen.getByRole('button', { name: 'Dokończ odblokowanie' })).toBeEnabled();
  });

  it('does not show "finish" from Settings, where no trip waits', async () => {
    client.setQueryData(PAYMENT_WAITING_KEY, [TRIP_ID]);
    await setup({ trip: false });
    expect(screen.queryByRole('button', { name: 'Dokończ odblokowanie' })).toBeNull();
    expect(proceed()).toBeEnabled();
    expect(screen.queryByText(UNRECORDED)).toBeNull();
  });
});

describe('ProPaywall: buying PRO for one trip', () => {
  it('while buying: busy, everything else disabled, nothing closes it, a second tap buys once', async () => {
    const payment = deferred<unknown>();
    purchasesMock.purchasePackage.mockReturnValue(payment.promise);
    const { onClose } = await setup();
    await pick(ONE);
    await pressProceed();
    expect(proceed()).toBeDisabled();
    expect(proceed().props.accessibilityState).toMatchObject({ busy: true });
    for (const node of screen.getAllByRole('radio')) expect(node).toBeDisabled();
    expect(restore()).toBeDisabled();
    expect(terms()).toBeDisabled();
    expect(privacy()).toBeDisabled();
    expect(close()).toBeDisabled();
    await fireEvent.press(proceed());
    await settle();
    expect(purchasesMock.purchasePackage).toHaveBeenCalledTimes(1);
    await fireEvent.press(close());
    await fireEvent(screen.getByTestId('pro-paywall-modal'), 'requestClose');
    expect(onClose).not.toHaveBeenCalled();
    payment.resolve({});
    await settle();
  });

  it('asks the store with the package it showed, records the payment, and shows the trip welcome in the same modal', async () => {
    unlockMock.mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('unlocked');
    const { onClose } = await setup();
    await buyOneTrip();
    expect(purchasesMock.purchasePackage.mock.calls).toEqual([[oneTripPackageFixture]]);
    expect(unlockMock.mock.calls).toEqual([[TRIP_ID], [TRIP_ID]]);
    expect(screen.getByRole('header', { name: 'PRO odblokowane' })).toBeOnTheScreen();
    expect(screen.getByText('Funkcje PRO działają już w tej podróży.')).toBeOnTheScreen();
    expect(screen.getAllByTestId('pro-paywall-modal')).toHaveLength(1);
    expect(within(screen.getByTestId('pro-paywall-modal')).getByTestId('pro-welcome-screen')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Travelo PRO' })).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(said('PRO odblokowane')).toBe(1);
    // Our own purchase does not close it by itself; "Gotowe" does.
    expect(onClose).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Gotowe' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a payment found unused on the server unlocks without opening the store', async () => {
    unlockMock.mockResolvedValueOnce('unlocked');
    await setup();
    await buyOneTrip();
    expect(purchasesMock.purchasePackage).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'PRO odblokowane' })).toBeOnTheScreen();
  });

  it('cancelling says nothing and leaves everything working', async () => {
    purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR));
    await setup();
    await buyOneTrip();
    for (const text of ALL_MESSAGES) expect(screen.queryByText(text)).toBeNull();
    expect(errorIcon()).toBeNull();
    expect(proceed()).toBeEnabled();
    expect(card(ONE)).toBeEnabled();
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });

  it('a payment waiting for approval is a calm note, not an error, and the button keeps working', async () => {
    purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR));
    await setup();
    await buyOneTrip();
    const note = screen.getByText(PENDING);
    expect(note).toBeOnTheScreen();
    expect(errorIcon()).toBeNull();
    expect(note).not.toHaveStyle({ color: semantic.error.light });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(proceed()).toBeEnabled();
    expect(said(PENDING)).toBe(1);
  });

  it.each([
    ['the server cannot be reached', () => unlockMock.mockRejectedValue(new TripPlanCallError('offline', 'x')), OFFLINE],
    ['the account is not confirmed yet', () => (mockConfirmed = false), UNCONFIRMED],
    ['the server fails', () => unlockMock.mockRejectedValue(new TripPlanCallError('failed', 'x')), FAILED],
    ['the store fails', () => purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR)), FAILED],
  ])('says the right thing as an error, once, when %s', async (_, arrange, text) => {
    arrange();
    await setup();
    await buyOneTrip();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(said(text)).toBe(1);
    expect(proceed()).toBeEnabled();
    for (const other of ALL_MESSAGES.filter((message) => message !== text)) expect(screen.queryByText(other)).toBeNull();
  });

  it('a payment the server did not record: the "waiting" text, then "finish"', async () => {
    unlockMock.mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('no_purchase');
    await setup();
    await buyOneTrip();
    expect(screen.getByText(UNRECORDED)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Dokończ odblokowanie' })).toBeEnabled();
  });

  it('the failed text does not promise that nothing was charged', async () => {
    unlockMock.mockRejectedValue(new TripPlanCallError('failed', 'x'));
    await setup();
    await buyOneTrip();
    expect(screen.queryByText(/nic nie pobrano|nie pobrano/i)).toBeNull();
  });

  it('every attempt is announced once, so the same text said twice is heard twice', async () => {
    mockConfirmed = false;
    await setup();
    await pressProceed();
    expect(said(UNCONFIRMED)).toBe(1);
    await pressProceed();
    expect(said(UNCONFIRMED)).toBe(2);
  });

  it('a new attempt clears the old message', async () => {
    unlockMock.mockRejectedValueOnce(new TripPlanCallError('failed', 'x'));
    const payment = deferred<unknown>();
    purchasesMock.purchasePackage.mockReturnValue(payment.promise);
    await setup();
    await buyOneTrip();
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    await pressProceed();
    expect(screen.queryByText(FAILED)).toBeNull();
    payment.resolve({});
    await settle();
  });
});

describe('ProPaywall: subscribing', () => {
  it('from a trip, yearly is bought by the main button without a word to the trip server, and shows the subscription welcome', async () => {
    const { onClose } = await setup();
    await pressProceed();
    expect(purchasesMock.purchasePackage.mock.calls).toEqual([[yearlyPackageFixture]]);
    expect(unlockMock).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Witaj w Travelo PRO' })).toBeOnTheScreen();
    expect(within(screen.getByTestId('pro-paywall-modal')).getByTestId('pro-welcome-screen')).toBeOnTheScreen();
    expect(said('Witaj w Travelo PRO')).toBe(1);
    expect(onClose).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Super!' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('buys the monthly package when monthly is selected', async () => {
    await setup();
    await pick(MONTHLY);
    await pressProceed();
    expect(purchasesMock.purchasePackage.mock.calls).toEqual([[monthlyPackageFixture]]);
  });

  it('from Settings it is the same, with the subscription welcome', async () => {
    const { onClose } = await setup({ trip: false });
    await pressProceed();
    expect(purchasesMock.purchasePackage.mock.calls).toEqual([[yearlyPackageFixture]]);
    expect(screen.getByRole('header', { name: 'Witaj w Travelo PRO' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Super!' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('while subscribing: busy, everything else disabled, nothing closes it, a second tap buys once', async () => {
    const payment = deferred<unknown>();
    purchasesMock.purchasePackage.mockReturnValue(payment.promise);
    const { onClose } = await setup();
    await pressProceed();
    expect(proceed()).toBeDisabled();
    expect(proceed().props.accessibilityState).toMatchObject({ busy: true });
    for (const node of screen.getAllByRole('radio')) expect(node).toBeDisabled();
    expect(restore()).toBeDisabled();
    expect(terms()).toBeDisabled();
    expect(close()).toBeDisabled();
    await fireEvent.press(proceed());
    await settle();
    expect(purchasesMock.purchasePackage).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByTestId('pro-paywall-modal'), 'requestClose');
    expect(onClose).not.toHaveBeenCalled();
    payment.resolve(purchaseAnswer(yearlyPackageFixture));
    await settle();
  });

  it('cancelling says nothing', async () => {
    purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR));
    await setup();
    await pressProceed();
    for (const text of ALL_MESSAGES) expect(screen.queryByText(text)).toBeNull();
    expect(proceed()).toBeEnabled();
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });

  it('a payment waiting for approval is a calm note that says PRO turns on by itself, announced once, and the button keeps working', async () => {
    purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR));
    await setup();
    await pressProceed();
    expect(screen.getByText(SUB_PENDING)).toBeOnTheScreen();
    expect(screen.queryByText(PENDING)).toBeNull();
    expect(errorIcon()).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(proceed()).toBeEnabled();
    expect(said(SUB_PENDING)).toBe(1);
  });

  it.each([
    ['the phone is offline', () => (mockOffline = true), OFFLINE],
    ['the account is not confirmed yet', () => (mockConfirmed = false), UNCONFIRMED],
  ])('says so as an error, once, and opens no store when %s', async (_, arrange, text) => {
    arrange();
    await setup();
    // Offline disables the button; the text is there at once, the press is for the unconfirmed case.
    if (!mockOffline) await pressProceed();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(purchasesMock.purchasePackage).not.toHaveBeenCalled();
    if (!mockOffline) expect(said(text)).toBe(1);
  });

  // A Google account can own the subscription through another Travelo account: the purchase "goes through" without PRO here.
  it.each([
    ['the answer has no travelo_pro entitlement', () => purchasesMock.purchasePackage.mockResolvedValue(purchaseAnswer(yearlyPackageFixture, { pro: false }))],
    ['the store says it is already owned', () => purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR))],
  ])('when %s: no welcome, stays open, an error that points to "Restore purchases", everything enabled again', async (_label, arrange) => {
    arrange();
    const { onClose } = await setup();
    await pressProceed();
    expect(screen.getByText(INACTIVE)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(said(INACTIVE)).toBe(1);
    expect(screen.queryByRole('header', { name: 'Witaj w Travelo PRO' })).toBeNull();
    expect(screen.queryByTestId('pro-welcome-screen', hidden)).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(proceed()).toBeEnabled();
    expect(restore()).toBeEnabled();
    expect(terms()).toBeEnabled();
    expect(close()).toBeEnabled();
    for (const node of screen.getAllByRole('radio')) expect(node).toBeEnabled();
  });

  it('after "inactive" the paywall closes when PRO does arrive from elsewhere', async () => {
    purchasesMock.purchasePackage.mockResolvedValue(purchaseAnswer(yearlyPackageFixture, { pro: false }));
    const { onClose, show } = await setup();
    await pressProceed();
    mockPro = true;
    await show(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a store error is an error that points to "Restore purchases", announced once, and everything works again', async () => {
    purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR));
    await setup();
    await pressProceed();
    expect(screen.getByText(SUB_FAILED)).toBeOnTheScreen();
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(errorIcon()).toBeTruthy();
    expect(said(SUB_FAILED)).toBe(1);
    expect(proceed()).toBeEnabled();
    expect(card(YEARLY)).toBeEnabled();
  });
});

describe('ProPaywall: restore', () => {
  it('PRO found: restores and closes, without the welcome', async () => {
    purchasesMock.restorePurchases.mockResolvedValue(customerInfoFixture({ pro: true }));
    const { onClose } = await setup();
    await fireEvent.press(restore());
    await settle();
    expect(purchasesMock.restorePurchases).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('pro-welcome-screen')).toBeNull();
    expect(unlockMock).not.toHaveBeenCalled();
  });

  it('nothing found: says so, stays open, announced once', async () => {
    const { onClose } = await setup();
    await fireEvent.press(restore());
    await settle();
    expect(screen.getByText(RESTORE_NONE)).toBeOnTheScreen();
    expect(said(RESTORE_NONE)).toBe(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(restore()).toBeEnabled();
  });

  it('an error: says the failed text as an error, once, and works again', async () => {
    purchasesMock.restorePurchases.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.NETWORK_ERROR));
    const { onClose } = await setup();
    await fireEvent.press(restore());
    await settle();
    expect(screen.getByText(RESTORE_FAILED)).toBeOnTheScreen();
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(errorIcon()).toBeTruthy();
    expect(said(RESTORE_FAILED)).toBe(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(restore()).toBeEnabled();
  });

  it.each([
    ['offline', () => (mockOffline = true), OFFLINE],
    ['unconfirmed', () => (mockConfirmed = false), UNCONFIRMED],
  ])('%s: says so, as an error, and never calls the store', async (_name, arrange, text) => {
    arrange();
    const { onClose } = await setup();
    await fireEvent.press(restore());
    await settle();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(purchasesMock.restorePurchases).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('offline wins over unconfirmed', async () => {
    mockOffline = true;
    mockConfirmed = false;
    await setup();
    await fireEvent.press(restore());
    await settle();
    expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
    expect(screen.queryByText(UNCONFIRMED)).toBeNull();
  });

  it('is never started by anything but a press on it', async () => {
    await setup();
    await pressProceed();
    await settle();
    expect(purchasesMock.restorePurchases).not.toHaveBeenCalled();
  });

  it('while restoring: busy, one call for two taps, everything else disabled, nothing closes it', async () => {
    const restoring = deferred<unknown>();
    purchasesMock.restorePurchases.mockReturnValue(restoring.promise);
    const { onClose } = await setup();
    await fireEvent.press(restore());
    await fireEvent.press(restore());
    await settle();
    expect(purchasesMock.restorePurchases).toHaveBeenCalledTimes(1);
    expect(restore().props.accessibilityState).toMatchObject({ busy: true });
    expect(restore()).toBeDisabled();
    expect(proceed()).toBeDisabled();
    for (const node of screen.getAllByRole('radio')) expect(node).toBeDisabled();
    expect(terms()).toBeDisabled();
    expect(privacy()).toBeDisabled();
    expect(close()).toBeDisabled();
    await fireEvent(screen.getByTestId('pro-paywall-modal'), 'requestClose');
    expect(onClose).not.toHaveBeenCalled();
    restoring.resolve(customerInfoFixture({ pro: false }));
    await settle();
  });

  it('a new attempt clears the old message', async () => {
    await setup();
    await fireEvent.press(restore());
    await settle();
    expect(screen.getByText(RESTORE_NONE)).toBeOnTheScreen();
    purchasesMock.restorePurchases.mockReturnValue(new Promise(() => {}));
    await fireEvent.press(restore());
    await settle();
    expect(screen.queryByText(RESTORE_NONE)).toBeNull();
  });
});

describe('ProPaywall: terms and privacy', () => {
  it.each([
    ['pl', 'https://gettravelo.app/terms.pl', 'https://gettravelo.app/privacy-policy.pl'],
    ['en', 'https://gettravelo.app/terms.en', 'https://gettravelo.app/privacy-policy.en'],
    ['id', 'https://gettravelo.app/terms.id', 'https://gettravelo.app/privacy-policy.id'],
  ])('open the pages in the app language (%s)', async (language, termsUrl, privacyUrl) => {
    await i18n.changeLanguage(language);
    await setup();
    await fireEvent.press(screen.getAllByRole('link')[0]!);
    await fireEvent.press(screen.getAllByRole('link')[1]!);
    expect(jest.mocked(Linking.openURL).mock.calls).toEqual([[termsUrl], [privacyUrl]]);
  });

  it('a page that cannot be opened says so in the message slot, as an error, and a new press clears it', async () => {
    jest.mocked(Linking.openURL).mockRejectedValueOnce(new Error('no browser'));
    await setup();
    await fireEvent.press(terms());
    await settle();
    expect(screen.getByText(OPEN_FAILED)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    order('Kontynuuj', OPEN_FAILED, 'Jednorazowo: bez odnawiania');
    await fireEvent.press(privacy());
    await settle();
    expect(screen.queryByText(OPEN_FAILED)).toBeNull();
  });

  it('are links, in the order restore, terms, privacy, each with a touch target of 44 dp or more', async () => {
    await setup();
    expect(screen.getAllByRole('link').map((node) => node.props.accessibilityLabel)).toEqual(['Regulamin', 'Prywatność']);
    for (const node of [restore(), terms(), privacy()]) {
      const style = flat(node);
      const slop = (node.props.hitSlop as { top?: number; bottom?: number } | number | undefined) ?? {};
      const extra = typeof slop === 'number' ? slop * 2 : (slop.top ?? 0) + (slop.bottom ?? 0);
      expect(((style.minHeight ?? style.height ?? 0) as number) + extra).toBeGreaterThanOrEqual(44);
    }
  });
});

describe('ProPaywall: the yearly border', () => {
  it('surrounds the yearly card only, selected or not', async () => {
    await setup();
    expect(screen.getAllByTestId('spinning-border', hidden)).toHaveLength(1);
    await pick(MONTHLY);
    const border = screen.getByTestId('spinning-border', hidden);
    expect(screen.getAllByTestId('spinning-border', hidden)).toHaveLength(1);
    // The card is inside the border, or the border inside the card.
    const around = within(border).queryByRole('radio', { name: YEARLY });
    const inside = within(card(YEARLY)).queryByTestId('spinning-border', hidden);
    expect(around ?? inside).toBeTruthy();
  });

  it('is not drawn at all while the prices are not there', async () => {
    purchasesMock.getOfferings.mockReturnValue(new Promise(() => {}));
    await setup();
    expect(screen.queryByTestId('spinning-border', hidden)).toBeNull();
  });
});

describe('ProPaywall: closes itself when something else turns PRO', () => {
  it('a trip turned PRO while it is open, not by our purchase', async () => {
    const { onClose, show } = await setup();
    expect(onClose).not.toHaveBeenCalled();
    mockPro = true;
    await show(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the account turned PRO while it is open from Settings', async () => {
    const { onClose, show } = await setup({ trip: false });
    mockPro = true;
    await show(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open when it was PRO on opening (the server said pro_required)', async () => {
    mockPro = true;
    const { onClose, show } = await setup();
    await show(true);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Travelo PRO' })).toBeOnTheScreen();
  });

  it('does not close for a trip that stays locked', async () => {
    const { onClose, show } = await setup();
    await show(true);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes for a subscription bought elsewhere after a cancelled purchase in the same opening', async () => {
    purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR));
    const { onClose, show } = await setup();
    await buyOneTrip();
    expect(onClose).not.toHaveBeenCalled();
    mockPro = true;
    await show(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('never closes while our own purchase runs, nor while its welcome shows, only on "Super!"', async () => {
    const payment = deferred<unknown>();
    purchasesMock.purchasePackage.mockReturnValue(payment.promise);
    const { onClose, show } = await setup();
    await pressProceed();
    mockPro = true;
    await show(true);
    expect(onClose).not.toHaveBeenCalled();
    payment.resolve(purchaseAnswer(yearlyPackageFixture));
    await settle();
    await show(true);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Witaj w Travelo PRO' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Super!' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('never closes while a restore runs', async () => {
    const restoring = deferred<unknown>();
    purchasesMock.restorePurchases.mockReturnValue(restoring.promise);
    const { onClose, show } = await setup();
    await fireEvent.press(restore());
    mockPro = true;
    await show(true);
    expect(onClose).not.toHaveBeenCalled();
    restoring.resolve(customerInfoFixture({ pro: true }));
    await settle();
  });
});
