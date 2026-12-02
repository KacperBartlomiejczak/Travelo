import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useTripPhotos } from '@/hooks/useTripPhotos';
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
});
