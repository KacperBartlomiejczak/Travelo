import { render } from '@testing-library/react-native';
import { Easing } from 'react-native';

import TabsLayout from '@/app/(drawer)/(tabs)/_layout';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { motion } from '@/theme/tokens';

type Options = { animation?: string; transitionSpec?: { animation: string; config: { duration: number; easing?: unknown } } };
let lastProps: { screenOptions: Options } | undefined;
jest.mock('expo-router/js-tabs', () => ({
  Tabs: Object.assign(
    (props: { screenOptions: Options }) => {
      lastProps = props;
      return null;
    },
    { Screen: () => null },
  ),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn() }));

const options = (): Options => lastProps!.screenOptions;

describe('Tabs layout crossfade (ui-polish-motion N1)', () => {
  const bezier = jest.spyOn(Easing, 'bezier');
  beforeEach(() => bezier.mockClear());

  it.each([false, null])('fades screens over motion.duration.fast when reduce motion is %s', async (value) => {
    jest.mocked(useReduceMotion).mockReturnValue(value);
    await render(<TabsLayout />);
    expect(options()).toMatchObject({ headerShown: false, animation: 'fade' });
    expect(options().transitionSpec).toMatchObject({ animation: 'timing', config: { duration: motion.duration.fast } });
    expect(bezier).toHaveBeenCalledWith(...motion.easing.easeOutStrong);
  });

  it('caps the fade at motion.reducedMaxDuration when reduce motion is on', async () => {
    jest.mocked(useReduceMotion).mockReturnValue(true);
    await render(<TabsLayout />);
    expect(options()).toMatchObject({ animation: 'fade' });
    expect(options().transitionSpec?.config.duration).toBe(motion.reducedMaxDuration);
  });
});
