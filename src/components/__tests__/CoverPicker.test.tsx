import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { CoverPicker } from '@/components/CoverPicker';
import i18n from '@/i18n';
import { COVER_PRESET_IDS, DEFAULT_COVER } from '@/schemas';
import { darkTheme, lightTheme } from '@/theme/theme';
import { components, focusRing, iconography, layout, radii, semantic, tokens, typography } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const { coverPicker, destinationHeader } = components;
const flat = (element: ReturnType<typeof screen.getByRole>) => StyleSheet.flatten(element.props.style);

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
const launch = jest.mocked(launchImageLibraryAsync);

// Records the scale each pressIn asks the shared press hook for (ui-polish-motion A4).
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

// Jest turns every image into the number 1, so each file is stood in by a distinct object.
jest.mock('../../../assets/covers/auckland.jpg', () => ({ uri: 'bundled/auckland.jpg' }));
jest.mock('../../../assets/covers/auckland_thumb.jpg', () => ({ uri: 'bundled/auckland_thumb.jpg' }));
jest.mock('../../../assets/covers/bali.jpg', () => ({ uri: 'bundled/bali.jpg' }));
jest.mock('../../../assets/covers/bali_thumb.jpg', () => ({ uri: 'bundled/bali_thumb.jpg' }));
jest.mock('../../../assets/covers/beijing.jpg', () => ({ uri: 'bundled/beijing.jpg' }));
jest.mock('../../../assets/covers/beijing_thumb.jpg', () => ({ uri: 'bundled/beijing_thumb.jpg' }));
jest.mock('../../../assets/covers/jakarta.jpg', () => ({ uri: 'bundled/jakarta.jpg' }));
jest.mock('../../../assets/covers/jakarta_thumb.jpg', () => ({ uri: 'bundled/jakarta_thumb.jpg' }));
jest.mock('../../../assets/covers/majorka.jpg', () => ({ uri: 'bundled/majorka.jpg' }));
jest.mock('../../../assets/covers/majorka_thumb.jpg', () => ({ uri: 'bundled/majorka_thumb.jpg' }));

const UUID = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';
const URLS = { url: 'https://x.supabase.co/full?token=a', thumbnailUrl: 'https://x.supabase.co/thumb?token=a' };
const PL_NAMES = ['Góry', 'Plaża', 'Świątynia', 'Wulkany', 'Miasto nocą'];
const hidden = { includeHiddenElements: true };

const picked = (uri: string) => ({ canceled: false as const, assets: [{ uri, width: 1600, height: 900 }] });
const tiles = () => screen.getAllByRole('radio');
const scrollTo = () => jest.mocked(ScrollView.prototype.scrollTo);
// A tile's position in the row, as the native layout would report it. Layout x is relative to the parent, so it is
// reported by the tile's outer wrapper (the row's direct child), not by the radio inside it (ui-polish-motion A4).
const wrapperOf = (tile: ReturnType<typeof screen.getByRole>) => {
  let node = tile.parent;
  while (node && typeof node.type !== 'string') node = node.parent;
  return node!;
};
const layOut = (tile: ReturnType<typeof screen.getByRole>, x: number) =>
  fireEvent(wrapperOf(tile), 'layout', { nativeEvent: { layout: { x, y: 0, width: 112, height: 63 } } });

beforeEach(async () => {
  launch.mockReset();
  scrollTo().mockClear();
  mockPressIn.mockClear();
  await i18n.changeLanguage('pl');
});

describe('CoverPicker (trip-covers P1)', () => {
  it('is a required field: the label is not marked optional', async () => {
    await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
    expect(screen.getByText('Zdjęcie okładki')).toBeTruthy();
    expect(screen.queryByText(/opcjonalnie/)).toBeNull();
  });

  it('is a radio group with one tile per preset, in order, then a gallery button', async () => {
    await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
    // Like the other radio groups: not itself an accessibility element, so it is found by its label.
    const group = screen.getByLabelText('Zdjęcie okładki');
    expect(group.props.accessibilityRole).toBe('radiogroup');
    expect(within(group).getAllByRole('radio').map((tile) => tile.props.accessibilityLabel)).toEqual(PL_NAMES);
    expect(COVER_PRESET_IDS).toHaveLength(PL_NAMES.length);
    expect(within(group).getByRole('button', { name: 'Z galerii' })).toBeTruthy();
  });

  it('marks the selected preset as checked, and only that one', async () => {
    await render(<CoverPicker value="preset:bali" onChange={() => {}} />);
    expect(screen.getByRole('radio', { name: 'Plaża', checked: true })).toBeTruthy();
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1);
    expect(screen.getByRole('radio', { name: 'Góry', checked: false })).toBeTruthy();
  });

  it('marks the selection with a check badge too, not by the border colour alone', async () => {
    await render(<CoverPicker value="preset:bali" onChange={() => {}} />);
    const selected = screen.getByRole('radio', { name: 'Plaża' });
    expect(within(selected).getByTestId('cover-tile-check', hidden)).toBeTruthy();
    expect(selected).toHaveStyle({ outlineColor: lightTheme.primary, outlineWidth: focusRing.width, outlineOffset: focusRing.offset });
    expect(within(selected).getByTestId('cover-tile-check', hidden).props.stroke).toBe(lightTheme.onPrimary);
    const other = screen.getByRole('radio', { name: 'Góry' });
    expect(within(other).queryByTestId('cover-tile-check', hidden)).toBeNull();
    expect(flat(other).outlineWidth).toBeUndefined();
    expect(screen.getAllByTestId('cover-tile-check', hidden)).toHaveLength(1);
  });

  it('gives the tiles the cover tile size from the theme, square, and a touch target of at least 48dp', async () => {
    await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
    expect(coverPicker.tileWidth).toBe(112);
    for (const tile of [...tiles(), screen.getByRole('button', { name: 'Z galerii' })]) {
      expect(tile).toHaveStyle({ width: coverPicker.tileWidth });
      expect(flat(tile).aspectRatio).toBe(1);
      expect(coverPicker.tileWidth).toBeGreaterThanOrEqual(layout.touchTarget);
    }
  });

  it('shows a large preview of the selected cover and a thumbnail on every tile', async () => {
    await render(<CoverPicker value="preset:bali" onChange={() => {}} />);
    expect(screen.getByTestId('cover-preview', hidden).props.source).toEqual([{ uri: 'bundled/bali.jpg' }]);
    expect(screen.getByTestId('cover-preview', hidden)).toHaveStyle({ aspectRatio: destinationHeader.aspectRatio });
    const tile = screen.getByRole('radio', { name: 'Świątynia' });
    expect(within(tile).getByTestId('cover-tile-image', hidden).props.source).toEqual([{ uri: 'bundled/beijing_thumb.jpg' }]);
  });

  it('tells the parent which preset was tapped', async () => {
    const onChange = jest.fn();
    await render(<CoverPicker value={DEFAULT_COVER} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Wulkany' }));
    expect(onChange).toHaveBeenCalledWith('preset:jakarta');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('opens the gallery for images, cropped to 16:9, and hands over the picked photo', async () => {
    launch.mockResolvedValue(picked('file:///cache/cover.jpg'));
    const onChange = jest.fn();
    await render(<CoverPicker value={DEFAULT_COVER} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Z galerii' }));
    expect(launch).toHaveBeenCalledWith(
      expect.objectContaining({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 9], quality: 0.8 }),
    );
    expect(onChange).toHaveBeenCalledWith('file:///cache/cover.jpg');
  });

  it('puts the picked photo first and selected', async () => {
    const { rerender } = await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
    expect(tiles()).toHaveLength(5);
    await rerender(<CoverPicker value="file:///cache/cover.jpg" onChange={() => {}} />);
    expect(tiles()).toHaveLength(6);
    expect(tiles()[0]).toHaveProp('accessibilityLabel', 'Twoje zdjęcie');
    expect(tiles()[0]).toBeChecked();
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1);
    expect(within(tiles()[0]).getByTestId('cover-tile-image', hidden).props.source).toEqual([{ uri: 'file:///cache/cover.jpg' }]);
    expect(screen.getByTestId('cover-preview', hidden).props.source).toEqual([{ uri: 'file:///cache/cover.jpg' }]);
  });

  it('keeps the picked photo as a tile when a preset is chosen after it', async () => {
    launch.mockResolvedValue(picked('file:///cache/cover.jpg'));
    function Harness() {
      const [value, setValue] = useState<string>(DEFAULT_COVER);
      return <CoverPicker value={value} onChange={setValue} />;
    }
    await render(<Harness />);
    await fireEvent.press(screen.getByRole('button', { name: 'Z galerii' }));
    expect(await screen.findByRole('radio', { name: 'Twoje zdjęcie', checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Plaża' }));
    expect(screen.getByRole('radio', { name: 'Plaża', checked: true })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Twoje zdjęcie', checked: false })).toBeTruthy();
    expect(tiles()[0]).toHaveProp('accessibilityLabel', 'Twoje zdjęcie');
    await fireEvent.press(screen.getByRole('radio', { name: 'Twoje zdjęcie' }));
    expect(screen.getByRole('radio', { name: 'Twoje zdjęcie', checked: true })).toBeTruthy();
  });

  it("shows a trip's gallery cover as the first tile, selected, from its URLs", async () => {
    await render(<CoverPicker value={`photo:${UUID}`} urls={URLS} onChange={() => {}} />);
    expect(tiles()).toHaveLength(6);
    expect(tiles()[0]).toHaveProp('accessibilityLabel', 'Twoje zdjęcie');
    expect(tiles()[0]).toBeChecked();
    expect(within(tiles()[0]).getByTestId('cover-tile-image', hidden).props.source).toEqual([
      { uri: URLS.thumbnailUrl, cacheKey: `cover:${UUID}:thumbnail` },
    ]);
    expect(screen.getByTestId('cover-preview', hidden).props.source).toEqual([{ uri: URLS.url, cacheKey: `cover:${UUID}:full` }]);
  });

  it('changes nothing when the gallery is closed without a photo', async () => {
    launch.mockResolvedValue({ canceled: true, assets: null });
    const onChange = jest.fn();
    await render(<CoverPicker value="preset:bali" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Z galerii' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(tiles()).toHaveLength(5);
    expect(screen.queryByText('Nie udało się otworzyć galerii. Spróbuj ponownie.')).toBeNull();
  });

  it('explains when the gallery cannot be opened and keeps the cover', async () => {
    launch.mockRejectedValue(new Error('no access'));
    const onChange = jest.fn();
    await render(<CoverPicker value="preset:bali" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Z galerii' }));
    expect(await screen.findByText('Nie udało się otworzyć galerii. Spróbuj ponownie.')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Plaża', checked: true })).toBeTruthy();
  });

  it('treats a photo that is not a file on the phone as a gallery error', async () => {
    launch.mockResolvedValue(picked('blob:http://localhost/1'));
    const onChange = jest.fn();
    await render(<CoverPicker value="preset:bali" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Z galerii' }));
    expect(await screen.findByText('Nie udało się otworzyć galerii. Spróbuj ponownie.')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('cannot remove the cover', async () => {
    await render(<CoverPicker value="file:///cache/cover.jpg" onChange={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Usuń zdjęcie' })).toBeNull();
    expect(screen.queryByText('Usuń zdjęcie')).toBeNull();
  });

  it('rounds the preview with radii.md and the tiles with radii.sm', async () => {
    await render(<CoverPicker value="preset:bali" onChange={() => {}} />);
    expect(screen.getByTestId('cover-preview', hidden)).toHaveStyle({ borderRadius: radii.md });
    for (const tile of [...tiles(), screen.getByRole('button', { name: 'Z galerii' })]) {
      expect(tile).toHaveStyle({ borderRadius: radii.sm });
    }
  });

  describe('Alpine look (DESIGN §8.0, mockup NewTrip3)', () => {
    it('shows the gallery tile on the surface with a border and a 20dp icon, label in caption', async () => {
      await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
      const gallery = screen.getByRole('button', { name: 'Z galerii' });
      expect(gallery).toHaveStyle({ borderColor: lightTheme.border, backgroundColor: lightTheme.surface, borderWidth: components.input.borderWidth });
      expect(screen.getByText('Z galerii')).toHaveStyle({ ...typography.scale.caption, color: lightTheme.textPrimary });
      const icon = within(gallery).getByTestId('cover-gallery-icon', hidden);
      expect(icon.props.width).toBe(iconography.size.sm);
      expect(icon.props.strokeWidth).toBe(iconography.strokeWidth);
      expect(icon.props.stroke).toBe(lightTheme.icon);
    });

    it('presses the gallery tile to surfaceTertiary, and a selected tile to the pressed primary outline', async () => {
      await render(<CoverPicker value="preset:bali" onChange={() => {}} />);
      const gallery = screen.getByRole('button', { name: 'Z galerii' });
      await fireEvent(gallery, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
      expect(flat(gallery).backgroundColor).toBe(lightTheme.surfaceTertiary);
      const selected = screen.getByRole('radio', { name: 'Plaża' });
      await fireEvent(selected, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
      expect(flat(selected).outlineColor).toBe(lightTheme.primaryPressed);
      const other = screen.getByRole('radio', { name: 'Góry' });
      await fireEvent(other, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
      expect(flat(other).outlineColor).toBe(lightTheme.border);
    });

    it('shows the 2dp info focus ring with a 2dp gap on a focused tile', async () => {
      await render(<CoverPicker value="preset:bali" onChange={() => {}} />);
      const tile = screen.getByRole('radio', { name: 'Góry' });
      await fireEvent(tile, 'focus');
      expect(tile).toHaveStyle({ outlineWidth: focusRing.width, outlineColor: semantic.info.light, outlineOffset: focusRing.offset });
      const gallery = screen.getByRole('button', { name: 'Z galerii' });
      await fireEvent(gallery, 'focus');
      expect(gallery).toHaveStyle({ outlineWidth: focusRing.width, outlineColor: semantic.info.light, outlineOffset: focusRing.offset });
      await fireEvent(gallery, 'blur');
      expect(gallery).not.toHaveStyle({ outlineWidth: focusRing.width });
    });

    it('uses the dark colors in dark mode', async () => {
      await render(<CoverPicker value="preset:bali" onChange={() => {}} />, { wrapper: DarkThemeScope });
      expect(screen.getByRole('radio', { name: 'Plaża' })).toHaveStyle({ outlineColor: darkTheme.primary });
      expect(screen.getByRole('button', { name: 'Z galerii' })).toHaveStyle({
        borderColor: darkTheme.border,
        backgroundColor: darkTheme.surface,
      });
    });
  });

  describe('row position', () => {
    it('opens scrolled to the selected tile, without animation, when it would be off screen', async () => {
      await render(<CoverPicker value="preset:majorka" onChange={() => {}} />);
      expect(scrollTo()).not.toHaveBeenCalled(); // nothing is laid out yet
      await layOut(screen.getByRole('radio', { name: 'Miasto nocą' }), 480);
      expect(scrollTo()).toHaveBeenCalledTimes(1);
      expect(scrollTo()).toHaveBeenLastCalledWith({ x: 476, animated: false }); // 480 minus the 4 dp selection ring
    });

    it('opens at the start when the first tile is selected', async () => {
      await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
      await layOut(screen.getByRole('radio', { name: 'Góry' }), 0);
      expect(scrollTo()).toHaveBeenLastCalledWith({ x: 0, animated: false });
    });

    it('opens at the start when the first tile sits at its real position, after the ring padding', async () => {
      await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
      await layOut(screen.getByRole('radio', { name: 'Góry' }), 4);
      expect(scrollTo()).toHaveBeenLastCalledWith({ x: 0, animated: false });
    });

    it('does not move the row again when another tile is tapped', async () => {
      function Harness() {
        const [value, setValue] = useState<string>('preset:majorka');
        return <CoverPicker value={value} onChange={setValue} />;
      }
      await render(<Harness />);
      await layOut(screen.getByRole('radio', { name: 'Miasto nocą' }), 480);
      await fireEvent.press(screen.getByRole('radio', { name: 'Plaża' }));
      await layOut(screen.getByRole('radio', { name: 'Plaża' }), 120);
      expect(scrollTo()).toHaveBeenCalledTimes(1);
    });

    it('goes back to the start when a photo is picked, because its tile is the first one', async () => {
      launch.mockResolvedValue(picked('file:///cache/cover.jpg'));
      await render(<CoverPicker value="preset:majorka" onChange={() => {}} />);
      await layOut(screen.getByRole('radio', { name: 'Miasto nocą' }), 480);
      scrollTo().mockClear();
      await fireEvent.press(screen.getByRole('button', { name: 'Z galerii' }));
      await screen.findByRole('button', { name: 'Z galerii' });
      expect(scrollTo()).toHaveBeenCalledTimes(1);
      expect(scrollTo()).toHaveBeenLastCalledWith({ x: 0, animated: false });
    });
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    await render(<CoverPicker value="file:///cache/cover.jpg" onChange={() => {}} />);
    expect(screen.getByText('Cover photo')).toBeTruthy();
    expect(screen.queryByText(/optional/)).toBeNull();
    expect(screen.getByLabelText('Cover photo').props.accessibilityRole).toBe('radiogroup');
    expect(tiles().map((tile) => tile.props.accessibilityLabel)).toEqual([
      'Your photo',
      'Mountains',
      'Beach',
      'Temple',
      'Volcanoes',
      'City at night',
    ]);
    expect(screen.getByRole('button', { name: 'From gallery' })).toBeTruthy();
  });
});

describe('CoverPicker press feedback (ui-polish-motion A4)', () => {
  it('scales a preset tile on press with the card press token', async () => {
    await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
    fireEvent(tiles()[1], 'pressIn');
    expect(mockPressIn).toHaveBeenCalledWith(tokens.motion.press.card);
  });

  it('scales the gallery tile on press with the card press token', async () => {
    await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
    fireEvent(screen.getByRole('button', { name: 'Z galerii' }), 'pressIn');
    expect(mockPressIn).toHaveBeenCalledWith(tokens.motion.press.card);
  });

  it("reports the selected tile's layout from the row's direct child, so its x is the position in the row", async () => {
    await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
    const selected = tiles().find((tile) => tile.props.accessibilityState?.checked)!;
    expect(wrapperOf(selected).props.onLayout).toEqual(expect.any(Function));
    expect(selected.props.onLayout).toBeUndefined();
  });

  it('keeps the selected tile a checked radio with its check badge', async () => {
    await render(<CoverPicker value={DEFAULT_COVER} onChange={() => {}} />);
    const selected = tiles().find((tile) => tile.props.accessibilityState?.checked);
    expect(selected).toBeTruthy();
    expect(within(selected!).getByTestId('cover-tile-check', hidden)).toBeTruthy();
  });
});
