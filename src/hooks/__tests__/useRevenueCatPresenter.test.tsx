import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import RevenueCatUI from 'react-native-purchases-ui';

import { useRevenueCatPresenter } from '@/hooks/useRevenueCatPresenter';
import i18n from '@/i18n';

let mockOffline = false;
jest.mock('@/providers/BudgetSync', () => ({ useIsOffline: () => mockOffline }));
let mockConfirmed = true;
jest.mock('@/providers/Purchases', () => ({ useIsProIdentityConfirmed: () => mockConfirmed }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const ERROR = 'Nie udało się otworzyć subskrypcji. Spróbuj ponownie.';
const KEY = 'settings.subscription.error';

beforeEach(async () => {
  mockOffline = false;
  mockConfirmed = true;
  await i18n.changeLanguage('pl');
  jest.mocked(RevenueCatUI.presentCustomerCenter).mockReset().mockResolvedValue(undefined);
});

// What Settings does for the Customer Center row; the paywall is no longer RevenueCat's (trip-pro step 6b), so the hook
// opens screens through `present` only.
const openCenter = async () => {
  await RevenueCatUI.presentCustomerCenter();
  return false;
};
const press = async () => {
  const onError = jest.fn();
  const { result } = await renderHook(() => useRevenueCatPresenter(onError));
  await act(async () => void (await result.current.present(openCenter, KEY)));
  return onError;
};

it('no longer has a paywall of RevenueCat to present, nor a route to a welcome screen', async () => {
  const { result } = await renderHook(() => useRevenueCatPresenter(jest.fn()));
  expect(result.current).not.toHaveProperty('presentPaywall');
  expect(Object.keys(result.current).sort()).toEqual(['confirmed', 'present']);
  await act(async () => void (await result.current.present(openCenter, KEY)));
  expect(router.push).not.toHaveBeenCalled();
});

it.each([
  ['the identity is not confirmed', () => (mockConfirmed = false)],
  ['the phone is offline', () => (mockOffline = true)],
])('answers at once with the error and opens nothing when %s', async (_, arrange) => {
  arrange();
  const onError = await press();
  expect(onError.mock.calls).toEqual([[ERROR]]);
  expect(RevenueCatUI.presentCustomerCenter).not.toHaveBeenCalled();
});

it('opens the screen and says nothing when all is well', async () => {
  const onError = await press();
  expect(RevenueCatUI.presentCustomerCenter).toHaveBeenCalledTimes(1);
  expect(onError).not.toHaveBeenCalled();
});

it('stays silent while a RevenueCat screen is already opening', async () => {
  jest.mocked(RevenueCatUI.presentCustomerCenter).mockReturnValue(new Promise(() => {}));
  const onError = jest.fn();
  const { result } = await renderHook(() => useRevenueCatPresenter(onError));
  await act(async () => void result.current.present(openCenter, KEY));
  onError.mockClear();
  await act(async () => void result.current.present(openCenter, KEY));
  expect(onError).not.toHaveBeenCalled();
  expect(RevenueCatUI.presentCustomerCenter).toHaveBeenCalledTimes(1);
});

it.each([
  ['closed', () => jest.mocked(RevenueCatUI.presentCustomerCenter).mockResolvedValue(undefined)],
  ['failed', () => jest.mocked(RevenueCatUI.presentCustomerCenter).mockRejectedValue(new Error('x'))],
])('opens the screen again after the last one %s', async (_, arrange) => {
  arrange();
  const { result } = await renderHook(() => useRevenueCatPresenter(jest.fn()));
  await act(async () => void (await result.current.present(openCenter, KEY)));
  await act(async () => void (await result.current.present(openCenter, KEY)));
  expect(RevenueCatUI.presentCustomerCenter).toHaveBeenCalledTimes(2);
});

it('reports a screen that fails to open', async () => {
  jest.mocked(RevenueCatUI.presentCustomerCenter).mockRejectedValue(new Error('x'));
  const onError = await press();
  expect(onError.mock.calls).toEqual([[ERROR]]);
});
