import { act, renderHook } from '@testing-library/react-native';
import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';

import { useRevenueCatPresenter } from '@/hooks/useRevenueCatPresenter';
import i18n from '@/i18n';

let mockOffline = false;
jest.mock('@/providers/BudgetSync', () => ({ useIsOffline: () => mockOffline }));
let mockConfirmed = true;
jest.mock('@/providers/Purchases', () => ({ useIsProIdentityConfirmed: () => mockConfirmed }));

const ERROR = 'Nie udało się otworzyć oferty. Spróbuj ponownie.';

beforeEach(async () => {
  mockOffline = false;
  mockConfirmed = true;
  await i18n.changeLanguage('pl');
  jest.mocked(RevenueCatUI.presentPaywall).mockReset().mockResolvedValue(PAYWALL_RESULT.CANCELLED);
});

const press = async () => {
  const onError = jest.fn();
  const { result } = await renderHook(() => useRevenueCatPresenter(onError));
  await act(async () => void (await result.current.presentPaywall()));
  return onError;
};

it.each([
  ['the identity is not confirmed', () => (mockConfirmed = false)],
  ['the phone is offline', () => (mockOffline = true)],
])('answers at once with the error and opens nothing when %s', async (_, arrange) => {
  arrange();
  const onError = await press();
  expect(onError.mock.calls).toEqual([[ERROR]]);
  expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
});

it('stays silent while a RevenueCat screen is already opening', async () => {
  jest.mocked(RevenueCatUI.presentPaywall).mockReturnValue(new Promise(() => {}));
  const onError = jest.fn();
  const { result } = await renderHook(() => useRevenueCatPresenter(onError));
  await act(async () => void result.current.presentPaywall());
  onError.mockClear();
  await act(async () => void result.current.presentPaywall());
  expect(onError).not.toHaveBeenCalled();
  expect(RevenueCatUI.presentPaywall).toHaveBeenCalledTimes(1);
});

it.each([
  ['closed', () => jest.mocked(RevenueCatUI.presentPaywall).mockResolvedValue(PAYWALL_RESULT.CANCELLED)],
  ['failed', () => jest.mocked(RevenueCatUI.presentPaywall).mockRejectedValue(new Error('x'))],
])('opens the paywall again after the last one %s', async (_, arrange) => {
  arrange();
  const { result } = await renderHook(() => useRevenueCatPresenter(jest.fn()));
  await act(async () => void (await result.current.presentPaywall()));
  await act(async () => void (await result.current.presentPaywall()));
  expect(RevenueCatUI.presentPaywall).toHaveBeenCalledTimes(2);
});
