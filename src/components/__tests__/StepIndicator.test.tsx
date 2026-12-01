import { isHiddenFromAccessibility, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { StepIndicator } from '@/components/StepIndicator';
import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { components, typography } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const { timeline } = components;
const flat = (element: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(element.props.style);

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

const modes = [
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const;

// Route-style progress of NewTrip1.dc.html: nodes joined by dashed lines.
describe('StepIndicator', () => {
  it('shows "Krok 2 z 4" and exposes the progress to screen readers', async () => {
    await render(<StepIndicator current={2} total={4} />);
    expect(screen.getByText('Krok 2 z 4', { includeHiddenElements: true })).toBeTruthy();
    const bar = screen.getByRole('progressbar');
    expect(bar.props.accessibilityValue).toEqual({ min: 1, max: 4, now: 2 });
    expect(bar.props.accessibilityLabel).toBe('Krok 2 z 4');
  });

  it('is read once: the visible text is hidden, the progress bar carries the label', async () => {
    await render(<StepIndicator current={2} total={4} />);
    expect(isHiddenFromAccessibility(screen.getByText('Krok 2 z 4', { includeHiddenElements: true }))).toBe(true);
  });

  it('draws one node per step and a line between each pair: solid primary up to the current step, dashed after it', async () => {
    await render(<StepIndicator current={2} total={4} />);
    const hidden = { includeHiddenElements: true };
    expect(screen.getAllByTestId('step-indicator-done', hidden)).toHaveLength(1);
    expect(screen.getAllByTestId('step-indicator-current', hidden)).toHaveLength(1);
    expect(screen.getAllByTestId('step-indicator-todo', hidden)).toHaveLength(2);
    const lines = screen.getAllByTestId('step-indicator-line', hidden).map(flat);
    expect(lines).toHaveLength(3);
    // The line leading to step k is solid primary when k <= current (NewTrip2/3 mockups), dashed border otherwise.
    expect(lines[0]).toMatchObject({ borderStyle: 'solid', borderColor: lightTheme.primary });
    expect(lines[1]).toMatchObject({ borderStyle: 'dashed', borderColor: lightTheme.border });
    expect(lines[2]).toMatchObject({ borderStyle: 'dashed', borderColor: lightTheme.border });
  });

  it('draws every line solid on the last step', async () => {
    await render(<StepIndicator current={3} total={3} />);
    for (const line of screen.getAllByTestId('step-indicator-line', { includeHiddenElements: true })) {
      expect(flat(line)).toMatchObject({ borderStyle: 'solid', borderColor: lightTheme.primary });
    }
  });

  it('draws the label in label style, textSecondary', async () => {
    await render(<StepIndicator current={2} total={4} />);
    expect(screen.getByText('Krok 2 z 4', { includeHiddenElements: true })).toHaveStyle({
      ...typography.scale.label,
      color: lightTheme.textSecondary,
    });
  });

  describe.each(modes)('%s mode', (_name, theme, wrapper) => {
    it('colours the current node primary with a primarySoft ring, finished primary, later outlined, lines solid primary then dashed border', async () => {
      await render(<StepIndicator current={2} total={3} />, { wrapper });
      const hidden = { includeHiddenElements: true };
      expect(flat(screen.getByTestId('step-indicator-current', hidden))).toMatchObject({
        width: timeline.currentNodeSize,
        height: timeline.currentNodeSize,
        backgroundColor: theme.primary,
      });
      expect(flat(screen.getByTestId('step-indicator-ring', hidden))).toMatchObject({
        padding: timeline.currentNodeRing,
        backgroundColor: theme.primarySoft,
      });
      expect(flat(screen.getByTestId('step-indicator-done', hidden))).toMatchObject({
        width: timeline.confirmedNodeSize,
        backgroundColor: theme.primary,
      });
      expect(flat(screen.getByTestId('step-indicator-todo', hidden))).toMatchObject({
        width: timeline.confirmedNodeSize,
        borderWidth: timeline.confirmedNodeOutline,
        borderColor: theme.border,
        backgroundColor: theme.surface,
      });
      const [passed, upcoming] = screen.getAllByTestId('step-indicator-line', hidden).map(flat);
      expect(passed).toMatchObject({ borderStyle: 'solid', borderTopWidth: timeline.railWidth, borderColor: theme.primary });
      expect(upcoming).toMatchObject({ borderStyle: 'dashed', borderTopWidth: timeline.railWidth, borderColor: theme.border });
    });
  });

  it('translates to English', async () => {
    await i18n.changeLanguage('en');
    await render(<StepIndicator current={3} total={3} />);
    expect(screen.getByText('Step 3 of 3', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Step 3 of 3' })).toBeTruthy();
  });
});

// NewTrip1.dc.html: step names under the track, the current one in textPrimary 600, the rest in textSecondary.
describe('StepIndicator step labels', () => {
  const labels = ['Loty', 'Budżet', 'Podsumowanie'];

  it('draws no labels row without labels (other callers unchanged)', async () => {
    await render(<StepIndicator current={1} total={3} />);
    expect(screen.queryByTestId('step-indicator-labels', { includeHiddenElements: true })).toBeNull();
  });

  it.each(modes)('names each step in caption under the track, hidden from screen readers, in %s mode', async (_mode, theme, wrapper) => {
    await render(<StepIndicator current={2} total={3} labels={labels} />, { wrapper });
    const hidden = { includeHiddenElements: true };
    const row = screen.getByTestId('step-indicator-labels', hidden);
    expect(isHiddenFromAccessibility(row)).toBe(true);
    expect(flat(row)).toMatchObject({ flexDirection: 'row', justifyContent: 'space-between' });
    expect(screen.getByText('Budżet', hidden)).toHaveStyle({ fontSize: typography.scale.caption.fontSize, fontWeight: '600', color: theme.textPrimary });
    expect(screen.getByText('Loty', hidden)).toHaveStyle({ ...typography.scale.caption, color: theme.textSecondary });
    expect(screen.getByText('Podsumowanie', hidden)).toHaveStyle({ color: theme.textSecondary });
  });
});
