import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import i18n from '@/i18n';
import { tokens } from '@/theme/tokens';

import { AdjustEntry } from '../AdjustEntry';

describe('AdjustEntry on a card', () => {
  it('is a text button with 8 dp side padding and a 48 dp height', async () => {
    await i18n.changeLanguage('pl');
    await render(<AdjustEntry label="Dostosuj: Alfama" place="card" locked={false} onPress={jest.fn()} />);
    const style = StyleSheet.flatten(screen.getByRole('button', { name: 'Dostosuj: Alfama' }).props.style);
    expect(style).toMatchObject({ paddingHorizontal: tokens.spacing[2] });
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
  });
});
