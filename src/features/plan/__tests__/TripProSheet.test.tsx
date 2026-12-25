import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AccessibilityInfo } from 'react-native';
import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fetchAppTripUnlocked, unlockAppTrip } from '@/data/app-trip-unlock';
import { TripPlanCallError } from '@/data/trip-plan';
import i18n from '@/i18n';
import { PURCHASES_ERROR_CODE, purchasesError, purchasesMock, tripProProductFixture } from '@/test/mock-purchases';
import { lightTheme } from '@/theme/theme';
import { semantic } from '@/theme/tokens';

import { TripProSheet } from '../TripProSheet';

// useRefetchOnReconnect lives in useTripPlan, whose app modules build the Supabase client.
jest.mock('@/data/app-trip-plan', () => ({}));
jest.mock('@/data/app-local-store', () => ({ appLocalStore: jest.fn() }));
jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), router: { push: jest.fn() } }));
let mockOffline = false;
jest.mock('@/providers/BudgetSync', () => ({ useIsOffline: () => mockOffline }));
// The RevenueCat status: null until it answered for this session.
let mockPro: boolean | null = false;
let mockConfirmed = true;
jest.mock('@/providers/Purchases', () => ({ useIsPro: () => mockPro === true, useProStatus: () => mockPro, useIsProIdentityConfirmed: () => mockConfirmed }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
// Internal key of the "payment not recorded yet" flag (src/hooks/useTripPro.ts); only the "no product while waiting" case needs it.
const PAYMENT_WAITING_KEY = ['trip-pro-payment-waiting'];

const PRICE_ERROR = 'Nie udało się wczytać ceny.';
const PENDING = 'Płatność czeka na zatwierdzenie. Gdy sklep ją potwierdzi, naciśnij przycisk jeszcze raz, a podróż się odblokuje.';
const UNRECORDED = 'Masz opłacone PRO, które jeszcze się nie odblokowało. Spróbuj ponownie za chwilę, a użyjemy go w tej podróży.';
const UNAVAILABLE = 'Zakup dla jednej podróży jest teraz niedostępny.';
const OFFLINE = 'Połącz się z internetem, żeby odblokować PRO.';
const UNCONFIRMED = 'Nie udało się jeszcze potwierdzić Twojego konta. Spróbuj ponownie za chwilę.';
const FAILED = 'Nie udało się dokończyć zakupu. Jeśli sklep pobrał opłatę, spróbuj ponownie za chwilę: najpierw sprawdzimy wcześniejszą płatność.';
const PAYWALL_ERROR = 'Nie udało się otworzyć oferty. Spróbuj ponownie.';
const ALL_MESSAGES = [PRICE_ERROR, PENDING, UNRECORDED, UNAVAILABLE, OFFLINE, UNCONFIRMED, FAILED, PAYWALL_ERROR];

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
  const promise = new Promise<T>((res) => (resolve = res));
  return { promise, resolve };
}

async function setup({ visible = true } = {}) {
  const onClose = jest.fn();
  const element = (shown: boolean) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}>
        <TripProSheet tripId={TRIP_ID} visible={shown} onClose={onClose} />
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

const BUY = 'Odblokuj za 20,00 zł';
const buy = () => screen.getByRole('button', { name: BUY });
const subscribe = () => screen.getByRole('button', { name: 'Zobacz subskrypcję' });
// The buy button whatever it says (its label while the price is missing is not fixed): the one button that is none of the others.
const OTHERS = ['Zamknij', 'Zobacz subskrypcję', 'Spróbuj ponownie', 'Gotowe'];
const buyAnyLabel = () => {
  const found = screen.getAllByRole('button').filter((node) => !OTHERS.includes(node.props.accessibilityLabel));
  expect(found).toHaveLength(1);
  return found[0]!;
};
const pressBuy = async () => {
  await fireEvent.press(buy());
  await settle();
};
const errorIcon = () => screen.queryByTestId('adjust-error-icon', { includeHiddenElements: true });
const said = (text: string) => jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.filter(([message]) => message === text).length;

beforeEach(async () => {
  seq += 1;
  TRIP_ID = `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
  client = new QueryClient();
  mockOffline = false;
  mockPro = false;
  mockConfirmed = true;
  await i18n.changeLanguage('pl');
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {}).mockClear();
  jest.mocked(router.push).mockClear();
  jest.mocked(fetchAppTripUnlocked).mockReset().mockResolvedValue(false);
  unlockMock.mockReset().mockResolvedValue('no_purchase');
  jest.mocked(RevenueCatUI.presentPaywall).mockReset().mockResolvedValue(PAYWALL_RESULT.CANCELLED);
});
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

describe('TripProSheet: content', () => {
  it('says what PRO gives, then "this trip only" with the store price, then "all trips" with the subscription', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'Odblokuj PRO' })).toBeOnTheScreen();
    for (const text of [
      'Z PRO w planie podróży:',
      'wybierzesz konkretne miejscowości',
      'dostosujesz dni, pory i miejsca',
      'dodasz miejsca z „Odkryj”',
      'przebudujesz resztę dnia',
      'Tylko ta podróż',
      'Płacisz raz. Inne podróże zostają bez PRO.',
      'Wszystkie podróże',
      'Subskrypcja PRO działa w każdej podróży, którą organizujesz.',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    const tree = JSON.stringify(screen.toJSON());
    const at = (text: string) => tree.indexOf(text);
    expect(at('Z PRO w planie podróży:')).toBeLessThan(at('wybierzesz konkretne miejscowości'));
    expect(at('przebudujesz resztę dnia')).toBeLessThan(at('Tylko ta podróż'));
    expect(at('Tylko ta podróż')).toBeLessThan(at(BUY));
    expect(at(BUY)).toBeLessThan(at('Wszystkie podróże'));
    expect(at('Wszystkie podróże')).toBeLessThan(at('Zobacz subskrypcję'));
  });

  it('shows the price the store gave, never a fixed one', async () => {
    purchasesMock.getProducts.mockResolvedValue([{ ...tripProProductFixture, priceString: '5,99 €' }]);
    await setup();
    expect(screen.getByRole('button', { name: 'Odblokuj za 5,99 €' })).toBeOnTheScreen();
    expect(screen.queryByText(/20/)).toBeNull();
  });

  it('is forest green PRO, not AI: one filled button (buy), the subscription is a text button', async () => {
    await setup();
    expect(screen.queryByTestId('ai-button-gradient')).toBeNull();
    expect(buy()).toHaveStyle({ backgroundColor: lightTheme.primary });
    expect(screen.getAllByTestId('primary-button-motion')).toHaveLength(1);
    expect(screen.getByTestId('text-button-motion')).toBeOnTheScreen();
    expect(subscribe()).not.toHaveStyle({ backgroundColor: lightTheme.primary });
  });

  it('separates the two offers with a divider and names both as headers; the one-trip offer comes first and holds the only filled button', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'Tylko ta podróż' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Wszystkie podróże' })).toBeOnTheScreen();
    const tree = JSON.stringify(screen.toJSON());
    const at = (text: string) => tree.indexOf(text);
    expect(at(BUY)).toBeLessThan(at('trip-pro-divider'));
    expect(at('trip-pro-divider')).toBeLessThan(at('Wszystkie podróże'));
    expect(screen.getByTestId('trip-pro-divider')).toHaveStyle({ backgroundColor: lightTheme.divider });
  });

  it('has both options enabled when everything is known', async () => {
    await setup();
    expect(buy()).toBeEnabled();
    expect(subscribe()).toBeEnabled();
    for (const text of ALL_MESSAGES) expect(screen.queryByText(text)).toBeNull();
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    await setup();
    expect(screen.getByRole('header', { name: 'Unlock PRO' })).toBeOnTheScreen();
    expect(screen.getByText('With PRO in your itinerary:')).toBeOnTheScreen();
    expect(screen.getByText('add places from “Discover”')).toBeOnTheScreen();
    expect(screen.getByText('This trip only')).toBeOnTheScreen();
    expect(screen.getByText('Pay once. Your other trips stay without PRO.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Unlock for 20,00 zł' })).toBeOnTheScreen();
    expect(screen.getByText('All trips')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'See subscription' })).toBeOnTheScreen();
  });
});

describe('TripProSheet: reading the product', () => {
  it('reads the store product only while visible', async () => {
    const { show } = await setup({ visible: false });
    expect(purchasesMock.getProducts).not.toHaveBeenCalled();
    expect(screen.queryByRole('header', { name: 'Odblokuj PRO' })).toBeNull();
    await show(true);
    expect(purchasesMock.getProducts).toHaveBeenCalledTimes(1);
    expect(buy()).toBeOnTheScreen();
  });

  it('while the price loads: the buy button is busy and disabled, the subscription works', async () => {
    purchasesMock.getProducts.mockReturnValue(new Promise(() => {}));
    await setup();
    const loading = screen.getByRole('button', { name: 'Wczytywanie ceny' });
    expect(loading).toBeDisabled();
    expect(loading.props.accessibilityState).toMatchObject({ busy: true });
    expect(subscribe()).toBeEnabled();
  });

  it('when the price fails: a message with retry, buy disabled, the subscription works; retry loads the price', async () => {
    purchasesMock.getProducts.mockRejectedValueOnce(new Error('store down'));
    await setup();
    expect(screen.getByText(PRICE_ERROR)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(buyAnyLabel()).toBeDisabled();
    expect(subscribe()).toBeEnabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    await settle();
    expect(buy()).toBeEnabled();
    expect(screen.queryByText(PRICE_ERROR)).toBeNull();
    expect(purchasesMock.getProducts).toHaveBeenCalledTimes(2);
  });

  it('when the store does not know the product: the "unavailable" text, buy disabled, the subscription works', async () => {
    purchasesMock.getProducts.mockResolvedValue([]);
    await setup();
    expect(screen.getByText(UNAVAILABLE)).toBeOnTheScreen();
    expect(buyAnyLabel()).toBeDisabled();
    expect(subscribe()).toBeEnabled();
  });

  it('offline: both buttons are disabled and the offline text shows', async () => {
    mockOffline = true;
    await setup();
    expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
    expect(buyAnyLabel()).toBeDisabled();
    expect(subscribe()).toBeDisabled();
  });
});

describe('TripProSheet: buying', () => {
  it('while buying: busy, both buttons disabled, nothing closes the sheet, a second tap buys once', async () => {
    const payment = deferred<unknown>();
    purchasesMock.purchaseStoreProduct.mockReturnValue(payment.promise);
    const { onClose } = await setup();
    await pressBuy();
    expect(buy()).toBeDisabled();
    expect(buy().props.accessibilityState).toMatchObject({ busy: true });
    expect(subscribe()).toBeDisabled();
    await fireEvent.press(buy());
    await settle();
    expect(purchasesMock.purchaseStoreProduct).toHaveBeenCalledTimes(1);
    // No header close button; the scrim (rendered first) and the back button do nothing.
    expect(screen.queryByRole('button', { name: 'Zamknij' })).toBeNull();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Zamknij', includeHiddenElements: true })[0]!);
    await fireEvent(screen.getByTestId('bottom-sheet-modal'), 'requestClose');
    expect(onClose).not.toHaveBeenCalled();
    payment.resolve({});
    await settle();
  });

  it('asks the store with the product it showed, then records the payment and shows the success state', async () => {
    unlockMock.mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('unlocked');
    const { onClose } = await setup();
    await pressBuy();
    expect(purchasesMock.purchaseStoreProduct).toHaveBeenCalledWith(tripProProductFixture);
    expect(unlockMock.mock.calls).toEqual([[TRIP_ID], [TRIP_ID]]);
    expect(screen.getByRole('header', { name: 'PRO odblokowane' })).toBeOnTheScreen();
    expect(screen.getByText('Funkcje PRO działają już w tej podróży.')).toBeOnTheScreen();
    // A check in the brand colour by the text, entering with the sheets' motion.
    expect(screen.getByTestId('trip-pro-success-icon', { includeHiddenElements: true }).props).toMatchObject({ stroke: lightTheme.primary });
    expect(screen.getByTestId('trip-pro-success').props.entering).toBeDefined();
    expect(said('PRO odblokowane')).toBe(1);
    expect(screen.queryByRole('button', { name: BUY })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Zobacz subskrypcję' })).toBeNull();
    // Our own purchase does not close the sheet by itself; "Gotowe" does, and the sheet can be closed again.
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Zamknij' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Gotowe' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the success state reads in English', async () => {
    await i18n.changeLanguage('en');
    unlockMock.mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('unlocked');
    await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Unlock for 20,00 zł' }));
    await settle();
    expect(screen.getByRole('header', { name: 'PRO unlocked' })).toBeOnTheScreen();
    expect(screen.getByText('PRO features now work in this trip.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Done' })).toBeOnTheScreen();
  });

  it('a payment found unused on the server unlocks without opening the store', async () => {
    unlockMock.mockResolvedValueOnce('unlocked');
    await setup();
    await pressBuy();
    expect(purchasesMock.purchaseStoreProduct).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'PRO odblokowane' })).toBeOnTheScreen();
  });

  it('cancelling says nothing and leaves the button working', async () => {
    purchasesMock.purchaseStoreProduct.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR));
    await setup();
    await pressBuy();
    for (const text of ALL_MESSAGES) expect(screen.queryByText(text)).toBeNull();
    expect(errorIcon()).toBeNull();
    expect(buy()).toBeEnabled();
    expect(subscribe()).toBeEnabled();
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });

  it('a payment waiting for approval is a calm note, not an error, and the button keeps working', async () => {
    purchasesMock.purchaseStoreProduct.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR));
    await setup();
    await pressBuy();
    const note = screen.getByText(PENDING);
    expect(note).toBeOnTheScreen();
    expect(errorIcon()).toBeNull();
    expect(note).not.toHaveStyle({ color: semantic.error.light });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(buy()).toBeEnabled();
    expect(subscribe()).toBeEnabled();
    expect(said(PENDING)).toBe(1);
  });

  it('a payment the server did not record: the text, then "finish" asks only the server and never pays twice', async () => {
    unlockMock.mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('unlocked');
    await setup();
    await pressBuy();
    expect(screen.getByText(UNRECORDED)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(buy).toThrow();
    const finish = screen.getByRole('button', { name: 'Dokończ odblokowanie' });
    expect(finish).toBeEnabled();
    await fireEvent.press(finish);
    await settle();
    expect(purchasesMock.purchaseStoreProduct).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('header', { name: 'PRO odblokowane' })).toBeOnTheScreen();
  });

  it('with a payment waiting and no product from the store, "finish" is enabled and the text shows', async () => {
    client.setQueryData(PAYMENT_WAITING_KEY, TRIP_ID);
    purchasesMock.getProducts.mockResolvedValue([]);
    await setup();
    expect(screen.getByText(UNRECORDED)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Dokończ odblokowanie' })).toBeEnabled();
  });

  it.each([
    ['the server cannot be reached', () => unlockMock.mockRejectedValue(new TripPlanCallError('offline', 'x')), OFFLINE],
    ['the account is not confirmed yet', () => (mockConfirmed = false), UNCONFIRMED],
    ['the server fails', () => unlockMock.mockRejectedValue(new TripPlanCallError('failed', 'x')), FAILED],
    ['the store fails', () => purchasesMock.purchaseStoreProduct.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR)), FAILED],
  ])('says the right thing as an error, once, when %s', async (_, arrange, text) => {
    arrange();
    await setup();
    await pressBuy();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(said(text)).toBe(1);
    expect(buy()).toBeEnabled();
    for (const other of ALL_MESSAGES.filter((message) => message !== text)) expect(screen.queryByText(other)).toBeNull();
  });

  it('the failed text does not promise that nothing was charged', async () => {
    unlockMock.mockRejectedValue(new TripPlanCallError('failed', 'x'));
    await setup();
    await pressBuy();
    expect(screen.queryByText(/nic nie pobrano|nie pobrano/i)).toBeNull();
  });

  it('a new attempt clears the old message', async () => {
    unlockMock.mockRejectedValueOnce(new TripPlanCallError('failed', 'x'));
    const payment = deferred<unknown>();
    purchasesMock.purchaseStoreProduct.mockReturnValue(payment.promise);
    await setup();
    await pressBuy();
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    await pressBuy();
    expect(screen.queryByText(FAILED)).toBeNull();
    payment.resolve({});
    await settle();
  });

  it('reopening the sheet clears the old message', async () => {
    unlockMock.mockRejectedValueOnce(new TripPlanCallError('failed', 'x'));
    const { show } = await setup();
    await pressBuy();
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    await show(false);
    await show(true);
    expect(screen.queryByText(FAILED)).toBeNull();
  });
});

describe('TripProSheet: subscription', () => {
  it('opens the RevenueCat paywall on top of the open sheet', async () => {
    const { onClose } = await setup();
    await fireEvent.press(subscribe());
    await settle();
    expect(RevenueCatUI.presentPaywall).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Odblokuj PRO' })).toBeOnTheScreen();
  });

  it('a purchase there goes to the PRO welcome screen', async () => {
    jest.mocked(RevenueCatUI.presentPaywall).mockResolvedValue(PAYWALL_RESULT.PURCHASED);
    await setup();
    await fireEvent.press(subscribe());
    await settle();
    expect(router.push).toHaveBeenCalledWith('/pro-welcome');
  });

  it('a paywall error shows in this sheet, once, and reopening clears it', async () => {
    jest.mocked(RevenueCatUI.presentPaywall).mockResolvedValue(PAYWALL_RESULT.ERROR);
    const { show } = await setup();
    await fireEvent.press(subscribe());
    await settle();
    expect(screen.getByText(PAYWALL_ERROR)).toBeOnTheScreen();
    expect(errorIcon()).toBeTruthy();
    expect(said(PAYWALL_ERROR)).toBe(1);
    await show(false);
    await show(true);
    expect(screen.queryByText(PAYWALL_ERROR)).toBeNull();
  });

  it('shows the paywall error under the subscribe button, not under the buy button, and every press says it again', async () => {
    jest.mocked(RevenueCatUI.presentPaywall).mockResolvedValue(PAYWALL_RESULT.ERROR);
    await setup();
    await fireEvent.press(subscribe());
    await settle();
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf(PAYWALL_ERROR)).toBeGreaterThan(tree.indexOf('Zobacz subskrypcję'));
    expect(said(PAYWALL_ERROR)).toBe(1);
    await fireEvent.press(subscribe());
    await settle();
    expect(said(PAYWALL_ERROR)).toBe(2);
  });

  it('a buy press clears the paywall error, and a subscribe press clears the buy message', async () => {
    mockConfirmed = false;
    await setup();
    await fireEvent.press(subscribe());
    await settle();
    expect(screen.getByText(PAYWALL_ERROR)).toBeOnTheScreen();
    await pressBuy();
    expect(screen.getByText(UNCONFIRMED)).toBeOnTheScreen();
    expect(screen.queryByText(PAYWALL_ERROR)).toBeNull();
    await fireEvent.press(subscribe());
    await settle();
    expect(screen.getByText(PAYWALL_ERROR)).toBeOnTheScreen();
    expect(screen.queryByText(UNCONFIRMED)).toBeNull();
  });

  it('does not open the paywall before the identity is confirmed, and says so in the sheet', async () => {
    mockConfirmed = false;
    await setup();
    await fireEvent.press(subscribe());
    await settle();
    expect(screen.getByText(PAYWALL_ERROR)).toBeOnTheScreen();
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
  });

  it('closes itself when the trip turns PRO while it is open and it was not our own purchase', async () => {
    const { onClose, show } = await setup();
    expect(onClose).not.toHaveBeenCalled();
    mockPro = true;
    await show(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open when the trip was already PRO on opening (the server said pro_required)', async () => {
    mockPro = true;
    const { onClose, show } = await setup();
    await show(true);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Odblokuj PRO' })).toBeOnTheScreen();
  });

  it('closes itself for a subscription bought after a cancelled purchase in the same opening', async () => {
    purchasesMock.purchaseStoreProduct.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR));
    const { onClose, show } = await setup();
    await pressBuy();
    expect(onClose).not.toHaveBeenCalled();
    mockPro = true;
    await show(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not close itself for a trip that stays locked', async () => {
    const { onClose, show } = await setup();
    await show(true);
    expect(onClose).not.toHaveBeenCalled();
  });
});
