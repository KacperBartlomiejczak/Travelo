import { fireEvent, render, screen } from '@testing-library/react-native';

import { AISuggestionCard } from '@/components/AISuggestionCard';
import i18n from '@/i18n';
import { aiGradients } from '@/theme/tokens';

describe('AISuggestionCard', () => {
  it('shows the AI badge, place name, reason and match lines on the AI surface with a signature border', async () => {
    await i18n.changeLanguage('pl');
    await render(
      <AISuggestionCard title="Wat Pho" reason="Spokojna świątynia rano" matches={['Kultura · 3 z 4']} onOpenMaps={jest.fn()} />,
    );
    expect(screen.getByText('Propozycja AI')).toBeTruthy();
    expect(screen.getByText('Wat Pho')).toBeTruthy();
    expect(screen.getByText('Spokojna świątynia rano')).toBeTruthy();
    expect(screen.getByText('Kultura · 3 z 4')).toBeTruthy();
    expect(screen.getByTestId('ai-card-border').props.locations).toEqual(aiGradients.signature.locations);
  });

  it('has one action, Open in Google Maps, labelled with the place', async () => {
    await i18n.changeLanguage('pl');
    const onOpenMaps = jest.fn();
    await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenMaps={onOpenMaps} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    fireEvent.press(screen.getByRole('button', { name: 'Otwórz w Mapach Google, Wat Pho' }));
    expect(onOpenMaps).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Otwórz w Mapach Google')).toBeTruthy();
  });
});
