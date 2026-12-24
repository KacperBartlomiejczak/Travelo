import { Stack } from 'expo-router';
import React from 'react';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { QueryClient } from '@tanstack/react-query';
import { Linking, processColor, StyleSheet } from 'react-native';

import { PlacesError } from '@/data/places';
import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import type { RecommendPlacesRequest, RecommendPlacesResponse } from '@/schemas';
import { setAppProfileRepository, repositoryWithProfile, withMyProfile } from '@/test/fake-profile-repository';
import { mockKeyboard } from '@/test/keyboard';
import { setNetwork } from '@/test/mock-network';
import { aiGradients, brand, tokens } from '@/theme/tokens';

import { DiscoverScreen } from '../DiscoverScreen';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 47, left: 0, right: 0, bottom: 34 }),
}));

jest.mock('@/data/app-places', () => ({ fetchAppPlaceRecommendations: jest.fn() }));

type Fetcher = (request: RecommendPlacesRequest) => Promise<RecommendPlacesResponse>;

const place = (over: Partial<RecommendPlacesResponse['places'][number]> = {}) => ({
  placeId: 'p1',
  name: 'Muzeum Narodowe',
  typeLabel: 'Muzeum',
  address: 'al. 3 Maja 1, Kraków',
  types: ['museum'],
  location: { latitude: 50.06, longitude: 19.92 },
  googleMapsUri: 'https://maps.google.com/?cid=1',
  reason: 'Pasuje do Twojej miłości do muzeów.',
  photos: [],
  ...over,
});
const answer = (places = [place()], remainingToday = 4): RecommendPlacesResponse => ({ places, remainingToday });

function Layout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}

async function open(fetcher: Fetcher, destination?: string) {
  setAppProfileRepository(await repositoryWithProfile());
  const Screen = () => <DiscoverScreen fetcher={fetcher} destination={destination} />;
  await renderRouter({ _layout: Layout, discover: Screen }, { initialUrl: '/discover' });
  await waitFor(() => expect(screen.queryByTestId('discover-loading')).toBeNull());
}

const searchButton = () => screen.getByRole('button', { name: 'Szukaj miejsc' });
async function pickCity() {
  await fireEvent.changeText(screen.getByLabelText('Miasto'), 'Krak');
  await fireEvent.press(screen.getByRole('button', { name: /Kraków · KRK/ }));
}

beforeEach(async () => {
  await i18n.changeLanguage('pl');
  jest.spyOn(Linking, 'openURL').mockResolvedValue();
});

describe('DiscoverScreen', () => {
  it('omits its own header when embedded inside the Plan tab, keeping the hint and form', async () => {
    setAppProfileRepository(await repositoryWithProfile());
    await renderRouter(
      { _layout: Layout, discover: () => <DiscoverScreen embedded fetcher={jest.fn()} /> },
      { initialUrl: '/discover' },
    );
    await waitFor(() => expect(screen.queryByTestId('discover-loading')).toBeNull());
    expect(screen.queryByRole('header')).toBeNull();
    expect(screen.getByLabelText('Miasto')).toBeTruthy();
  });

  it('shows the form without interest chips and no results', async () => {
    await open(jest.fn());
    expect(screen.queryByText('Zainteresowania')).toBeNull();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryByText('Dane: Google')).toBeNull();
  });

  it('disables search and fetches nothing until a city is picked', async () => {
    const fetcher = jest.fn();
    await open(fetcher);
    expect(searchButton()).toBeDisabled();
    expect(fetcher).not.toHaveBeenCalled();
    await pickCity();
    await waitFor(() => expect(searchButton()).toBeEnabled());
  });

  it('disables search and shows the loading block while the profile loads', async () => {
    setAppProfileRepository(withMyProfile(await repositoryWithProfile(), () => new Promise(() => {})));
    const fetcher = jest.fn();
    await renderRouter({ _layout: Layout, discover: () => <DiscoverScreen fetcher={fetcher} /> }, { initialUrl: '/discover' });
    await pickCity();
    expect(screen.getByTestId('discover-loading')).toBeTruthy();
    expect(screen.getAllByTestId('place-card-skeleton')).toHaveLength(2);
    expect(searchButton()).toBeDisabled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('disables search and says so when the profile fails to load', async () => {
    setAppProfileRepository(withMyProfile(await repositoryWithProfile(), () => Promise.reject(new Error('boom'))));
    const fetcher = jest.fn();
    await renderRouter({ _layout: Layout, discover: () => <DiscoverScreen fetcher={fetcher} /> }, { initialUrl: '/discover' });
    await waitFor(() => expect(screen.getByText('Nie udało się wczytać Twoich zainteresowań.')).toBeTruthy());
    await pickCity();
    expect(searchButton()).toBeDisabled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('calls the fetcher with the city, its coordinates, the interests and the locale', async () => {
    const fetcher = jest.fn<ReturnType<Fetcher>, Parameters<Fetcher>>(() => Promise.resolve(answer()));
    await open(fetcher);
    await pickCity();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    expect(fetcher).toHaveBeenCalledWith({ city: 'Kraków', latitude: 50.0777, longitude: 19.7848, interests: ['museums'], locale: 'pl' });
  });

  it('sends the Indonesian locale when the app is in Indonesian', async () => {
    const fetcher = jest.fn<ReturnType<Fetcher>, Parameters<Fetcher>>(() => Promise.resolve(answer()));
    await open(fetcher);
    await pickCity();
    await act(async () => void (await i18n.changeLanguage('id')));
    await fireEvent.press(screen.getByRole('button', { name: i18n.t('discover.search') }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    expect(fetcher).toHaveBeenCalledWith(expect.objectContaining({ locale: 'id' }));
  });

  it('shows a loading state while searching and keeps the AI button gradient', async () => {
    await open(() => new Promise(() => {}));
    await pickCity();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByTestId('discover-loading')).toBeTruthy());
    expect(screen.getAllByTestId('place-card-skeleton')).toHaveLength(2);
    expect(screen.getByLabelText('Szukamy miejsc')).toBeTruthy();
    expect(screen.getByTestId('ai-button-gradient')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Myślę…' })).toBeBusy();
  });

  it('uses the AI button for Find places and centers remaining searches with a 14 px Info icon and tabular-nums', async () => {
    await open(() => Promise.resolve(answer()));
    await pickCity();
    const gradient = screen.getByTestId('ai-button-gradient');
    expect(gradient.props.locations).toEqual(aiGradients.button.locations);
    expect(gradient.props.colors).toEqual(aiGradients.button.colors.map(processColor));
    expect(StyleSheet.flatten(screen.getByTestId('ai-button-core').props.style).backgroundColor).toBe(brand.evergreen);

    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Zostało dziś wyszukiwań: 4')).toBeTruthy());
    const remainingRow = StyleSheet.flatten(screen.getByTestId('discover-remaining').props.style);
    expect(remainingRow).toMatchObject({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' });
    expect(screen.getByTestId('discover-remaining-icon', { includeHiddenElements: true }).props.width).toBe(tokens.iconography.size.xxs);
    expect(StyleSheet.flatten(screen.getByText('Zostało dziś wyszukiwań: 4').props.style).fontVariant).toEqual(['tabular-nums']);
  });

  it('lists the places with address, reason, attribution and remaining searches, and opens Google Maps', async () => {
    await open(() => Promise.resolve(answer()));
    await pickCity();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Muzeum Narodowe')).toBeTruthy());
    expect(screen.getByText('al. 3 Maja 1, Kraków')).toBeTruthy();
    expect(screen.getByText('Pasuje do Twojej miłości do muzeów.')).toBeTruthy();
    expect(screen.getByText('Dane: Google')).toBeTruthy();
    expect(screen.getByText('Zostało dziś wyszukiwań: 4')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: /Otwórz w Mapach Google/ }));
    expect(Linking.openURL).toHaveBeenCalledWith('https://maps.google.com/?cid=1');
  });

  it('marks every place as an AI suggestion and labels the card with its position', async () => {
    await open(() => Promise.resolve(answer([place(), place({ placeId: 'p2', name: 'Wawel' })])));
    await pickCity();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Wawel')).toBeTruthy());
    expect(screen.getAllByText('Propozycja AI')).toHaveLength(2);
    expect(screen.getByLabelText('Propozycja AI 1 z 2: Muzeum Narodowe')).toBeTruthy();
    expect(screen.getByLabelText('Propozycja AI 2 z 2: Wawel')).toBeTruthy();
  });

  it('hides the reason when there is none', async () => {
    await open(() => Promise.resolve(answer([place({ reason: null })])));
    await pickCity();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Muzeum Narodowe')).toBeTruthy());
    expect(screen.queryByText(/Pasuje/)).toBeNull();
    expect(screen.queryByText(/null/)).toBeNull();
  });

  it('shows an empty state when nothing was found', async () => {
    await open(() => Promise.resolve(answer([], 3)));
    await pickCity();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Nie znaleźliśmy miejsc w tym mieście. Spróbuj innego miasta.')).toBeTruthy());
  });

  it('shows an error with a retry that searches again', async () => {
    const fetcher = jest
      .fn<ReturnType<Fetcher>, Parameters<Fetcher>>()
      .mockRejectedValueOnce(new PlacesError('failed', 'x'))
      .mockResolvedValue(answer());
    await open(fetcher);
    await pickCity();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Nie udało się wczytać miejsc.')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    await waitFor(() => expect(screen.getByText('Muzeum Narodowe')).toBeTruthy());
  });

  it('shows the limit message without a retry', async () => {
    await open(() => Promise.reject(new PlacesError('limit_reached', 'x')));
    await pickCity();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText(/Wykorzystano dzisiejszy limit/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
  });

  it('treats unauthorized as the generic error', async () => {
    await open(() => Promise.reject(new PlacesError('unauthorized', 'x')));
    await pickCity();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Nie udało się wczytać miejsc.')).toBeTruthy());
  });

  it('is disabled offline, under the offline banner, and calls nothing', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    const fetcher = jest.fn();
    await open(fetcher);
    await pickCity();
    expect(screen.getByTestId('offline-banner')).toBeTruthy();
    expect(screen.getByText('Jesteś offline. Szukanie miejsc wymaga internetu.')).toBeTruthy();
    expect(searchButton()).toBeDisabled();
    await fireEvent.press(searchButton());
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('DiscoverScreen footer', () => {
  it('keeps the safe-area bottom padding when no bottomInset is given', async () => {
    await open(jest.fn());
    expect(StyleSheet.flatten(screen.getByTestId('discover-screen-footer').props.style).paddingBottom).toBe(34 + tokens.spacing[4]);
  });
});

describe('DiscoverScreen embedded search button (D24)', () => {
  afterEach(() => jest.restoreAllMocks());

  async function openEmbedded() {
    setAppProfileRepository(await repositoryWithProfile());
    await renderRouter({ _layout: Layout, discover: () => <DiscoverScreen embedded fetcher={jest.fn()} /> }, { initialUrl: '/discover' });
    await waitFor(() => expect(screen.queryByTestId('discover-loading')).toBeNull());
  }

  it('scrolls with the content under the city field, with no pinned footer', async () => {
    await openEmbedded();
    expect(within(screen.getByTestId('discover-screen-scroll')).getByRole('button', { name: 'Szukaj miejsc' })).toBeTruthy();
    expect(screen.queryByTestId('discover-screen-footer')).toBeNull();
  });

  it('keeps the content clear of the bottom inset, except while the keyboard is open', async () => {
    const { showKeyboard, hideKeyboard } = mockKeyboard();
    await openEmbedded();
    const padding = () => StyleSheet.flatten(screen.getByTestId('discover-screen-scroll').props.contentContainerStyle).paddingBottom;
    expect(padding()).toBe(34 + tokens.spacing[4]);
    await showKeyboard();
    expect(padding()).toBe(tokens.spacing[4]);
    await hideKeyboard();
    expect(padding()).toBe(34 + tokens.spacing[4]);
  });
});

describe('DiscoverScreen with a trip destination', () => {
  const lisbon = { city: 'Lisbon', latitude: 38.7813, longitude: -9.1359, interests: ['museums'], locale: 'pl' };
  const cityField = () => screen.getByLabelText('Miasto').props.value;
  it('prefills the destination city and does not search until the button is pressed', async () => {
    const fetcher = jest.fn<ReturnType<Fetcher>, Parameters<Fetcher>>(() => Promise.resolve(answer()));
    await open(fetcher, 'LIS');
    expect(cityField()).toBe('Lisbon · LIS');
    expect(fetcher).not.toHaveBeenCalled();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Muzeum Narodowe')).toBeTruthy());
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(lisbon);
  });

  it('does not call the fetcher again after a remount in the same session', async () => {
    const fetcher = jest.fn<ReturnType<Fetcher>, Parameters<Fetcher>>(() => Promise.resolve(answer()));
    setAppProfileRepository(await repositoryWithProfile());
    const client = new QueryClient();
    let setShow: (show: boolean) => void = () => {};
    const Screen = () => {
      const [show, set] = React.useState(true);
      React.useEffect(() => {
        setShow = set;
      }, [set]);
      return show ? <DiscoverScreen fetcher={fetcher} destination="LIS" /> : null;
    };
    const SharedLayout = () => (
      <AppProviders queryClient={client}>
        <Stack screenOptions={{ headerShown: false }} />
      </AppProviders>
    );
    await renderRouter({ _layout: SharedLayout, discover: Screen }, { initialUrl: '/discover' });
    await waitFor(() => expect(screen.queryByTestId('discover-loading')).toBeNull());
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Muzeum Narodowe')).toBeTruthy());
    await act(async () => setShow(false));
    await act(async () => setShow(true));
    await waitFor(() => expect(screen.getByText('Muzeum Narodowe')).toBeTruthy());
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not call the fetcher again after a failed search and a remount', async () => {
    const fetcher = jest.fn<ReturnType<Fetcher>, Parameters<Fetcher>>(() => Promise.reject(new PlacesError('failed', 'x')));
    setAppProfileRepository(await repositoryWithProfile());
    const client = new QueryClient();
    let setShow: (show: boolean) => void = () => {};
    const Screen = () => {
      const [show, set] = React.useState(true);
      React.useEffect(() => {
        setShow = set;
      }, [set]);
      return show ? <DiscoverScreen fetcher={fetcher} destination="LIS" /> : null;
    };
    const SharedLayout = () => (
      <AppProviders queryClient={client}>
        <Stack screenOptions={{ headerShown: false }} />
      </AppProviders>
    );
    await renderRouter({ _layout: SharedLayout, discover: Screen }, { initialUrl: '/discover' });
    await waitFor(() => expect(screen.queryByTestId('discover-loading')).toBeNull());
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Nie udało się wczytać miejsc.')).toBeTruthy());
    await act(async () => setShow(false));
    await act(async () => setShow(true));
    await waitFor(() => expect(searchButton()).toBeEnabled());
    expect(screen.queryByText('Nie udało się wczytać miejsc.')).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not search offline on open, nor when the connection returns', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    const fetcher = jest.fn<ReturnType<Fetcher>, Parameters<Fetcher>>(() => Promise.resolve(answer()));
    await open(fetcher, 'LIS');
    expect(fetcher).not.toHaveBeenCalled();
    await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
    await waitFor(() => expect(searchButton()).toBeEnabled());
    expect(cityField()).toBe('Lisbon · LIS');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('does not search for a manually picked city until the button is pressed', async () => {
    const fetcher = jest.fn<ReturnType<Fetcher>, Parameters<Fetcher>>(() => Promise.resolve(answer()));
    await open(fetcher, 'LIS');
    expect(fetcher).not.toHaveBeenCalled();
    await pickCity();
    expect(cityField()).toBe('Kraków · KRK');
    expect(fetcher).not.toHaveBeenCalled();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    expect(fetcher).toHaveBeenLastCalledWith(expect.objectContaining({ city: 'Kraków' }));
  });

  it('hides the previous city results when another city is picked, and shows the new ones after searching', async () => {
    const fetcher = jest
      .fn<ReturnType<Fetcher>, Parameters<Fetcher>>()
      .mockResolvedValueOnce(answer())
      .mockResolvedValue(answer([place({ placeId: 'p2', name: 'Wawel' })]));
    await open(fetcher, 'LIS');
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Muzeum Narodowe')).toBeTruthy());
    await pickCity();
    expect(screen.queryByText('Muzeum Narodowe')).toBeNull();
    expect(screen.queryByText('Dane: Google')).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Zostało dziś wyszukiwań: 4')).toBeTruthy();
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Wawel')).toBeTruthy());
    expect(screen.getByText('Dane: Google')).toBeTruthy();
  });

  it('hides the results while typing a new city', async () => {
    await open(() => Promise.resolve(answer()), 'LIS');
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Muzeum Narodowe')).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText('Miasto'), 'Kra');
    expect(screen.queryByText('Muzeum Narodowe')).toBeNull();
    expect(screen.queryByText('Dane: Google')).toBeNull();
  });

  it('hides the error block of the searched city when another city is picked', async () => {
    await open(() => Promise.reject(new PlacesError('failed', 'x')), 'LIS');
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Nie udało się wczytać miejsc.')).toBeTruthy());
    await pickCity();
    expect(screen.queryByText('Nie udało się wczytać miejsc.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
  });

  it('keeps the daily limit message when another city is picked', async () => {
    await open(() => Promise.reject(new PlacesError('limit_reached', 'x')), 'LIS');
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText(/Wykorzystano dzisiejszy limit/)).toBeTruthy());
    await pickCity();
    expect(screen.getByText(/Wykorzystano dzisiejszy limit/)).toBeTruthy();
  });

  it('leaves the city empty and searches nothing for an unknown destination', async () => {
    const fetcher = jest.fn();
    await open(fetcher, 'ZZZ');
    expect(cityField()).toBe('');
    expect(searchButton()).toBeDisabled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('drops the manual pick and the previous results, and does not search, when the destination changes', async () => {
    const fetcher = jest.fn<ReturnType<Fetcher>, Parameters<Fetcher>>(() => Promise.resolve(answer()));
    setAppProfileRepository(await repositoryWithProfile());
    let setDestination: (iata: string) => void = () => {};
    const Screen = () => {
      const [destination, set] = React.useState('LIS');
      React.useEffect(() => {
        setDestination = set;
      }, [set]);
      return <DiscoverScreen fetcher={fetcher} destination={destination} />;
    };
    await renderRouter({ _layout: Layout, discover: Screen }, { initialUrl: '/discover' });
    await waitFor(() => expect(screen.queryByTestId('discover-loading')).toBeNull());
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText('Muzeum Narodowe')).toBeTruthy());
    expect(screen.getByText('Zostało dziś wyszukiwań: 4')).toBeTruthy();
    await pickCity();
    await act(async () => setDestination('WAW'));
    expect(cityField()).toBe('Warsaw · WAW');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Muzeum Narodowe')).toBeNull();
    expect(screen.queryByText('Zostało dziś wyszukiwań: 4')).toBeNull();
  });

  it('shows the limit message after pressing the button and does not loop', async () => {
    const fetcher = jest.fn<ReturnType<Fetcher>, Parameters<Fetcher>>(() => Promise.reject(new PlacesError('limit_reached', 'x')));
    await open(fetcher, 'LIS');
    await fireEvent.press(searchButton());
    await waitFor(() => expect(screen.getByText(/Wykorzystano dzisiejszy limit/)).toBeTruthy());
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
