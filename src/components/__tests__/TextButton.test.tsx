import { fireEvent, render, screen } from '@testing-library/react-native';
import { Plus } from 'lucide-react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { TextButton } from '@/components/TextButton';
import { darkTheme, lightTheme } from '@/theme/theme';
import { semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// Records the timing the press scale animates to (the Reanimated mock turns animations into plain numbers, and the
// press scale never re-renders, so the rendered style cannot show it).
const mockWithTiming = jest.fn((toValue: unknown, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: unknown, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
}));

const { button } = tokens.components;
const { focusRing } = tokens;
const grant = { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() };
const flat = (element: ReturnType<typeof screen.getByRole>) => StyleSheet.flatten(element.props.style);
const scaleOf = () => {
  const transform = StyleSheet.flatten(screen.getByTestId('text-button-motion').props.style).transform as
    | { scale: number }[]
    | undefined;
  return transform?.find((entry) => 'scale' in entry)?.scale;
};

afterEach(() => jest.restoreAllMocks());

type Variant = 'secondary' | 'ghost' | 'destructive';
const variants: Variant[] = ['secondary', 'ghost', 'destructive'];

// Alpine Origin DESIGN §8.1: secondary, ghost, destructive.
describe.each([
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const)('TextButton (%s)', (_mode, theme, wrapper) => {
  const renderButton = (variant: Variant, props: Partial<React.ComponentProps<typeof TextButton>> = {}) =>
    render(<TextButton variant={variant} label="Zapisz" onPress={jest.fn()} {...props} />, { wrapper });
  const fill = (variant: Variant) =>
    variant === 'destructive' ? semantic.error[theme.mode] : variant === 'secondary' ? theme.surfaceSecondary : 'transparent';
  const ink = (variant: Variant) =>
    variant === 'destructive' ? theme.onError : variant === 'secondary' ? theme.textPrimary : theme.primary;

  it.each(variants)('%s: 48dp, radius 12, no border, its fill and label color', async (variant) => {
    await renderButton(variant);
    const b = screen.getByRole('button', { name: 'Zapisz' });
    expect(b).toBeEnabled();
    expect(b).toHaveStyle({ minHeight: button.height, borderRadius: button.radius, backgroundColor: fill(variant) });
    expect(flat(b).borderWidth).toBeUndefined();
    expect(screen.getByText('Zapisz')).toHaveStyle({ color: ink(variant) });
  });

  it.each(variants)('%s: calls onPress, can carry a longer screen-reader label', async (variant) => {
    const onPress = jest.fn();
    await renderButton(variant, { onPress, accessibilityLabel: 'Zapisz zmiany' });
    await fireEvent.press(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each(variants)('%s: pressed adds a 4% ink overlay, the fill stays', async (variant) => {
    await renderButton(variant);
    const b = screen.getByRole('button', { name: 'Zapisz' });
    expect(screen.queryByTestId('text-button-overlay')).toBeNull();
    await fireEvent(b, 'responderGrant', grant);
    expect(flat(screen.getByTestId('text-button-overlay'))).toMatchObject({
      backgroundColor: theme.textPrimary,
      opacity: button.pressedOverlayOpacity,
    });
    expect(b).toHaveStyle({ backgroundColor: fill(variant) });
  });

  it.each(variants)('%s: disabled uses surfaceSecondary and textTertiary, not pressable', async (variant) => {
    const onPress = jest.fn();
    await renderButton(variant, { onPress, disabled: true });
    const b = screen.getByRole('button', { name: 'Zapisz' });
    await fireEvent.press(b);
    expect(onPress).not.toHaveBeenCalled();
    expect(b).toBeDisabled();
    expect(flat(b).backgroundColor).toBe(theme.surfaceSecondary);
    expect(flat(b).opacity).toBeUndefined();
    expect(screen.getByText('Zapisz')).toHaveStyle({ color: theme.textTertiary });
  });

  it.each(variants)('%s: focused shows a 2dp info ring', async (variant) => {
    await renderButton(variant);
    const b = screen.getByRole('button', { name: 'Zapisz' });
    await fireEvent(b, 'focus');
    expect(b).toHaveStyle({
      outlineWidth: focusRing.width,
      outlineOffset: focusRing.offset,
      outlineColor: semantic.info[theme.mode],
    });
    await fireEvent(b, 'blur');
    expect(b).not.toHaveStyle({ outlineWidth: focusRing.width });
  });

  it.each(variants)('%s: icon is 20dp in the label color', async (variant) => {
    await renderButton(variant, { icon: Plus });
    const icon = screen.getByTestId('text-button-icon', { includeHiddenElements: true });
    expect(icon.props.width).toBe(button.leadingIconSize);
    expect(icon.props.stroke).toBe(ink(variant));
  });

  it.each(variants)('%s: loading shows a spinner in the icon slot, keeps colors and label, busy, not pressable', async (variant) => {
    const onPress = jest.fn();
    await renderButton(variant, { onPress, icon: Plus, loading: true });
    const b = screen.getByRole('button', { name: 'Zapisz' });
    await fireEvent.press(b);
    expect(onPress).not.toHaveBeenCalled();
    expect(b).toBeBusy();
    expect(b).toHaveStyle({ backgroundColor: fill(variant) });
    expect(screen.getByTestId('text-button-spinner-icon', { includeHiddenElements: true }).props.stroke).toBe(ink(variant));
    expect(screen.queryByTestId('text-button-icon')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('text-button-spinner-slot').props.style)).toMatchObject({
      width: button.leadingIconSize,
    });
  });

  it('labels: secondary 14/600, ghost and destructive buttonSmall 14/700', async () => {
    const view = await renderButton('secondary');
    expect(screen.getByText('Zapisz')).toHaveStyle({ fontSize: 14, fontWeight: '600' });
    await view.unmount();
    const ghost = await renderButton('ghost');
    expect(screen.getByText('Zapisz')).toHaveStyle({ fontSize: 14, fontWeight: '700' });
    await ghost.unmount();
    await renderButton('destructive');
    expect(screen.getByText('Zapisz')).toHaveStyle({ fontSize: 14, fontWeight: '700' });
  });
});

describe('TextButton pressed motion', () => {
  it('scales while pressed', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<TextButton variant="secondary" label="Zapisz" onPress={jest.fn()} />);
    expect(scaleOf()).toBe(1);
    mockWithTiming.mockClear();
    await fireEvent(screen.getByRole('button', { name: 'Zapisz' }), 'pressIn');
    expect(mockWithTiming).toHaveBeenLastCalledWith(tokens.motion.press.button, expect.objectContaining({ duration: tokens.motion.duration.instant }));
  });

  it('does not scale when the system asks to reduce motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<TextButton variant="secondary" label="Zapisz" onPress={jest.fn()} />);
    await fireEvent(screen.getByRole('button', { name: 'Zapisz' }), 'pressIn');
    expect(scaleOf()).toBe(1);
  });
});

describe('TextButton flushLeft', () => {
  it('drops only the left padding and keeps the 48 dp target', async () => {
    await render(<TextButton variant="ghost" label="Zapisz" onPress={jest.fn()} flushLeft />);
    expect(flat(screen.getByRole('button', { name: 'Zapisz' }))).toMatchObject({ paddingHorizontal: button.horizontalPadding, paddingLeft: 0, minHeight: button.height });
  });
});

describe('TextButton selected', () => {
  it('says the selected state only when the caller gives one', async () => {
    const view = await render(<TextButton variant="secondary" label="Zapisz" onPress={jest.fn()} />);
    expect(screen.getByRole('button').props.accessibilityState.selected).toBeUndefined();
    await view.unmount();
    await render(<TextButton variant="secondary" label="Zapisz" onPress={jest.fn()} selected />);
    expect(screen.getByRole('button')).toBeSelected();
  });

  it('stays transparent when disabled and flushLeft', async () => {
    await render(<TextButton variant="ghost" label="Zapisz" onPress={jest.fn()} flushLeft disabled />);
    expect(flat(screen.getByRole('button'))).toMatchObject({ backgroundColor: 'transparent' });
  });
});

describe('TextButton compact', () => {
  it('changes only the side padding to 8 dp', async () => {
    await render(<TextButton variant="ghost" label="Zapisz" compact onPress={jest.fn()} />);
    expect(flat(screen.getByRole('button', { name: 'Zapisz' }))).toMatchObject({ paddingHorizontal: tokens.spacing[2], minHeight: button.height, borderRadius: button.radius });
  });

  it('keeps the default side padding without it', async () => {
    await render(<TextButton variant="ghost" label="Zapisz" onPress={jest.fn()} />);
    expect(flat(screen.getByRole('button', { name: 'Zapisz' })).paddingHorizontal).toBe(button.horizontalPadding);
  });
});
