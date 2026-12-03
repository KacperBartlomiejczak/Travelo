import { readFileSync } from 'fs';
import { join } from 'path';

import { typography } from '../tokens';

const layout = readFileSync(join(__dirname, '../../app/_layout.tsx'), 'utf8');

describe('fonts', () => {
  it('the root layout loads Manrope 600/700/800 and Inter 400/500/600/700', () => {
    for (const family of [
      'Manrope_600SemiBold',
      'Manrope_700Bold',
      'Manrope_800ExtraBold',
      'Inter_400Regular',
      'Inter_500Medium',
      'Inter_600SemiBold',
      'Inter_700Bold',
    ]) {
      expect(layout).toContain(family);
    }
    expect(layout).toContain('@expo-google-fonts/manrope');
    expect(layout).toContain('@expo-google-fonts/inter');
  });

  it('every family used by the Alpine type scale is loaded by the root layout', () => {
    const families = new Set(Object.values(typography.scale).map((style) => style.fontFamily));
    expect(families.size).toBeGreaterThan(0);
    for (const family of families) expect(layout).toContain(family);
  });
});
