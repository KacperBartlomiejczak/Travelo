import { colors, interestColors, tokens } from '../tokens';

const channel = (hex: string, start: number) => {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi as number) + 0.05) / ((lo as number) + 0.05);
};

const AA = 4.5;
const light = colors.light;
const dark = colors.dark;

// DESIGN §2.5, row by row: [label, foreground, background, listed ratio].
const table: [string, string, string, number][] = [
  ['light textPrimary on background', light.textPrimary, light.background, 15.43],
  ['light textSecondary on background', light.textSecondary, light.background, 6.06],
  ['light textTertiary on surface', light.textTertiary, light.surface, 4.81],
  ['light white on forest', tokens.neutral[0], tokens.brand.forest, 10.0],
  ['light white on pine', tokens.neutral[0], tokens.brand.pine, 6.39],
  ['dark textPrimary on background', dark.textPrimary, dark.background, 16.56],
  ['dark textSecondary on surface', dark.textSecondary, dark.surface, 9.96],
  ['dark textTertiary on surface', dark.textTertiary, dark.surface, 7.84],
  ['dark onPrimary on primary', dark.onPrimary, dark.primary, 8.26],
  ['dark textPrimary on surfaceElevated', dark.textPrimary, dark.surfaceElevated, 11.86],
];

describe('DESIGN §2.5 contrast table', () => {
  it.each(table)('%s is %f:1', (_label, fg, bg, listed) => {
    expect(contrast(fg, bg)).toBeCloseTo(listed, 1);
  });
});

describe.each(['light', 'dark'] as const)('WCAG AA text pairs, %s', (mode) => {
  const c = colors[mode];
  const pairs: [string, string][] = [
    [c.textPrimary, c.background],
    [c.textPrimary, c.surface],
    [c.textPrimary, c.surfaceSecondary],
    [c.textPrimary, c.surfaceElevated],
    [c.textSecondary, c.background],
    [c.textSecondary, c.surface],
    [c.textSecondary, c.surfaceSecondary],
    [c.textTertiary, c.background],
    [c.textTertiary, c.surface],
    [c.onPrimary, c.primary],
    [c.onPrimary, c.primaryPressed],
    [c.onError, tokens.semantic.error[mode]],
    [c.primary, c.primarySoft],
    [c.primary, c.surfaceSecondary],
    [tokens.neutral[0], c.snackbarBackground],
    ...(['success', 'warning', 'error', 'info'] as const).map((n): [string, string] => [tokens.semantic[n][mode], tokens.semantic[n][`${mode}Container`]]),
    ...Object.values(interestColors).map((i): [string, string] => [i[mode].foreground, i[mode].background]),
  ];

  it.each(pairs)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(AA);
  });
});
