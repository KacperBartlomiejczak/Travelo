import { fireEvent, render, screen } from '@testing-library/react-native';
import { ArrowUpRight, Map as MapIcon } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import { AISuggestionCard } from '@/components/AISuggestionCard';
import i18n from '@/i18n';
import { aiGradients, tokens } from '@/theme/tokens';

type SvgNode = { props?: { d?: string }; children?: (SvgNode | string)[] | null };
const paths = (n: SvgNode | string): string[] =>
  typeof n === 'string' ? [] : [...(n.props?.d ? [n.props.d] : []), ...(n.children ?? []).flatMap(paths)];
const drawn = async (Icon: typeof MapIcon) => {
  const view = await render(<Icon testID="ref" />);
  const result = paths(view.getByTestId('ref', { includeHiddenElements: true }) as unknown as SvgNode).join('|');
  return result;
};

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

  it('has one trailing IconButton(ArrowUpRight) for Maps, labelled with the place and without repeated text link (R11)', async () => {
    await i18n.changeLanguage('pl');
    const onOpenMaps = jest.fn();
    await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenMaps={onOpenMaps} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    const button = screen.getByRole('button', { name: 'Otwórz w Mapach Google, Wat Pho' });
    expect(StyleSheet.flatten(button.props.style)).toMatchObject({
      width: tokens.components.iconButton.size,
      height: tokens.components.iconButton.size,
    });
    expect(screen.queryByText('Otwórz w Mapach Google')).toBeNull();
    expect(screen.getByTestId('ai-card-maps-icon', { includeHiddenElements: true })).toBeTruthy();
    fireEvent.press(button);
    expect(onOpenMaps).toHaveBeenCalledTimes(1);
  });

  it('has no Maps button without onOpenMaps and no reason text for an empty reason', async () => {
    await render(<AISuggestionCard title="Wat Pho" reason="" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryAllByText('')).toHaveLength(0);
  });

  it('reads title, address, match line and reason in that order, the match as one sentence', async () => {
    await render(<AISuggestionCard title="Wat Pho" address="Chetuphon Rd" matches={['3 z 4 osób lubi kulturę']} reason="Spokojna świątynia rano" />);
    const texts = screen.getAllByText(/^(Wat Pho|Chetuphon Rd|3 z 4 osób lubi kulturę|Spokojna świątynia rano)$/).map((n) => n.props.children);
    expect(texts).toEqual(['Wat Pho', 'Chetuphon Rd', '3 z 4 osób lubi kulturę', 'Spokojna świątynia rano']);
    const match = screen.getByText('3 z 4 osób lubi kulturę');
    expect(match).toHaveStyle(tokens.typography.scale.bodyMedium);
    expect(match).toHaveStyle({ fontVariant: ['tabular-nums'] });
    expect(match.props.numberOfLines).toBeUndefined();
  });

  it('shows the address as a caption with a 14 px pin', async () => {
    await render(<AISuggestionCard title="Wat Pho" reason="r" address="Chetuphon Rd" />);
    expect(screen.getByText('Chetuphon Rd')).toHaveStyle(tokens.typography.scale.caption);
    expect(screen.getByTestId('ai-card-address-icon', { includeHiddenElements: true }).props.width).toBe(tokens.iconography.size.xxs);
  });

  describe('official website', () => {
    it('shows a "Strona" text button next to Maps, labelled with the place, only with onOpenWebsite', async () => {
      await i18n.changeLanguage('pl');
      const onOpenWebsite = jest.fn();
      await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenMaps={jest.fn()} onOpenWebsite={onOpenWebsite} />);
      expect(screen.getByText('Strona')).toBeTruthy();
      const button = screen.getByRole('button', { name: 'Strona miejsca, Wat Pho' });
      expect(StyleSheet.flatten(button.props.style).minHeight).toBeGreaterThanOrEqual(48);
      expect(screen.getByRole('button', { name: 'Otwórz w Mapach Google, Wat Pho' })).toBeTruthy();
      fireEvent.press(button);
      expect(onOpenWebsite).toHaveBeenCalledTimes(1);
    });

    it('says "Strona" visibly while the accessible name keeps the full words', async () => {
      await i18n.changeLanguage('pl');
      await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenWebsite={jest.fn()} />);
      expect(screen.getByText('Strona')).toBeTruthy();
      expect(screen.queryByText('Strona miejsca')).toBeNull();
    });

    it('says "Website" visibly while the accessible name keeps the full words', async () => {
      await i18n.changeLanguage('en');
      await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenWebsite={jest.fn()} />);
      expect(screen.getByText('Website')).toBeTruthy();
      expect(screen.queryByText('Official website')).toBeNull();
      expect(screen.getByRole('button', { name: 'Official website, Wat Pho' })).toBeTruthy();
    });

    it('is English and never calls the link a booking', async () => {
      await i18n.changeLanguage('en');
      await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenWebsite={jest.fn()} />);
      expect(screen.getByRole('button', { name: 'Official website, Wat Pho' })).toBeTruthy();
      expect(screen.queryByText(/book|reserv|rezerw/i)).toBeNull();
    });

    it('has no website button without onOpenWebsite', async () => {
      await i18n.changeLanguage('pl');
      await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenMaps={jest.fn()} />);
      expect(screen.queryByText('Strona')).toBeNull();
    });
  });

  it('draws the Maps button as a map, not an arrow', async () => {
    await i18n.changeLanguage('pl');
    await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenMaps={jest.fn()} />);
    const icon = paths(screen.getByTestId('ai-card-maps-icon', { includeHiddenElements: true }) as unknown as SvgNode).join('|');

    const outer = StyleSheet.flatten(screen.getByTestId('icon-button-motion').props.style);
    expect(outer.marginRight).toBe(-14);
    const pressable = StyleSheet.flatten(screen.getByRole('button', { name: 'Otwórz w Mapach Google, Wat Pho' }).props.style);
    expect(pressable).toMatchObject({ width: 48, height: 48 });
    expect(icon).toBe(await drawn(MapIcon));
    expect(icon).not.toBe(await drawn(ArrowUpRight));
  });

  it('gives the Website text button 8 dp side padding and keeps it 48 dp tall', async () => {
    await i18n.changeLanguage('pl');
    await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenWebsite={jest.fn()} />);
    const style = StyleSheet.flatten(screen.getByRole('button', { name: 'Strona miejsca, Wat Pho' }).props.style);
    expect(style).toMatchObject({ paddingHorizontal: tokens.spacing[2] });
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
  });

  it('wraps the actions row on large text instead of overflowing, keeping 48 targets', async () => {
    await i18n.changeLanguage('pl');
    await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenMaps={jest.fn()} onOpenWebsite={jest.fn()} />);
    const row = StyleSheet.flatten(screen.getByTestId('ai-card-actions').props.style);
    expect(row).toMatchObject({ flexWrap: 'wrap', justifyContent: 'flex-end' });
    expect(StyleSheet.flatten(screen.getByTestId('ai-card-website').props.style).flexShrink).toBe(1);
    expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Strona miejsca, Wat Pho' }).props.style).minHeight).toBeGreaterThanOrEqual(48);
  });
});
