import { fireEvent, render, screen } from '@testing-library/react-native';
import { ArrowUpRight, Map as MapIcon } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import i18n from '@/i18n';
import { tokens } from '@/theme/tokens';

import { AddedStopCard } from '../AddedStopCard';

type SvgNode = { props?: { d?: string }; children?: (SvgNode | string)[] | null };
const paths = (n: SvgNode | string): string[] =>
  typeof n === 'string' ? [] : [...(n.props?.d ? [n.props.d] : []), ...(n.children ?? []).flatMap(paths)];
const drawn = async (Icon: typeof MapIcon) => {
  const view = await render(<Icon testID="ref" />);
  const result = paths(view.getByTestId('ref', { includeHiddenElements: true }) as unknown as SvgNode).join('|');
  return result;
};

describe('AddedStopCard actions', () => {
  it('says "Strona" visibly while the accessible name keeps the full words', async () => {
    await i18n.changeLanguage('pl');
    const onOpenWebsite = jest.fn();
    await render(<AddedStopCard title="Wat Pho" onOpenWebsite={onOpenWebsite} />);
    expect(screen.getByText('Strona')).toBeTruthy();
    expect(screen.queryByText('Strona miejsca')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Strona miejsca, Wat Pho' }));
    expect(onOpenWebsite).toHaveBeenCalledTimes(1);
  });

  it('says "Website" visibly while the accessible name keeps the full words', async () => {
    await i18n.changeLanguage('en');
    await render(<AddedStopCard title="Wat Pho" onOpenWebsite={jest.fn()} />);
    expect(screen.getByText('Website')).toBeTruthy();
    expect(screen.queryByText('Official website')).toBeNull();
    expect(screen.getByRole('button', { name: 'Official website, Wat Pho' })).toBeTruthy();
  });

  it('gives the Website button 8 dp side padding and keeps it 48 dp tall', async () => {
    await i18n.changeLanguage('pl');
    await render(<AddedStopCard title="Wat Pho" onOpenWebsite={jest.fn()} />);
    const style = StyleSheet.flatten(screen.getByRole('button', { name: 'Strona miejsca, Wat Pho' }).props.style);
    expect(style).toMatchObject({ paddingHorizontal: tokens.spacing[2] });
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
  });

  it('draws the Maps button as a map, keeps its label, and the row still wraps', async () => {
    await i18n.changeLanguage('pl');
    const mapDrawing = await drawn(MapIcon);
    const arrowDrawing = await drawn(ArrowUpRight);
    const onOpenMaps = jest.fn();
    await render(<AddedStopCard title="Wat Pho" onOpenMaps={onOpenMaps} onOpenWebsite={jest.fn()} />);
    const button = screen.getByRole('button', { name: 'Otwórz w Mapach Google, Wat Pho' });
    const icon = paths(screen.getByTestId('icon-button-icon', { includeHiddenElements: true }) as unknown as SvgNode).join('|');

    const outer = StyleSheet.flatten(screen.getByTestId('icon-button-motion').props.style);
    expect(outer.marginRight).toBe(-14);
    const pressable = StyleSheet.flatten(screen.getByRole('button', { name: 'Otwórz w Mapach Google, Wat Pho' }).props.style);
    expect(pressable).toMatchObject({ width: 48, height: 48 });
    fireEvent.press(button);
    expect(onOpenMaps).toHaveBeenCalledTimes(1);
    expect(StyleSheet.flatten(screen.getByTestId('added-stop-actions').props.style).flexWrap).toBe('wrap');
    expect(icon).toBe(mapDrawing);
    expect(icon).not.toBe(arrowDrawing);
  });
});
