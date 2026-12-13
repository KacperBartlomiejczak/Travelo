import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { SegmentedControl } from '@/components/SegmentedControl';
import * as haptics from '@/hooks/haptics';
import { darkTheme, lightTheme } from '@/theme/theme';
import { components, focusRing, layout, semantic, tokens, typography } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// Records the scale each pressIn asks the shared press hook for (ui-polish-motion M2).
const mockPressIn = jest.fn();
jest.mock('@/components/usePressScale', () => {
  const actual: typeof import('@/components/usePressScale') = jest.requireActual('@/components/usePressScale');
  return {
    usePressScale: (scale?: number) => {
      const hook = actual.usePressScale(scale);
      return { ...hook, onPressIn: () => { mockPressIn(scale); hook.onPressIn(); } };
    },
  };
});

const { segmentedControl: segmented } = components;
const flat = (element: ReturnType<typeof screen.getByRole>) => StyleSheet.flatten(element.props.style);
const press = (element: ReturnType<typeof screen.getByRole>) =>
  fireEvent(element, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });

const options = [
  { value: 'THB', label: 'THB' },
  { value: 'PLN', label: 'PLN' },
];

describe('SegmentedControl', () => {
  it('is a labelled group of radio options', async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={onChange} />);
    // The group is not an accessibility element itself (that would merge the options for VoiceOver).
    expect(screen.getByLabelText('Waluta').props.accessibilityRole).toBe('radiogroup');
    expect(screen.getByRole('radio', { name: 'THB' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'PLN' })).not.toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'PLN' }));
    expect(onChange).toHaveBeenCalledWith('PLN');
  });

  it('does not fire onChange when the tapped option is already active', async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'THB' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  // alpine.css .seg.
  it('is a surfaceSecondary track with 4dp padding and the segmented radius', async () => {
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />);
    expect(screen.getByLabelText('Waluta')).toHaveStyle({
      padding: segmented.padding,
      borderRadius: segmented.radius,
      backgroundColor: lightTheme.surfaceSecondary,
    });
  });

  it('draws the selected segment as surface, 44dp minHeight, with elevation.level1 and textPrimary bodyMedium, the rest in textSecondary', async () => {
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />);
    const selected = screen.getByRole('radio', { name: 'THB' });
    expect(selected).toHaveStyle({ backgroundColor: lightTheme.surface, borderRadius: segmented.segmentRadius, minHeight: segmented.height });
    expect(flat(selected).height).toBeUndefined();
    expect(flat(selected)).toMatchObject(lightTheme.elevation.level1);
    expect(screen.getByText('THB')).toHaveStyle({ ...typography.scale.bodyMedium, color: lightTheme.textPrimary });
    const other = screen.getByRole('radio', { name: 'PLN' });
    expect(flat(other).backgroundColor).toBeUndefined();
    expect(flat(other).shadowOpacity).toBeUndefined();
    expect(screen.getByText('PLN')).toHaveStyle({ ...typography.scale.bodyMedium, color: lightTheme.textSecondary });
  });

  it('uses a 1dp border instead of a shadow for the selected segment in dark mode', async () => {
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />, { wrapper: DarkThemeScope });
    expect(screen.getByLabelText('Waluta')).toHaveStyle({ backgroundColor: darkTheme.surfaceSecondary });
    const selected = screen.getByRole('radio', { name: 'THB' });
    expect(selected).toHaveStyle({ backgroundColor: darkTheme.surface });
    expect(flat(selected)).toMatchObject(darkTheme.elevation.level1);
    expect(flat(selected).borderWidth).toBe(1);
    expect(flat(selected).shadowOpacity).toBe(0);
    expect(screen.getByText('PLN')).toHaveStyle({ color: darkTheme.textSecondary });
  });

  // Large font scale: "Systemowy" must shrink down to 0.85, never wrap mid-word.
  it('keeps each label on one line and shrinks the font with minimumFontScale 0.85 instead of wrapping', async () => {
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />);
    for (const text of ['THB', 'PLN']) {
      expect(screen.getByText(text).props.numberOfLines).toBe(1);
      expect(screen.getByText(text).props.adjustsFontSizeToFit).toBe(true);
      expect(screen.getByText(text).props.minimumFontScale).toBe(0.85);
    }
  });

  it('gives an unselected segment an underlay while pressed', async () => {
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />);
    await press(screen.getByRole('radio', { name: 'PLN' }));
    expect(screen.getByRole('radio', { name: 'PLN' })).toHaveStyle({ backgroundColor: lightTheme.surfaceTertiary });
  });

  it('has a 48dp touch target and exposes the checked state', async () => {
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />);
    const { hitSlop } = screen.getByRole('radio', { name: 'PLN' }).props;
    expect(segmented.height + hitSlop.top + hitSlop.bottom).toBe(layout.touchTarget);
    expect(screen.getByRole('radio', { name: 'THB' }).props.accessibilityState).toEqual({ checked: true });
  });

  it('keeps the hitSlop inside the motion wrapper (RN never extends slop past the parent bounds)', async () => {
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />);
    const { hitSlop } = screen.getByRole('radio', { name: 'PLN' }).props;
    const wrapper = StyleSheet.flatten(screen.getAllByTestId('segment-motion')[1].props.style);
    // The wrapper is padded out to cover the slop, and the negative margin keeps the layout size at 44 dp.
    expect(wrapper.paddingVertical).toBeGreaterThanOrEqual(Math.max(hitSlop.top, hitSlop.bottom));
    expect(segmented.height + 2 * wrapper.paddingVertical).toBe(layout.touchTarget);
    expect(wrapper.marginVertical).toBe(-wrapper.paddingVertical);
  });

  it('draws an info focus ring on the focused segment', async () => {
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />);
    await fireEvent(screen.getByRole('radio', { name: 'THB' }), 'focus');
    expect(screen.getByRole('radio', { name: 'THB' })).toHaveStyle({ outlineWidth: focusRing.width, outlineColor: semantic.info.light });
    await fireEvent(screen.getByRole('radio', { name: 'THB' }), 'blur');
    expect(flat(screen.getByRole('radio', { name: 'THB' })).outlineWidth).toBeUndefined();
  });
  it('triggers selection haptics when switching segment, not when tapping active segment (Step P3-b)', async () => {
    const selection = jest.spyOn(haptics, 'selection');
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'THB' }));
    expect(selection).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('radio', { name: 'PLN' }));
    expect(selection).toHaveBeenCalledTimes(1);
    selection.mockRestore();
  });
});

describe('SegmentedControl press motion (ui-polish-motion M2)', () => {
  it('scales a pressed segment by motion.press.chip', async () => {
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />);
    await fireEvent(screen.getByRole('radio', { name: 'PLN' }), 'pressIn');
    expect(mockPressIn).toHaveBeenLastCalledWith(tokens.motion.press.chip);
  });
});

describe('SegmentedControl segment layout (ui-polish-motion M2)', () => {
  it('gives the row share to the motion wrapper and keeps the segment at its minHeight', async () => {
    await render(<SegmentedControl label="Waluta" options={options} value="THB" onChange={() => {}} />);
    const segment = StyleSheet.flatten(screen.getByRole('radio', { name: 'PLN' }).props.style);
    expect(segment.flex).toBeUndefined();
    expect(segment.minHeight).toBe(components.segmentedControl.height);
    expect(segment.height).toBeUndefined();
    for (const wrapper of screen.getAllByTestId('segment-motion')) expect(StyleSheet.flatten(wrapper.props.style).flex).toBe(1);
  });
});
