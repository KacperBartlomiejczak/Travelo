import * as Reanimated from 'react-native-reanimated';

import { rowMotion } from '@/components/rowMotion';
import { tokens } from '@/theme/tokens';

const { motion } = tokens;

describe('rowMotion (ui-polish-motion M6)', () => {
  beforeEach(() => jest.restoreAllMocks());

  it('enters with a fade and an addRowOffset rise over duration.standard with easeOutStrong', () => {
    const timing = jest.spyOn(Reanimated, 'withTiming');
    const bezier = jest.spyOn(Reanimated.Easing, 'bezier');
    const { entering } = rowMotion(false);
    const result = entering();
    expect(result.initialValues).toEqual({ opacity: 0, transform: [{ translateY: motion.addRowOffset }] });
    expect(result.animations).toEqual({ opacity: 1, transform: [{ translateY: 0 }] });
    expect(bezier).toHaveBeenCalledWith(...motion.easing.easeOutStrong);
    expect(timing).toHaveBeenCalledWith(1, expect.objectContaining({ duration: motion.duration.standard }));
  });

  it('exits the same way back', () => {
    const timing = jest.spyOn(Reanimated, 'withTiming');
    const result = rowMotion(false).exiting();
    expect(result.initialValues).toEqual({ opacity: 1, transform: [{ translateY: 0 }] });
    expect(result.animations).toEqual({ opacity: 0, transform: [{ translateY: motion.addRowOffset }] });
    expect(timing).toHaveBeenCalledWith(0, expect.objectContaining({ duration: motion.duration.standard }));
  });

  it('has a layout transition so neighbours move', () => {
    expect(rowMotion(false).layout).toBeDefined();
  });

  it('under reduce motion only fades, within reducedMaxDuration, and neighbours do not glide', () => {
    const timing = jest.spyOn(Reanimated, 'withTiming');
    const { entering, exiting, layout } = rowMotion(true);
    expect(entering()).toEqual({ initialValues: { opacity: 0 }, animations: { opacity: 1 } });
    expect(exiting()).toEqual({ initialValues: { opacity: 1 }, animations: { opacity: 0 } });
    expect(JSON.stringify(entering())).not.toContain('translate');
    expect(timing).toHaveBeenCalledWith(1, expect.objectContaining({ duration: motion.reducedMaxDuration }));
    expect(layout).toBeUndefined();
  });
});
