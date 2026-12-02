import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { AISuggestionCard } from '@/components/AISuggestionCard';
import i18n from '@/i18n';
import { aiGradients, tokens } from '@/theme/tokens';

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

type RenderedNode = { type: unknown; children: (RenderedNode | string)[] };
const countTypes = (node: RenderedNode, target: string): number =>
  (node.type === target ? 1 : 0) +
  node.children.reduce((sum, child) => sum + (typeof child === 'string' ? 0 : countTypes(child, target)), 0);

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

  it('has no Maps button without onOpenMaps and no reason text for an empty reason', async () => {
    await render(<AISuggestionCard title="Wat Pho" reason="" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryAllByText('')).toHaveLength(0);
  });

  it('shows the address as a caption with a 14 px pin', async () => {
    await render(<AISuggestionCard title="Wat Pho" reason="r" address="Chetuphon Rd" />);
    expect(screen.getByText('Chetuphon Rd')).toHaveStyle(tokens.typography.scale.caption);
    expect(screen.getByTestId('ai-card-address-icon', { includeHiddenElements: true }).props.width).toBe(tokens.iconography.size.xxs);
  });

  it('lets the Maps action and its label wrap inside the card at large font scales', async () => {
    await i18n.changeLanguage('pl');
    await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenMaps={jest.fn()} />);
    const button = screen.getByRole('button', { name: 'Otwórz w Mapach Google, Wat Pho' });
    expect(StyleSheet.flatten(button.props.style).maxWidth).toBe('100%');
    expect(StyleSheet.flatten(screen.getByText('Otwórz w Mapach Google').props.style).flexShrink).toBe(1);
  });

  it('uses an ExternalLink icon (16 px) for the Maps action rather than duplicating MapPin', async () => {
    await i18n.changeLanguage('pl');
    await render(<AISuggestionCard title="Wat Pho" reason="r" address="Chetuphon Rd" onOpenMaps={jest.fn()} />);
    const icon = screen.getByTestId('ai-card-maps-icon', { includeHiddenElements: true });
    expect(icon.props.width).toBe(tokens.iconography.size.xs);
    // ExternalLink draws three paths and no circle (MapPin draws one path and one circle).
    expect(countTypes(icon as unknown as RenderedNode, 'RNSVGPath')).toBe(3);
    expect(countTypes(icon as unknown as RenderedNode, 'RNSVGCircle')).toBe(0);
  });
});

describe('AISuggestionCard press motion (ui-polish-motion M2)', () => {
  it('scales the pressed Maps action by motion.press.ai', async () => {
    await i18n.changeLanguage('pl');
    await render(<AISuggestionCard title="Wat Pho" reason="r" onOpenMaps={jest.fn()} />);
    await fireEvent(screen.getByRole('button', { name: 'Otwórz w Mapach Google, Wat Pho' }), 'pressIn');
    expect(mockPressIn).toHaveBeenLastCalledWith(tokens.motion.press.ai);
  });
});
