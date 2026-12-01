import { fireEvent, render, screen } from '@testing-library/react-native';

import { AmountField } from '@/components/AmountField';
import '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const { input } = tokens.components;
const { scale } = tokens.typography;

describe('AmountField', () => {
  it('can take the focus when it appears (quick-add expense)', async () => {
    await render(<AmountField label="Kwota" amountText="" currency="PLN" onChangeText={() => {}} autoFocus />);
    expect(screen.getByLabelText('Kwota').props.autoFocus).toBe(true);
  });

  it('shows the amount with its currency beside it ', async () => {
    const onChangeText = jest.fn();
    await render(<AmountField label="Kwota na osobę" amountText="3000" currency="EUR" onChangeText={onChangeText} />);
    const input = screen.getByLabelText('Kwota na osobę');
    expect(input.props.value).toBe('3000');
    expect(input.props.keyboardType).toBe('decimal-pad');
    expect(screen.getByText('EUR')).toBeTruthy();
    await fireEvent.changeText(input, '3500');
    expect(onChangeText).toHaveBeenCalledWith('3500');
  });

  // Alpine Origin DESIGN §8 field rules.
  it('is 72dp with the numericDisplay amount font, and the currency code in h4', async () => {
    await render(<AmountField label="Kwota" amountText="" currency="EUR" onChangeText={() => {}} />);
    const amount = screen.getByLabelText('Kwota');
    expect(amount).toHaveStyle({ ...scale.numericDisplay, color: lightTheme.textPrimary });
    expect(amount.props.placeholderTextColor).toBe(lightTheme.textTertiary);
    expect(amount.props.cursorColor).toBe(lightTheme.primary);
    expect(screen.getByText('EUR')).toHaveStyle({ ...scale.h4, color: lightTheme.textSecondary });
    expect(screen.getByTestId('amount-field-box')).toHaveStyle({
      minHeight: (input.height + tokens.spacing[5]),
      borderRadius: input.radius,
      backgroundColor: lightTheme.surface,
      borderWidth: input.borderWidth,
      borderColor: lightTheme.border,
      paddingHorizontal: input.horizontalPadding,
    });
  });

  it('follows the text input border rules: 2dp primary when focused, 2dp error color on error', async () => {
    const { rerender } = await render(<AmountField label="Kwota" amountText="" currency="EUR" onChangeText={() => {}} />);
    await fireEvent(screen.getByLabelText('Kwota'), 'focus');
    expect(screen.getByTestId('amount-field-box')).toHaveStyle({
      borderWidth: input.focusBorderWidth,
      borderColor: lightTheme.primary,
    });
    await rerender(<AmountField label="Kwota" amountText="abc" currency="EUR" error="Wpisz kwotę" onChangeText={() => {}} />);
    expect(screen.getByTestId('amount-field-box')).toHaveStyle({
      borderWidth: input.focusBorderWidth,
      borderColor: semantic.error.light,
    });
    expect(screen.getByTestId('field-error-icon', { includeHiddenElements: true })).toBeTruthy();
  });

  it('uses the dark colors in dark mode', async () => {
    await render(<AmountField label="Kwota" amountText="1" currency="EUR" onChangeText={() => {}} />, { wrapper: DarkThemeScope });
    expect(screen.getByTestId('amount-field-box')).toHaveStyle({
      backgroundColor: darkTheme.surface,
      borderColor: darkTheme.border,
    });
    expect(screen.getByLabelText('Kwota')).toHaveStyle({ color: darkTheme.textPrimary });
  });

  it('lets the amount shrink so the currency code always stays inside the field (web inputs have an intrinsic width)', async () => {
    await render(<AmountField label="Kwota" amountText="3000" currency="THB" onChangeText={() => {}} />);
    expect(screen.getByLabelText('Kwota')).toHaveStyle({ flex: 1, minWidth: 0 });
    expect(screen.getByText('THB')).toHaveStyle({ flexShrink: 0 });
  });

  it('shows an error', async () => {
    await render(<AmountField label="Kwota" amountText="abc" currency="EUR" error="Wpisz kwotę liczbą" onChangeText={() => {}} />);
    expect(screen.getByText('Wpisz kwotę liczbą')).toBeTruthy();
    expect(screen.getByLabelText('Kwota').props.accessibilityHint).toBe('Wpisz kwotę liczbą');
  });
});
