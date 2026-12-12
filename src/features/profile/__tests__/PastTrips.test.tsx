import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import type { TripListItem } from '@/schemas';

import { darkTheme, lightTheme } from '@/theme/theme';
import { imageScrims, neutral, radii, scrimInk, tokens, tokens as alpineTokens } from '@/theme/tokens';

import { PastTrips } from '../PastTrips';

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

const trip = (id: string, name: string, destination: string, travellerCount?: number): TripListItem => ({
  id,
  name,
  coverImageUri: 'preset:bali',
  destination,
  flights: [],
  startDate: '2025-06-01',
  endDate: '2025-06-08',
  ...(travellerCount === undefined ? {} : { travellerCount }),
});

const TRIPS = [trip('11111111-1111-4111-8111-111111111111', 'Summer', 'FCO', 3), trip('22222222-2222-4222-8222-222222222222', 'Lisbon', 'LIS', 1)];

beforeEach(async () => {
  mockScheme = 'light';
  await i18n.changeLanguage('pl');
});

describe('PastTrips (profile-upgrade step 3)', () => {
  it('shows the header and one card per trip in the given order', async () => {
    await render(<PastTrips trips={TRIPS} state="ready" onOpen={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Minione podróże' })).toBeTruthy();
    const cards = screen.getAllByTestId(/^past-trip-card-/);
    expect(cards.map((c) => c.props.testID)).toEqual([`past-trip-card-${TRIPS[0]!.id}`, `past-trip-card-${TRIPS[1]!.id}`]);
  });

  it('draws name, the destination city in a pill, and sizes from tokens', async () => {
    await render(<PastTrips trips={[TRIPS[0]!]} state="ready" onOpen={jest.fn()} />);
    expect(screen.getByText('Summer')).toHaveStyle({ color: neutral[0], fontSize: tokens.typography.scale.h4.fontSize });
    expect(screen.getByText('Summer').props.numberOfLines).toBe(2);
    expect(screen.getByText('Rome')).toBeTruthy();
    expect(screen.getByTestId('past-trip-pill')).toHaveStyle({ borderRadius: radii.pill, backgroundColor: scrimInk });
    const card = screen.getByTestId(`past-trip-card-${TRIPS[0]!.id}`);
    const { pastTripCard } = alpineTokens.components;
    expect(card).toHaveStyle({ width: pastTripCard.width, minHeight: pastTripCard.height, borderRadius: pastTripCard.radius });
  });

  it('uses the city of the destination airport, and the IATA code when unknown', async () => {
    await render(<PastTrips trips={[trip('33333333-3333-4333-8333-333333333333', 'A', 'WAW'), trip('44444444-4444-4444-8444-444444444444', 'B', 'ZZZ')]} state="ready" onOpen={jest.fn()} />);
    expect(screen.getByText('Warsaw')).toBeTruthy();
    expect(screen.getByText('ZZZ')).toBeTruthy();
  });

  it.each([
    [2, 'pl', '1 znajomy'],
    [3, 'pl', '2 znajomych'],
    [6, 'pl', '5 znajomych'],
    [2, 'en', '1 friend'],
    [3, 'en', '2 friends'],
  ])('shows travellerCount %i as friends in %s', async (count, lang, text) => {
    await i18n.changeLanguage(lang);
    await render(<PastTrips trips={[trip('11111111-1111-4111-8111-111111111111', 'Summer', 'FCO', count)]} state="ready" onOpen={jest.fn()} />);
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('says solo for a single traveller, and shows no friends line without travellerCount', async () => {
    await render(
      <PastTrips
        trips={[trip('11111111-1111-4111-8111-111111111111', 'Solo', 'FCO', 1), trip('22222222-2222-4222-8222-222222222222', 'Old', 'FCO')]}
        state="ready"
        onOpen={jest.fn()}
      />,
    );
    expect(screen.getAllByText('Podróż solo')).toHaveLength(1);
    expect(screen.queryByText(/znajom/)).toBeNull();
    expect(screen.getByLabelText('Old, Rome')).toBeTruthy();
  });

  it('puts friends and meta on one caption line under the title, 4dp apart (P3-a)', async () => {
    await render(<PastTrips trips={[TRIPS[0]!]} state="ready" onOpen={jest.fn()} />);
    const title = screen.getByText('Summer');
    expect(title.parent).toHaveStyle({ gap: tokens.spacing[1] });
    expect(title.parent?.children).toHaveLength(2);
    const friends = screen.getByText('2 znajomych');
    const line = friends.parent;
    expect(line).toHaveStyle({ flexDirection: 'row' });
    expect(line).toContainElement(screen.getByText(/^cze 2025 · /));
    expect(friends).toHaveStyle({ color: neutral[0], fontSize: tokens.typography.scale.caption.fontSize });
  });

  it('draws the Alpine hero scrim over the cover', async () => {
    await render(<PastTrips trips={[TRIPS[0]!]} state="ready" onOpen={jest.fn()} />);
    const scrim = screen.getByTestId('past-trip-scrim', { includeHiddenElements: true });
    expect(scrim.props.colors).toHaveLength(imageScrims.hero.colors.length);
    expect(scrim.props.locations).toEqual(imageScrims.hero.locations);
  });

  it('keeps the pill in the layout flow, so a long title cannot sit under it', async () => {
    await render(<PastTrips trips={[TRIPS[0]!]} state="ready" onOpen={jest.fn()} />);
    const pill = screen.getByTestId('past-trip-pill');
    expect(pill).not.toHaveStyle({ position: 'absolute' });
    expect(screen.getByTestId('past-trip-pill-row')).toHaveStyle({ alignItems: 'flex-end' });
    expect(screen.getByTestId('past-trip-pill-row')).toContainElement(pill);
  });

  it('writes the pill city in white on the scrim-ink pill (Alpine has no glass outline)', async () => {
    await render(<PastTrips trips={[TRIPS[0]!]} state="ready" onOpen={jest.fn()} />);
    expect(screen.getByText('Rome')).toHaveStyle({ color: neutral[0], fontSize: tokens.typography.scale.caption.fontSize });
  });

  it('is one button with label and hint, and opens the trip on press', async () => {
    const onOpen = jest.fn();
    await render(<PastTrips trips={[TRIPS[0]!]} state="ready" onOpen={onOpen} />);
    const button = screen.getByRole('button', { name: 'Summer, Rome, 2 znajomych' });
    expect(button.props.accessibilityHint).toBe('Otwiera podróż');
    await fireEvent.press(button);
    expect(onOpen).toHaveBeenCalledWith(TRIPS[0]!.id);
  });

  it.each([
    ['en', 'Jun 2025 · 8 days'],
    ['pl', 'cze 2025 · 8 dni'],
  ])('shows the start month and the number of days in %s (5A)', async (lang, text) => {
    await i18n.changeLanguage(lang);
    await render(<PastTrips trips={[TRIPS[0]!]} state="ready" onOpen={jest.fn()} />);
    expect(screen.getByText(text)).toHaveStyle({ color: neutral[0], fontSize: tokens.typography.scale.caption.fontSize });
  });

  it('lays the cards out in a horizontal scroll', async () => {
    await render(<PastTrips trips={TRIPS} state="ready" onOpen={jest.fn()} />);
    expect(screen.getByTestId('past-trips-scroll').props.horizontal).toBe(true);
  });

  it('has a "See all" button that calls onSeeAll (D34)', async () => {
    const onSeeAll = jest.fn();
    await render(<PastTrips trips={TRIPS} state="ready" onOpen={jest.fn()} onSeeAll={onSeeAll} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Zobacz wszystkie' }));
    expect(onSeeAll).toHaveBeenCalled();
  });

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('uses the Alpine h4 header in textPrimary, %s', async (scheme, theme) => {
    mockScheme = scheme;
    await render(<PastTrips trips={TRIPS} state="ready" onOpen={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Minione podróże' })).toHaveStyle({
      color: theme.textPrimary,
      fontSize: tokens.typography.scale.h4.fontSize,
    });
  });

  it('shows the header and two skeletons as one busy element while loading', async () => {
    await render(<PastTrips trips={[]} state="loading" onOpen={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Minione podróże' })).toBeTruthy();
    const busy = screen.getByLabelText('Wczytywanie minionych podróży');
    expect(busy.props.accessibilityState).toMatchObject({ busy: true });
    expect(screen.getAllByTestId('past-trip-skeleton')).toHaveLength(2);
  });

  it('shows the empty text with the header', async () => {
    await render(<PastTrips trips={[]} state="ready" onOpen={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Minione podróże' })).toBeTruthy();
    expect(screen.getByText('Tu pojawią się Twoje zakończone podróże.')).toBeTruthy();
  });

  it('shows the error text paired with a CircleAlert icon and no retry button', async () => {
    await render(<PastTrips trips={[]} state="error" onOpen={jest.fn()} />);
    expect(screen.getByText('Nie udało się wczytać podróży.')).toBeTruthy();
    expect(screen.getByTestId('past-trips-error-icon', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
