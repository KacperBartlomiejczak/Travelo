import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { PlanResultItem } from '@/features/plan/PlanResultItem';
import { tokens } from '@/theme/tokens';

// withTiming's value is what the shared value holds once the animation "runs": 0.5 = still in flight, 1 = finished.
let mockEnds = 1;
const mockWithTiming = jest.fn((_to: number, _config?: { duration?: number }) => mockEnds);

// The stock mock builds a new shared value on every render; a real one is kept across renders.
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<typeof import('react-native-reanimated')>('react-native-reanimated/mock');
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    useSharedValue: (init: number) => {
      const kept = useRef<unknown>(null);
      kept.current ??= actual.useSharedValue(init);
      return kept.current;
    },
    withTiming: (to: number, config?: { duration?: number }) => mockWithTiming(to, config),
    withDelay: (_ms: number, animation: number) => animation,
  };
});

const { cardEnterDuration } = tokens.motion.planGenerated;
const reveals = () => mockWithTiming.mock.calls.filter(([, cfg]) => cfg?.duration === cardEnterDuration);
const item = (index: number) => (
  <PlanResultItem index={index} animateInitial reduceMotion={false}>
    <Text>card</Text>
  </PlanResultItem>
);

beforeEach(() => mockWithTiming.mockClear());

describe('PlanResultItem', () => {
  it('finishes the reveal when its index changes before the animation completed', async () => {
    mockEnds = 0.5;
    const view = await render(item(0));
    expect(reveals()).toHaveLength(1);
    await view.rerender(item(2));
    expect(reveals()).toHaveLength(2);
  });

  it('does not replay a completed reveal when its index changes', async () => {
    mockEnds = 1;
    const view = await render(item(0));
    await view.rerender(item(2));
    expect(reveals()).toHaveLength(1);
  });
});
