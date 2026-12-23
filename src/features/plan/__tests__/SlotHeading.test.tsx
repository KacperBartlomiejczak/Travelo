import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { SlotHeading } from '@/features/plan/SlotHeading';
import { colors, tokens } from '@/theme/tokens';

const { timeline } = tokens.components;
const hidden = { includeHiddenElements: true } as const;
const axis = timeline.timeColumnWidth + (timeline.railColumnWidth - timeline.railWidth) / 2;

describe('SlotHeading', () => {
  it('first heading: no rail, top padding spacing[1]', async () => {
    await render(<SlotHeading label="Rano" isFirst background={colors.light.background} />);
    expect(screen.queryByTestId('slot-heading-rail', hidden)).toBeNull();
    expect(screen.getByText('Rano')).toBeOnTheScreen();
    expect(StyleSheet.flatten(screen.getByTestId('slot-heading').props.style)).toMatchObject({ paddingTop: tokens.spacing[1], paddingBottom: tokens.spacing[2] });
  });

  it('later heading: a hidden full-height rail on the node axis, behind the label', async () => {
    await render(<SlotHeading label="Wieczór" isFirst={false} background={colors.light.background} />);
    const rail = screen.getByTestId('slot-heading-rail', hidden);
    expect(rail).toHaveStyle({ position: 'absolute', top: 0, bottom: 0, left: axis, width: timeline.railWidth, backgroundColor: colors.light.border });
    expect(rail.props.pointerEvents).toBe('none');
    expect(rail.props['aria-hidden']).toBe(true);
    expect(rail.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(screen.queryByTestId('slot-heading-rail')).toBeNull();
    const heading = screen.getByTestId('slot-heading');
    expect(StyleSheet.flatten(heading.props.style).paddingTop).toBe(tokens.spacing[3]);
    // rail is painted first, so the label sits on top of it
    expect(heading.children[0]).toBe(rail);
    expect(screen.getByText('Wieczór')).toHaveStyle({ backgroundColor: colors.light.background });
  });

  it('with an action: keeps the slot-heading-row; status starts after the rail column', async () => {
    await render(
      <SlotHeading label="Rano" isFirst={false} background={colors.light.background} action={<Text>act</Text>} status={<Text>stat</Text>} />,
    );
    expect(screen.getByTestId('slot-heading-row')).toBeTruthy();
    expect(screen.getByText('act')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('slot-heading-status').props.style).paddingLeft).toBe(timeline.timeColumnWidth + timeline.railColumnWidth);
  });

  it('without a status adds no status wrapper', async () => {
    await render(<SlotHeading label="Rano" isFirst={false} background={colors.light.background} />);
    expect(screen.queryByTestId('slot-heading-status')).toBeNull();
  });

  it('with an action the label leaves vertical centring to the row; without one it stays flex-start', async () => {
    const { rerender } = await render(<SlotHeading label="Rano" isFirst background={colors.light.background} action={<Text>act</Text>} />);
    expect(StyleSheet.flatten(screen.getByText('Rano').props.style).alignSelf).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByTestId('slot-heading-row').props.style)).toMatchObject({ alignItems: 'center', justifyContent: 'space-between' });
    expect(StyleSheet.flatten(screen.getByText('Rano').props.style).flexGrow).toBeUndefined();
    await rerender(<SlotHeading label="Rano" isFirst background={colors.light.background} />);
    expect(StyleSheet.flatten(screen.getByText('Rano').props.style).alignSelf).toBe('flex-start');
  });
});
