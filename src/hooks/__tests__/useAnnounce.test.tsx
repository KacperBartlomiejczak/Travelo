import { renderHook } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { useAnnounce } from '@/hooks/useAnnounce';

describe('useAnnounce', () => {
  let announce: jest.SpyInstance;
  beforeEach(() => {
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    announce.mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  it('announces a message on iOS, once per change', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const { rerender } = await renderHook((message: string | null) => useAnnounce(message), { initialProps: null as string | null });
    expect(announce).not.toHaveBeenCalled();
    await rerender('Gotowe');
    await rerender('Gotowe');
    expect(announce.mock.calls).toEqual([['Gotowe']]);
    await rerender(null);
    await rerender('Błąd');
    expect(announce.mock.calls).toEqual([['Gotowe'], ['Błąd']]);
  });

  it('says nothing on Android, where the polite live region reads the same text', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderHook(() => useAnnounce('Gotowe'));
    expect(announce).not.toHaveBeenCalled();
  });

  it('on Android with the flag, announces once per change', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { rerender } = await renderHook((message: string | null) => useAnnounce(message, true), { initialProps: null as string | null });
    expect(announce).not.toHaveBeenCalled();
    await rerender('Gotowe');
    await rerender('Gotowe');
    expect(announce.mock.calls).toEqual([['Gotowe']]);
    await rerender('Błąd');
    expect(announce.mock.calls).toEqual([['Gotowe'], ['Błąd']]);
  });

  it('on Android with the flag off, stays silent', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderHook(() => useAnnounce('Gotowe', false));
    expect(announce).not.toHaveBeenCalled();
  });
});
