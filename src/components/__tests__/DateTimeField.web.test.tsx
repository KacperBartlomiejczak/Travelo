import { fireEvent, render, screen } from '@testing-library/react-native';

import { DateTimeField } from '@/components/DateTimeField.web';
import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const { input } = tokens.components;

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

describe('DateTimeField (web)', () => {
  it('uses the browser date-time input and reports its value', async () => {
    const onChange = jest.fn();
    await render(<DateTimeField label="Wylot" value="" onChange={onChange} />);
    const input = screen.getByLabelText('Wylot');
    expect(input.props.type).toBe('datetime-local');
    await fireEvent(input, 'change', { target: { value: '2026-11-02T10:15' } });
    expect(onChange).toHaveBeenCalledWith('2026-11-02T10:15');
  });

  it('shows the stored value and an error', async () => {
    await render(<DateTimeField label="Wylot" value="2026-11-02T10:15" error="Wybierz datę" onChange={() => {}} />);
    expect(screen.getByLabelText('Wylot').props.value).toBe('2026-11-02T10:15');
    expect(screen.getByText('Wybierz datę')).toBeTruthy();
  });

  // Alpine Origin DESIGN §8 field rules: the browser input is drawn like the native text input.
  it('is 52dp with a 1dp border, surface and bodyLG text; 2dp primary while focused', async () => {
    await render(<DateTimeField label="Wylot" value="" onChange={() => {}} />);
    const field = screen.getByLabelText('Wylot');
    expect(field.props.style).toMatchObject({
      minHeight: input.height,
      borderRadius: input.radius,
      border: `${input.borderWidth}px solid ${lightTheme.border}`,
      backgroundColor: lightTheme.surface,
      color: lightTheme.textPrimary,
      fontFamily: tokens.typography.scale.bodyLarge.fontFamily,
      fontSize: tokens.typography.scale.bodyLarge.fontSize,
    });
    await fireEvent(field, 'focus');
    expect(screen.getByLabelText('Wylot').props.style.border).toBe(`${input.focusBorderWidth}px solid ${lightTheme.primary}`);
  });

  it('draws a 2dp semantic.error border on error', async () => {
    await render(<DateTimeField label="Wylot" value="" error="Wybierz datę" onChange={() => {}} />);
    expect(screen.getByLabelText('Wylot').props.style.border).toBe(
      `${input.focusBorderWidth}px solid ${semantic.error.light}`,
    );
  });

  it('uses the dark colors and the dark browser color scheme in dark mode', async () => {
    await render(<DateTimeField label="Wylot" value="" onChange={() => {}} />, { wrapper: DarkThemeScope });
    expect(screen.getByLabelText('Wylot').props.style).toMatchObject({
      backgroundColor: darkTheme.surface,
      color: darkTheme.textPrimary,
      colorScheme: 'dark',
    });
  });

  it('constrains input width inside flex columns so sibling fields do not overlap and uses tabular-nums', async () => {
    await render(<DateTimeField label="Wylot" value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Wylot').props.style).toMatchObject({
      boxSizing: 'border-box',
      width: '100%',
      minWidth: 0,
      maxWidth: '100%',
      fontVariantNumeric: 'tabular-nums',
    });
  });
});
