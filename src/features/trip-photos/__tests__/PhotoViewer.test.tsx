import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useTripPhotos, useDeleteTripPhoto } from '@/hooks/useTripPhotos';
import i18n from '@/i18n';
import { darkTheme } from '@/theme/theme';
import { neutral, semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

import { PhotoViewer } from '../PhotoViewer';

jest.mock('@/hooks/useTripPhotos', () => ({ useTripPhotos: jest.fn(), useDeleteTripPhoto: jest.fn() }));
jest.mock('@/providers/BudgetSync', () => ({ useIsOffline: () => false }));

beforeAll(() => i18n.changeLanguage('pl'));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const query = (state: object) => jest.mocked(useTripPhotos).mockReturnValue({ data: undefined, isPending: false, refetch: jest.fn(), ...state } as never);

function show() {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DarkThemeScope>
        <PhotoViewer tripId="t1" isOwner onClose={jest.fn()} />
      </DarkThemeScope>
    </SafeAreaProvider>,
  );
}

// Alpine look of the viewer (alpine-redesign 23c): the dark scope's background, white spinner, Alpine error text.
describe('PhotoViewer look', () => {
  it('loads on the Alpine dark background with a white spinner', async () => {
    query({ isPending: true });
    await show();
    expect(screen.getByTestId('photo-viewer')).toHaveStyle({ flex: 1, backgroundColor: darkTheme.background });
    expect((screen.getByTestId('photo-viewer-loading').children[0] as { props: { color?: string } }).props.color).toBe(neutral[0]);
  });

  it('shows a failed read in Alpine body text with the dark error colour', async () => {
    query({});
    await show();
    const message = screen.getByText('Nie udało się wczytać zdjęć.');
    expect(message).toHaveStyle({ ...tokens.typography.scale.body, color: darkTheme.textPrimary });
    const icon = message.parent?.children[0] as { props: object };
    expect(icon.props).toMatchObject({ width: tokens.iconography.size.lg, stroke: semantic.error.dark });
  });

  it('keeps DeletePhotoSheet mounted during close so BottomSheet exit animation can run', async () => {
    jest.mocked(useDeleteTripPhoto).mockReturnValue({ isPending: false, isError: false, mutateAsync: jest.fn(), reset: jest.fn() } as never);
    query({
      data: [
        {
          id: 'p1',
          tripId: 't1',
          takenAt: '2026-11-03T10:00',
          createdAt: '2026-10-15T12:00:00.000Z',
          url: 'https://photos.invalid/p1.jpg',
          thumbnailUrl: 'https://photos.invalid/p1-thumb.jpg',
        },
      ],
    });
    await show();
    expect(screen.queryByTestId('bottom-sheet')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Usuń zdjęcie' }));
    expect(screen.getByTestId('bottom-sheet')).toBeTruthy();
    const pending: (((finished?: boolean) => void) | undefined)[] = [];
    const timingSpy = jest.spyOn(Reanimated, 'withTiming').mockImplementation((toValue, _config, done) => {
      pending.push(done);
      return toValue;
    });
    await fireEvent.press(within(screen.getByTestId('bottom-sheet')).getByRole('button', { name: 'Anuluj' }));
    expect(screen.getByTestId('bottom-sheet')).toBeTruthy();
    await act(async () => pending.at(-1)?.(true));
    expect(screen.queryByTestId('bottom-sheet')).toBeNull();
    timingSpy.mockRestore();
  });
});
