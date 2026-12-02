import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { Card } from '@/components/Card';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const { card } = tokens.components;
const style = () => StyleSheet.flatten(screen.getByTestId('card').props.style);

// DESIGN §8.8, alpine.css `.card` / `.group`.
describe('Card', () => {
  it('renders its children', async () => {
    await render(
      <Card testID="card">
        <Text>inside</Text>
      </Card>,
    );
    expect(screen.getByText('inside')).toBeTruthy();
  });

  it.each([
    ['light', lightTheme, undefined],
    ['dark', darkTheme, DarkThemeScope],
  ] as const)('outlined (default, %s): surface, 1dp border, 16dp radius and padding', async (_mode, theme, wrapper) => {
    await render(<Card testID="card">{null}</Card>, { wrapper });
    expect(style()).toMatchObject({
      backgroundColor: theme.surface,
      borderRadius: card.radius,
      padding: card.padding,
      borderWidth: card.borderWidth,
      borderColor: theme.border,
    });
    expect([card.radius, card.padding, card.borderWidth]).toEqual([16, 16, 1]);
  });

  it.each([
    ['light', lightTheme, undefined],
    ['dark', darkTheme, DarkThemeScope],
  ] as const)('grouped (%s): surfaceSecondary, no border, same radius and padding', async (_mode, theme, wrapper) => {
    await render(
      <Card testID="card" variant="grouped">
        {null}
      </Card>,
      { wrapper },
    );
    expect(style()).toMatchObject({ backgroundColor: theme.surfaceSecondary, borderRadius: card.radius, padding: card.padding });
    expect(style().borderWidth).toBeUndefined();
  });

  it('passes onLayout on to the view', async () => {
    const onLayout = jest.fn();
    await render(
      <Card testID="card" onLayout={onLayout}>
        {null}
      </Card>,
    );
    expect(screen.getByTestId('card').props.onLayout).toBe(onLayout);
  });
});
