import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { TimelineRow } from '@/components/TimelineRow';
import i18n from '@/i18n';
import { colors, tokens } from '@/theme/tokens';

const { timeline } = tokens.components;
const hidden = { includeHiddenElements: true } as const;

describe('TimelineRow', () => {
  it('confirmed: solid 10 dp primary node, time, title, subtitle, children and a rail', async () => {
    await render(
      <TimelineRow variant="confirmed" time="09:00" title="Wat Pho" subtitle="Świątynia">
        <Text>extra</Text>
      </TimelineRow>,
    );
    expect(screen.getByText('09:00')).toHaveStyle(tokens.typography.scale.scheduleTime);
    expect(screen.getByText('Wat Pho')).toHaveStyle(tokens.typography.scale.scheduleTitle);
    expect(screen.getByText('Świątynia')).toBeTruthy();
    expect(screen.getByText('extra')).toBeTruthy();
    expect(screen.getByTestId('timeline-node', hidden)).toHaveStyle({
      width: timeline.confirmedNodeSize,
      backgroundColor: colors.light.primary,
    });
    expect(screen.getByTestId('timeline-rail', hidden)).toHaveStyle({ width: timeline.railWidth, backgroundColor: colors.light.border });
  });

  it('next: 12 dp primary dot with a 3 dp primarySoft ring and the localized Next label', async () => {
    await i18n.changeLanguage('pl');
    await render(<TimelineRow variant="next" time="11:00" title="Lunch" />);
    // Mockup: 12 dp dot + `box-shadow: 0 0 0 3px primary-soft`, so the ring sits outside (18 dp overall).
    expect(screen.getByTestId('timeline-node', hidden)).toHaveStyle({
      width: timeline.currentNodeSize + 2 * timeline.currentNodeRing,
      padding: timeline.currentNodeRing,
      backgroundColor: colors.light.primarySoft,
    });
    expect(screen.getByTestId('timeline-node-dot', hidden)).toHaveStyle({
      width: timeline.currentNodeSize,
      height: timeline.currentNodeSize,
      backgroundColor: colors.light.primary,
    });
    expect(screen.getByText('Następny')).toBeTruthy();
  });

  it('ai: hollow node, surface fill inside a 2 dp gradient ring', async () => {
    await render(<TimelineRow variant="ai" time="14:00" title="Chinatown" />);
    expect(screen.getByTestId('timeline-node-inner', hidden)).toHaveStyle({ backgroundColor: colors.light.surface });
    expect(screen.getByTestId('timeline-node', hidden)).toHaveStyle({ padding: timeline.aiNodeBorder, width: timeline.aiNodeSize });
  });

  it('the last row ends the rail', async () => {
    await render(<TimelineRow variant="confirmed" time="20:00" title="Kolacja" isLast />);
    expect(screen.queryByTestId('timeline-rail', hidden)).toBeNull();
  });

  it('renders no time or title text when they are missing', async () => {
    await render(
      <TimelineRow variant="ai">
        <Text>card</Text>
      </TimelineRow>,
    );
    expect(screen.getByText('card')).toBeTruthy();
    expect(screen.queryAllByText('')).toHaveLength(0);
  });

  it('uses textPrimary for time (WCAG §2.5), caps font scaling at 1.4 (§3.2), and hides the decorative rail column from screen readers (§6.3)', async () => {
    await render(<TimelineRow variant="confirmed" time="09:00" title="Wat Pho" />);
    const time = screen.getByText('09:00');
    expect(time).toHaveStyle({ color: colors.light.textPrimary });
    expect(time.props.maxFontSizeMultiplier).toBe(1.4);
    const railCol = screen.getByTestId('timeline-rail-column', { includeHiddenElements: true });
    expect(railCol.props['aria-hidden']).toBe(true);
    expect(railCol.props.accessibilityElementsHidden).toBe(true);
    expect(railCol.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('railAbove: a rail segment fills the space above the node and the node does not move', async () => {
    const { toJSON } = await render(<TimelineRow variant="confirmed" title="A" />);
    const plain = JSON.stringify(toJSON()).includes('timeline-rail-above');
    expect(plain).toBe(false);
    expect(screen.queryByTestId('timeline-rail-above', hidden)).toBeNull();
    const nodeBefore = StyleSheet.flatten(screen.getByTestId('timeline-node', hidden).props.style);
    await screen.rerender(<TimelineRow variant="confirmed" title="A" railAbove />);
    expect(screen.getByTestId('timeline-rail-above', hidden)).toHaveStyle({
      width: timeline.railWidth,
      height: tokens.spacing[1],
      backgroundColor: colors.light.border,
    });
    expect(StyleSheet.flatten(screen.getByTestId('timeline-node', hidden).props.style)).toEqual(nodeBefore);
    expect(StyleSheet.flatten(screen.getByTestId('timeline-rail-column', hidden).props.style).paddingTop).toBe(tokens.spacing[1]);
  });
});
