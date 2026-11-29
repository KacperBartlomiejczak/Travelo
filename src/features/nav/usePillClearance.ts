import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { components } from '@/theme/tokens';

const { pillHeight, inset } = components.tabBar;

// The floating pill (DESIGN Appendix A.4 tabBar, D13): 64 dp high.
export const PILL_HEIGHT = pillHeight;

// Where the floating pill starts: safe-area inset + the 16 dp gap below it (handoff README decision 2).
export function usePillBottomOffset(): number {
  const insets = useSafeAreaInsets();
  return insets.bottom + inset;
}

// The space the pill takes from the bottom of the screen: its offset + its height (O1). Screens add their own spacing
// on top of it so that content is never hidden under the pill.
export function usePillClearance(): number {
  return usePillBottomOffset() + PILL_HEIGHT;
}
