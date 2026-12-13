import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DateTimeField } from '@/components/DateTimeField';
import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const { input } = tokens.components;
const { scale } = tokens.typography;

// The native picker is replaced by a button that "picks" 2 Nov 2026, 10:15 shown in UTC.
let mockOnValueChange: ((e: object, d: Date | undefined) => void) | undefined;
let mockThemeVariant: 'light' | 'dark' | undefined;
jest.mock('@expo/ui/community/datetime-picker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    DateTimePicker: (props: {
      mode: string;
      display?: string;
      timeZoneName?: string;
      accentColor?: string;
      themeVariant?: 'light' | 'dark';
      value: Date;
      onValueChange: (e: object, d: Date | undefined) => void;
    }) => {
      mockOnValueChange = props.onValueChange;
      mockThemeVariant = props.themeVariant;
      return (
        <Pressable testID="picker" accessibilityHint={props.accentColor} onPress={() => props.onValueChange({}, new Date(Date.UTC(2026, 10, 2, 10, 15)))}>
          <Text>{`picker ${props.mode} ${props.display ?? ''} ${props.timeZoneName ?? ''} ${props.value.toISOString()}`}</Text>
        </Pressable>
      );
    },
  };
});

beforeEach(async () => {
  mockOnValueChange = undefined;
  mockThemeVariant = undefined;
  await i18n.changeLanguage('pl');
});

describe('DateTimeField (iOS)', () => {
  it('shows a placeholder when empty and the formatted wall clock when set', async () => {
    const { rerender } = await render(<DateTimeField label="Wylot" value="" onChange={() => {}} />);
    expect(screen.getByText('Wybierz datę i godzinę')).toBeTruthy();
    await rerender(<DateTimeField label="Wylot" value="2026-11-02T10:15" onChange={() => {}} />);
    expect(screen.getByText('2 lis 2026, 10:15')).toBeTruthy();
  });

  it('opens a wheel picker under the field, starting from the suggested time', async () => {
    const onChange = jest.fn();
    await render(<DateTimeField label="Wylot" value="" suggested="2026-11-01T12:00" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Wylot' }));
    // Shown in UTC so the wall clock never passes through the device time zone.
    expect(screen.getByText('picker datetime spinner UTC 2026-11-01T12:00:00.000Z')).toBeTruthy();
    expect(onChange).toHaveBeenCalledWith('2026-11-01T12:00');
  });

  it('reports the picked wall clock and closes on a second tap', async () => {
    const onChange = jest.fn();
    await render(<DateTimeField label="Wylot" value="2026-11-01T12:00" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Wylot' }));
    await fireEvent.press(screen.getByTestId('picker'));
    expect(onChange).toHaveBeenLastCalledWith('2026-11-02T10:15');
    await fireEvent.press(screen.getByRole('button', { name: 'Wylot' }));
    expect(screen.queryByTestId('picker')).toBeNull();
  });

  it('shows an error', async () => {
    await render(<DateTimeField label="Wylot" value="" error="Wybierz datę i godzinę wylotu" onChange={() => {}} />);
    expect(screen.getByText('Wybierz datę i godzinę wylotu')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Wylot' }).props.accessibilityHint).toBe('Wybierz datę i godzinę wylotu');
  });

  it('ignores undefined date from onValueChange without throwing or calling onChange', async () => {
    const onChange = jest.fn();
    await render(<DateTimeField label="Wylot" value="2026-11-01T12:00" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Wylot' }));
    await act(async () => {
      mockOnValueChange?.({}, undefined);
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('supports controlled open state with inlinePicker={false} and external DateTimeField.Picker', async () => {
    const onChange = jest.fn();
    const onOpenChange = jest.fn();
    const { rerender } = await render(
      <DateTimeField
        label="Wylot"
        value=""
        suggested="2026-11-01T12:00"
        open={false}
        onOpenChange={onOpenChange}
        inlinePicker={false}
        onChange={onChange}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Wylot' }));
    expect(onChange).toHaveBeenCalledWith('2026-11-01T12:00');
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.queryByTestId('picker')).toBeNull();

    await rerender(
      <DateTimeField
        label="Wylot"
        value="2026-11-01T12:00"
        open={true}
        onOpenChange={onOpenChange}
        inlinePicker={false}
        onChange={onChange}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Wylot' });
    expect(trigger.props.accessibilityState).toEqual({ expanded: true });
    expect(trigger).toHaveStyle({ borderWidth: input.focusBorderWidth, borderColor: lightTheme.primary });
    expect(screen.queryByTestId('picker')).toBeNull();

    await fireEvent.press(trigger);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    const Picker = DateTimeField.Picker;
    expect(Picker).toBeDefined();
    if (!Picker) return;
    onChange.mockClear();
    await render(<Picker value="2026-11-01T12:00" onChange={onChange} />);
    expect(screen.getByText('picker datetime spinner UTC 2026-11-01T12:00:00.000Z')).toBeTruthy();
    await act(async () => {
      mockOnValueChange?.({}, undefined);
    });
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('picker'));
    expect(onChange).toHaveBeenCalledWith('2026-11-02T10:15');
  });

  // Alpine Origin DESIGN §8 field rules: the field is drawn as a text input.
  describe('look', () => {
    it('is 52dp, surface with a 1dp border; the value is bodyLG text.primary, the placeholder text.tertiary', async () => {
      const { rerender } = await render(<DateTimeField label="Wylot" value="" onChange={() => {}} />);
      const field = screen.getByRole('button', { name: 'Wylot' });
      expect(field).toHaveStyle({
        minHeight: input.height,
        borderRadius: input.radius,
        backgroundColor: lightTheme.surface,
        borderWidth: input.borderWidth,
        borderColor: lightTheme.border,
        paddingHorizontal: input.horizontalPadding,
      });
      expect(screen.getByText('Wybierz datę i godzinę')).toHaveStyle({ ...scale.bodyLarge, color: lightTheme.textTertiary });
      await rerender(<DateTimeField label="Wylot" value="2026-11-02T10:15" onChange={() => {}} />);
      expect(screen.getByText('2 lis 2026, 10:15')).toHaveStyle({ ...scale.bodyLarge, color: lightTheme.textPrimary });
    });

    it('draws the 2dp primary border while the picker is open and while focused', async () => {
      await render(<DateTimeField label="Wylot" value="2026-11-01T12:00" onChange={() => {}} />);
      const field = screen.getByRole('button', { name: 'Wylot' });
      await fireEvent(field, 'focus');
      expect(field).toHaveStyle({ borderWidth: input.focusBorderWidth, borderColor: lightTheme.primary });
      await fireEvent(field, 'blur');
      expect(field).toHaveStyle({ borderWidth: input.borderWidth, borderColor: lightTheme.border });
      await fireEvent.press(field);
      expect(field).toHaveStyle({ borderWidth: input.focusBorderWidth, borderColor: lightTheme.primary });
    });

    it('draws a 2dp semantic.error border on error', async () => {
      await render(<DateTimeField label="Wylot" value="" error="Wybierz datę" onChange={() => {}} />);
      expect(screen.getByRole('button', { name: 'Wylot' })).toHaveStyle({
        borderWidth: input.focusBorderWidth,
        borderColor: semantic.error.light,
      });
    });

    it('tints the wheel with theme.primary and sets themeVariant="light" in light mode', async () => {
      await render(<DateTimeField label="Wylot" value="2026-11-01T12:00" onChange={() => {}} />);
      await fireEvent.press(screen.getByRole('button', { name: 'Wylot' }));
      expect(screen.getByTestId('picker').props.accessibilityHint).toBe(lightTheme.primary);
      expect(mockThemeVariant).toBe('light');
    });

    it('uses the dark colors and sets themeVariant="dark" in dark mode', async () => {
      await render(<DateTimeField label="Wylot" value="2026-11-01T12:00" onChange={() => {}} />, { wrapper: DarkThemeScope });
      await fireEvent.press(screen.getByRole('button', { name: 'Wylot' }));
      expect(screen.getByRole('button', { name: 'Wylot' })).toHaveStyle({
        backgroundColor: darkTheme.surface,
        borderColor: darkTheme.primary,
      });
      expect(screen.getByTestId('picker').props.accessibilityHint).toBe(darkTheme.primary);
      expect(mockThemeVariant).toBe('dark');
    });
  });
});
