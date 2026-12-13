import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { AirportField } from '@/components/AirportField';
import { Chip } from '@/components/Chip';
import { inputBorder, inputCursorProps } from '@/components/Field';
import { StepIndicator } from '@/components/StepIndicator';
import { TimelineRow } from '@/components/TimelineRow';
import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { DarkThemeScope } from '@/theme/useTheme';

// Same WCAG helper as the D42 test in src/__tests__/app/home.test.tsx.
const channel = (hex: string, start: number) => {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const flat = (el: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(el.props.style);
const hidden = { includeHiddenElements: true };

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

// 24.3a: the fixed brand pine is ~2.5:1 on the dark surface; accents use the theme-aware primary (D42), >= 3:1 (non-text UI).
describe.each([
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const)('accent colors in %s mode', (_, theme, wrapper) => {
  it('TimelineRow confirmed node is primary on the surface', async () => {
    await render(<TimelineRow variant="confirmed" time="09:00" title="Wat Pho" />, { wrapper });
    expect(flat(screen.getByTestId('timeline-node', { includeHiddenElements: true })).backgroundColor).toBe(theme.primary);
    expect(contrast(theme.primary, theme.surface)).toBeGreaterThanOrEqual(3);
  });

  it('StepIndicator done node and passed line are primary on the surface', async () => {
    await render(<StepIndicator current={2} total={3} />, { wrapper });
    expect(flat(screen.getByTestId('step-indicator-done', hidden))).toMatchObject({ borderColor: theme.primary, backgroundColor: theme.primary });
    expect(flat(screen.getAllByTestId('step-indicator-line', hidden)[0])).toMatchObject({ borderColor: theme.primary });
    expect(contrast(theme.primary, theme.surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(theme.primary, theme.background)).toBeGreaterThanOrEqual(3);
  });

  it('Chip selected border is primary on primarySoft', async () => {
    await render(<Chip label="PLN" selected onToggle={() => {}} />, { wrapper });
    expect(screen.getByRole('checkbox', { name: /PLN/ })).toHaveStyle({ borderColor: theme.primary });
    expect(contrast(theme.primary, theme.primarySoft)).toBeGreaterThanOrEqual(3);
  });

  it('Field focus border and cursor are primary on the input surface', () => {
    expect(inputBorder(theme, { focused: true, error: false }).borderColor).toBe(theme.primary);
    expect(inputCursorProps(theme).cursorColor).toBe(theme.primary);
    expect(contrast(theme.primary, theme.surface)).toBeGreaterThanOrEqual(3);
  });

  it('AirportField focused row border is primary on the surface', async () => {
    await render(<AirportField label="Dokąd" iata="" onSelect={() => {}} />, { wrapper });
    await fireEvent.changeText(screen.getByLabelText('Dokąd'), 'barc');
    const row = screen.getAllByRole('button')[0];
    await fireEvent(row, 'focus');
    expect(row).toHaveStyle({ borderColor: theme.primary });
    expect(contrast(theme.primary, theme.surface)).toBeGreaterThanOrEqual(3);
  });
});
