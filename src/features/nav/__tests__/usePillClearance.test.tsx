import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { usePillBottomOffset, usePillClearance } from '../usePillClearance';

function withInsets(bottom: number) {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom } };
  return function Wrapper({ children }: { children: ReactNode }) {
    return <SafeAreaProvider initialMetrics={metrics}>{children}</SafeAreaProvider>;
  };
}

// The pill floats 16 dp above the bottom safe-area inset and is 64 dp high (D13, O1).
describe('usePillClearance (O1)', () => {
  it('puts the pill 16dp above the bottom inset', async () => {
    const { result } = await renderHook(() => usePillBottomOffset(), { wrapper: withInsets(34) });
    expect(result.current).toBe(34 + 16);
  });

  it('is the bottom inset + 16 + the 64dp pill height', async () => {
    const { result } = await renderHook(() => usePillClearance(), { wrapper: withInsets(34) });
    expect(result.current).toBe(34 + 16 + 64);
  });

  it('has no inset part on a device without a bottom inset', async () => {
    const { result } = await renderHook(() => usePillClearance(), { wrapper: withInsets(0) });
    expect(result.current).toBe(16 + 64);
  });
});
