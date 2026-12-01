import { render, screen } from '@testing-library/react-native';
import { processColor, StyleSheet, Text } from 'react-native';

import { AICardFrame } from '@/components/AICardFrame';
import { aiGradients, tokens } from '@/theme/tokens';

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

const { aiCard } = tokens.components;

describe('AICardFrame', () => {
  it.each(['light', 'dark'] as const)('draws a 1 dp signature border and the %s AI surface from tokens', async (mode) => {
    mockScheme = mode;
    await render(
      <AICardFrame testID="frame" accessibilityLabel="Card">
        <Text>Inside</Text>
      </AICardFrame>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('frame').props.style)).toMatchObject({ borderRadius: aiCard.radius, padding: aiCard.borderWidth });
    expect(screen.getByLabelText('Card')).toBeTruthy();
    const border = screen.getByTestId('ai-card-border');
    expect(border.props.colors).toEqual(aiGradients.signature.colors.map((c) => processColor(c)));
    expect(border.props.locations).toEqual(aiGradients.signature.locations);
    const surface = screen.getByTestId('ai-card-surface');
    expect(surface.props.colors).toEqual(aiGradients.surface[mode].colors.map((c) => processColor(c)));
    expect(surface.props.locations).toEqual(aiGradients.surface[mode].locations);
    expect(StyleSheet.flatten(surface.props.style)).toMatchObject({
      borderRadius: aiCard.radius - aiCard.borderWidth,
      padding: aiCard.padding - aiCard.borderWidth,
      gap: tokens.spacing[2],
    });
    expect(screen.getByText('Inside')).toBeTruthy();
  });

  it('lets the caller lay out the content', async () => {
    await render(
      <AICardFrame contentStyle={{ flexDirection: 'row', gap: tokens.spacing[3] }}>
        <Text>Inside</Text>
      </AICardFrame>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('ai-card-surface').props.style)).toMatchObject({ flexDirection: 'row', gap: tokens.spacing[3] });
  });
});
