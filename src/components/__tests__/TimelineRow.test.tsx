import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { TimelineRow } from '@/components/TimelineRow';
import i18n from '@/i18n';
import { colors, tokens } from '@/theme/tokens';

const { timeline } = tokens.components;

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
    expect(screen.getByTestId('timeline-node')).toHaveStyle({
      width: timeline.confirmedNodeSize,
      backgroundColor: colors.light.primary,
    });
    expect(screen.getByTestId('timeline-rail')).toHaveStyle({ width: timeline.railWidth, backgroundColor: colors.light.border });
  });

  it('next: 12 dp primary dot with a 3 dp primarySoft ring and the localized Next label', async () => {
    await i18n.changeLanguage('pl');
    await render(<TimelineRow variant="next" time="11:00" title="Lunch" />);
    // Mockup: 12 dp dot + `box-shadow: 0 0 0 3px primary-soft`, so the ring sits outside (18 dp overall).
    expect(screen.getByTestId('timeline-node')).toHaveStyle({
      width: timeline.currentNodeSize + 2 * timeline.currentNodeRing,
      padding: timeline.currentNodeRing,
      backgroundColor: colors.light.primarySoft,
    });
    expect(screen.getByTestId('timeline-node-dot')).toHaveStyle({
      width: timeline.currentNodeSize,
      height: timeline.currentNodeSize,
      backgroundColor: colors.light.primary,
    });
    expect(screen.getByText('Następny')).toBeTruthy();
  });

  it('ai: hollow node, surface fill inside a 2 dp gradient ring', async () => {
    await render(<TimelineRow variant="ai" time="14:00" title="Chinatown" />);
    expect(screen.getByTestId('timeline-node-inner')).toHaveStyle({ backgroundColor: colors.light.surface });
    expect(screen.getByTestId('timeline-node')).toHaveStyle({ padding: timeline.aiNodeBorder, width: timeline.aiNodeSize });
  });

  it('the last row ends the rail', async () => {
    await render(<TimelineRow variant="confirmed" time="20:00" title="Kolacja" isLast />);
    expect(screen.queryByTestId('timeline-rail')).toBeNull();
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
});
