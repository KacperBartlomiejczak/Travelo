import { useFonts } from 'expo-font';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Text } from 'react-native';

import DrawerLayout from '@/app/(drawer)/_layout';
import TabsLayout from '@/app/(drawer)/(tabs)/_layout';
import HomeScreen from '@/app/(drawer)/(tabs)/index';
import RootLayout from '@/app/_layout';
import TripFriendsRoute from '@/app/trips/[tripId]/friends';
import { fetchAppTripPlan } from '@/data/app-trip-plan';
import {
  FriendAlreadyAddedError,
  FriendCodeLimitError,
  MemberHasExpensesError,
  MemberNotEditableError,
  OwnFriendCodeError,
  ServerUnreachableError,
  TripMemberLimitError,
  UnsentExpensesError,
} from '@/data/errors';
import { createInMemoryTripRepository, type TripRepository } from '@/data/trip-repository';
import i18n from '@/i18n';
import type { TripOverview } from '@/schemas';
import { createTripInputFixture } from '@/test/fixtures';
import { setNetwork } from '@/test/mock-network';

// friends-edit step 7, PHASE A: the contract of the screen of an existing trip's people (plan: Podejście, D1-D5, Z1-Z6).
// Run on the real router, over Home, with the in-memory repository and injected failures (like trips/photos.test.tsx).

jest.setTimeout(30_000);
jest.mock('@/data/supabase', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
jest.mock('@/data/app-weather', () => ({ fetchAppWeather: jest.fn(() => new Promise(() => {})) }));
jest.mock('@/data/app-trip-plan', () => ({
  fetchAppTripPlan: jest.fn(),
  generateAppTripPlan: jest.fn(),
  fetchAppPlaceDetails: jest.fn(),
  proposeAppDayReplan: jest.fn(),
  applyAppDayReplan: jest.fn(),
}));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: jest.fn() }));
jest.mocked(useFonts).mockReturnValue([true, null]);

let mockRepository: TripRepository;
jest.mock('@/data/app-trip-repository', () => ({ createAppTripRepository: () => mockRepository }));

const NOW = new Date('2026-10-15T12:00:00Z');
let n = 0;
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FRIEND_ACCOUNT = '5b1f0f6a-2c7d-4a8e-9b3c-1d2e3f4a5b6c';
const PLAN = { tripId: 'x', model: 'gemini', createdAt: '2026-11-14T10:00:00+01:00', days: [{ date: '2026-11-20', cityIata: 'BKK', items: [] }] };
const PLAN_NOTE = 'Plan dnia uwzględni to, gdy wygenerujesz go ponownie.';
const SAVED = 'Zapisano zmiany.';

let tripId: string;
let kasiaId: string;
let olaId: string;
let spies: { addMember: jest.Mock; updateMember: jest.Mock; removeMember: jest.Mock };

type Patch = (base: TripRepository) => Partial<TripRepository>;

// A trip of the organizer with Kasia (beaches, nightlife) and Ola (museums); `patch` injects failures or another overview.
async function setup(patch: Patch = () => ({}), friends = 2) {
  const base = createInMemoryTripRepository({ now: () => NOW, newId });
  const input = createTripInputFixture();
  if (friends !== 2) {
    input.flights.companionCount = friends;
    input.friends.friends = Array.from({ length: friends }, (_, i) => ({ displayName: `Osoba ${i + 1}`, interests: ['museums' as const] }));
    input.budget = { mode: 'shared', currency: 'THB', organizerDailyMinor: 100000, friendDailyMinor: Array(friends).fill(100000) };
  }
  const trip = await base.create(input);
  tripId = trip.id;
  const members = (await base.current())!.overview.members;
  kasiaId = members[0].id;
  olaId = members[1]?.id ?? '';
  // The spies sit outside the injected failures, so they see every call.
  const repository = { ...base, ...patch(base) };
  spies = {
    addMember: jest.fn((arg: Parameters<TripRepository['addMember']>[0]) => repository.addMember(arg)),
    updateMember: jest.fn((arg: Parameters<TripRepository['updateMember']>[0]) => repository.updateMember(arg)),
    removeMember: jest.fn((arg: Parameters<TripRepository['removeMember']>[0]) => repository.removeMember(arg)),
  };
  mockRepository = { ...repository, ...spies };
  return base;
}

/** The current trip as `current()` answers, changed by `change` (a linked friend, a friend without interests, another owner). */
const withOverview =
  (change: (overview: TripOverview) => TripOverview): Patch =>
  (base) => ({
    current: async () => {
      const current = await base.current();
      return current && { ...current, overview: change(current.overview) };
    },
  });
const linkKasia = withOverview((o) => ({ ...o, members: o.members.map((m) => (m.id === kasiaId ? { ...m, userId: FRIEND_ACCOUNT, interests: ['beaches' as const] } : m)) }));

let app: Awaited<ReturnType<typeof renderRouter>>;
async function renderApp(initialUrl = '/') {
  app = await renderRouter(
    {
      _layout: RootLayout,
      '(drawer)/_layout': DrawerLayout,
      '(drawer)/(tabs)/_layout': TabsLayout,
      '(drawer)/(tabs)/index': HomeScreen,
      '(drawer)/(tabs)/expenses': () => <Text>expenses-stub</Text>,
      'trips/[tripId]/friends': TripFriendsRoute,
      'trips/new/index': () => null,
    },
    { initialUrl },
  );
}

/** Home first (as in the app), then the screen on top of it. */
async function openScreen(id = tripId) {
  await renderApp();
  await screen.findByTestId('home-screen');
  await act(async () => router.push({ pathname: '/trips/[tripId]/friends', params: { tripId: id } }));
}
const openFriends = async () => {
  await openScreen();
  await screen.findByTestId(`trip-friend-${kasiaId}`);
};

const cardOf = (id: string) => within(screen.getByTestId(`trip-friend-${id}`));
const newCard = () => within(screen.getByTestId('trip-friend-new'));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const queryButton = (name: string | RegExp) => screen.queryByRole('button', { name });
const isDisabled = (element: { props: { accessibilityState?: { disabled?: boolean } } }) => element.props.accessibilityState?.disabled === true;
const typeName = (card: ReturnType<typeof cardOf>, label: string, text: string) => fireEvent.changeText(card.getByLabelText(label), text);
const leaveName = (card: ReturnType<typeof cardOf>, label: string) => fireEvent(card.getByLabelText(label), 'blur');

async function renameKasia(name = 'Kasia B.') {
  await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' }));
  await typeName(cardOf(kasiaId), 'Znajomy 1', name);
  await leaveName(cardOf(kasiaId), 'Znajomy 1');
}
const checkbox = (label: string) => screen.findByRole('checkbox', { name: label });
async function openInterestsOf(id: string, name: string) {
  await fireEvent.press(cardOf(id).getByRole('button', { name: new RegExp(`^Dodaj (więcej zainteresowań|zainteresowania), ${name}$`) }));
}
const removeButton = (id: string) => cardOf(id).getByRole('button', { name: /^Usuń z podróży/ });

/** A new card filled in the way a person does it: name, leaving the field, one interest. */
async function fillNewCard(name = 'Ewa') {
  await fireEvent.press(button('Dodaj osobę'));
  await screen.findByTestId('trip-friend-new');
  await typeName(newCard(), 'Znajomy 3', name);
  await leaveName(newCard(), 'Znajomy 3');
  await fireEvent.press(newCard().getByRole('button', { name: `Dodaj zainteresowania, ${name}` }));
  await fireEvent.press(await checkbox('Muzea'));
  await fireEvent.press(screen.getByRole('button', { name: /^Gotowe/ }));
}
const submitNew = () => fireEvent.press(button('Dodaj do podróży'));

beforeEach(async () => {
  n = 0;
  setNetwork({ isConnected: true, isInternetReachable: true });
  jest.mocked(fetchAppTripPlan).mockReset();
  jest.mocked(fetchAppTripPlan).mockResolvedValue(null);
  await i18n.changeLanguage('pl');
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('Trip friends: the list', () => {
  it('shows one card per member in the order of the trip (the header title and back button are the root layout’s, tested in stack-transitions)', async () => {
    await setup();
    await openFriends();
    expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
    expect(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' })).toBeTruthy();
    expect(cardOf(olaId).getByRole('button', { name: 'Edytuj imię, Ola' })).toBeTruthy();
    expect(cardOf(kasiaId).getByText('Plaże')).toBeTruthy();
    // Every card, also an old one, ends in the remove row; the label names the person.
    expect(removeButton(kasiaId)).toBeTruthy();
    expect(removeButton(olaId)).toBeTruthy();
  });

  it('shows a friend with an account read-only: no edit name, no add more, only "Usuń z podróży" (Z1)', async () => {
    await setup(linkKasia);
    await openFriends();
    const card = cardOf(kasiaId);
    expect(card.queryByRole('button', { name: /Edytuj imię/ })).toBeNull();
    expect(card.queryByRole('button', { name: /Dodaj/ })).toBeNull();
    expect(card.getByText('Używa Travelo')).toBeTruthy();
    expect(removeButton(kasiaId)).toBeTruthy();
  });

  it('invites a friend without interests to add some, without blocking or showing an error (Z3)', async () => {
    await setup(withOverview((o) => ({ ...o, members: o.members.map((m) => (m.id === olaId ? { ...m, interests: [] } : m)) })));
    await openFriends();
    expect(cardOf(olaId).getByRole('button', { name: 'Dodaj zainteresowania, Ola' })).toBeTruthy();
    expect(cardOf(olaId).queryByRole('alert')).toBeNull();
    expect(isDisabled(removeButton(olaId))).toBe(false);
  });

  it('shows a layout skeleton while the trip loads', async () => {
    await setup(() => ({ current: () => new Promise<never>(() => {}) }));
    await renderApp(`/trips/${tripId}/friends`);
    expect(await screen.findByTestId('trip-friends-skeleton')).toBeTruthy();
  });

  it('says what failed when the trip cannot be read, and reads it again on "Spróbuj ponownie"', async () => {
    const base = await setup();
    let fail = true;
    mockRepository = { ...mockRepository, current: () => (fail ? Promise.reject(new Error('down')) : base.current()) };
    jest.useFakeTimers({ advanceTimers: true });
    await renderApp(`/trips/${tripId}/friends`);
    // TanStack Query retries before giving up (as in the home tests).
    await act(async () => {
      await jest.runAllTimersAsync();
    });
    jest.useRealTimers();
    expect(await screen.findByText('Nie udało się wczytać osób. Spróbuj ponownie.')).toBeTruthy();
    fail = false;
    await fireEvent.press(button('Spróbuj ponownie'));
    expect(await screen.findByTestId(`trip-friend-${kasiaId}`)).toBeTruthy();
  });

  it('on a trip without friends shows a short empty state and the add button', async () => {
    await setup(withOverview((o) => ({ ...o, members: [] })));
    await openScreen();
    expect(await screen.findByText('W tej podróży nie ma jeszcze znajomych. Dodaj osoby, z którymi lecisz.')).toBeTruthy();
    expect(button('Dodaj osobę')).toBeTruthy();
  });

  it.each([
    ['another trip than the current one', () => '00000000-0000-4000-8000-0000000000ff', undefined],
    ['a trip of someone else (the viewer is a friend)', () => tripId, withOverview((o) => ({ ...o, trip: { ...o.trip, ownerId: FRIEND_ACCOUNT } }))],
  ])('shows nothing editable and goes back to Home for %s', async (_name, id, patch) => {
    await setup(patch);
    await openScreen(id());
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(screen.queryByTestId(`trip-friend-${kasiaId}`)).toBeNull();
    expect(queryButton('Dodaj osobę')).toBeNull();
  });
});

describe('Trip friends: offline (Z2)', () => {
  it('keeps the list visible, disables every action and says why once', async () => {
    await setup();
    await openFriends();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(await screen.findByText('Bez internetu nie zmienisz osób w podróży.')).toBeTruthy();
    expect(screen.getAllByText('Bez internetu nie zmienisz osób w podróży.')).toHaveLength(1);
    expect(cardOf(kasiaId).getByText('Plaże')).toBeTruthy();
    for (const element of [
      removeButton(kasiaId),
      removeButton(olaId),
      cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' }),
      cardOf(kasiaId).getByRole('button', { name: /^Dodaj więcej zainteresowań, Kasia$/ }),
      button('Dodaj osobę'),
    ]) {
      expect(isDisabled(element)).toBe(true);
    }
  });
});

describe('Trip friends: changing a name', () => {
  it('saves when the field is left, once, with the trimmed name, not per letter, and says so', async () => {
    await setup();
    await openFriends();
    await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' }));
    await typeName(cardOf(kasiaId), 'Znajomy 1', 'K');
    await typeName(cardOf(kasiaId), 'Znajomy 1', '  Kasia B.  ');
    expect(spies.updateMember).not.toHaveBeenCalled();
    await leaveName(cardOf(kasiaId), 'Znajomy 1');
    await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
    expect(spies.updateMember).toHaveBeenCalledWith({ id: kasiaId, tripId, displayName: 'Kasia B.' });
    expect(await within(await screen.findByTestId('snackbar')).findByText(SAVED)).toBeTruthy();
    expect(await cardOf(kasiaId).findByRole('button', { name: 'Edytuj imię, Kasia B.' })).toBeTruthy();
  });

  it('does not save when the trimmed text did not change', async () => {
    await setup();
    await openFriends();
    await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' }));
    await typeName(cardOf(kasiaId), 'Znajomy 1', ' Kasia ');
    await leaveName(cardOf(kasiaId), 'Znajomy 1');
    expect(spies.updateMember).not.toHaveBeenCalled();
    expect(screen.queryByText(SAVED)).toBeNull();
  });

  it.each([
    ['blank', '   ', 'Wpisz imię'],
    ['too long', 'a'.repeat(41), 'Imię może mieć do 40 znaków'],
  ])('does not save a %s name, shows the inline error and stays in the name field', async (_name, text, error) => {
    await setup();
    await openFriends();
    await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' }));
    await typeName(cardOf(kasiaId), 'Znajomy 1', text);
    await leaveName(cardOf(kasiaId), 'Znajomy 1');
    expect(spies.updateMember).not.toHaveBeenCalled();
    expect(cardOf(kasiaId).getByText(error)).toBeTruthy();
    expect(cardOf(kasiaId).getByLabelText('Znajomy 1')).toBeTruthy();
  });

  it('adds the plan sentence to the snackbar only when the trip has an AI plan (Z5)', async () => {
    await setup();
    jest.mocked(fetchAppTripPlan).mockResolvedValue({ ...PLAN, tripId });
    await openFriends();
    await waitFor(() => expect(fetchAppTripPlan).toHaveBeenCalled());
    await renameKasia();
    const bar = within(await screen.findByTestId('snackbar'));
    // One snackbar text: the confirmation, then the plan sentence.
    expect(await bar.findByText(new RegExp(`^${SAVED}\\s+${PLAN_NOTE}$`))).toBeTruthy();
  });

  it('says only "Zapisano zmiany." when there is no plan', async () => {
    await setup();
    await openFriends();
    await renameKasia();
    expect(await within(await screen.findByTestId('snackbar')).findByText(SAVED)).toBeTruthy();
    expect(screen.queryByText(PLAN_NOTE)).toBeNull();
  });

  it('shows the card busy while a save runs and takes no second action on it, while another card stays usable', async () => {
    let finish: () => void = () => {};
    await setup((base) => ({ updateMember: (arg) => new Promise<void>((resolve) => (finish = () => resolve(base.updateMember(arg)))) }));
    await openFriends();
    await renameKasia();
    await waitFor(() => expect(isDisabled(removeButton(kasiaId))).toBe(true));
    expect(cardOf(kasiaId).getByRole('button', { name: /Edytuj imię/ }).props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(isDisabled(cardOf(kasiaId).getByRole('button', { name: /^Dodaj więcej zainteresowań, / }))).toBe(true);
    expect(isDisabled(removeButton(olaId))).toBe(false);
    await act(async () => finish());
    await waitFor(() => expect(isDisabled(removeButton(kasiaId))).toBe(false));
  });
});

describe('Trip friends: changing interests', () => {
  it('works on a local copy: "Gotowe" saves the new set once', async () => {
    await setup();
    await openFriends();
    await openInterestsOf(kasiaId, 'Kasia');
    await fireEvent.press(await checkbox('Muzea'));
    expect(spies.updateMember).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Gotowe (3)' }));
    await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
    const call = spies.updateMember.mock.calls[0][0];
    expect(call).toMatchObject({ id: kasiaId, tripId });
    expect([...call.interests].sort()).toEqual(['beaches', 'museums', 'nightlife']);
    expect(call.displayName).toBeUndefined();
    expect(await within(await screen.findByTestId('snackbar')).findByText(SAVED)).toBeTruthy();
  });

  it('does not save when "Gotowe" is pressed with nothing changed', async () => {
    await setup();
    await openFriends();
    await openInterestsOf(kasiaId, 'Kasia');
    await fireEvent.press(await screen.findByRole('button', { name: 'Gotowe (2)' }));
    expect(spies.updateMember).not.toHaveBeenCalled();
  });

  it('saves a changed, non-empty set also when the sheet is closed with X', async () => {
    await setup();
    await openFriends();
    await openInterestsOf(kasiaId, 'Kasia');
    await fireEvent.press(await checkbox('Muzea'));
    await fireEvent.press(screen.getByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
  });

  it('restores what was there when the sheet is closed empty, and saves nothing', async () => {
    await setup();
    await openFriends();
    await openInterestsOf(kasiaId, 'Kasia');
    await fireEvent.press(await checkbox('Plaże'));
    await fireEvent.press(await checkbox('Imprezy i nocne życie'));
    await fireEvent.press(screen.getByRole('button', { name: 'Zamknij' }));
    expect(spies.updateMember).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('bottom-sheet')).toBeNull());
    expect(cardOf(kasiaId).getByTestId('interest-pill-beaches')).toBeTruthy();
    expect(cardOf(kasiaId).getByTestId('interest-pill-nightlife')).toBeTruthy();
  });
});

describe('Trip friends: adding a person', () => {
  it('adds one empty card at the end with the code row, scrolls to it, and the button then reads "Dodaj do podróży"', async () => {
    await setup();
    await openFriends();
    expect(screen.queryByTestId('trip-friend-new')).toBeNull();
    await fireEvent.press(button('Dodaj osobę'));
    expect(await screen.findByTestId('trip-friend-new')).toBeTruthy();
    expect(newCard().getByLabelText('Znajomy 3')).toBeTruthy();
    expect(newCard().getByRole('button', { name: 'Ma Travelo? Użyj kodu' })).toBeTruthy();
    expect(newCard().getByRole('button', { name: 'Anuluj' })).toBeTruthy();
    expect(button('Dodaj do podróży')).toBeTruthy();
    expect(queryButton('Dodaj osobę')).toBeNull();
  });

  it('removes the new card on "Anuluj", without asking and without a request', async () => {
    await setup();
    await openFriends();
    await fireEvent.press(button('Dodaj osobę'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Anuluj' }));
    await waitFor(() => expect(screen.queryByTestId('trip-friend-new')).toBeNull());
    expect(button('Dodaj osobę')).toBeTruthy();
    expect(spies.addMember).not.toHaveBeenCalled();
    expect(screen.queryByText('Odrzucić nową osobę?')).toBeNull();
  });

  it('asks before "Anuluj" drops a new card that has something in it: "Zostań" keeps it, "Odrzuć" removes it and stays', async () => {
    await setup();
    await openFriends();
    await fillNewCard('Ewa');
    await fireEvent.press(newCard().getByRole('button', { name: 'Anuluj' }));
    expect(await screen.findByText('Odrzucić nową osobę?')).toBeTruthy();
    expect(screen.getByText('Ta osoba nie zostanie dodana do podróży.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Zostań' }));
    await waitFor(() => expect(screen.queryByText('Odrzucić nową osobę?')).toBeNull());
    expect(newCard().getByText('Ewa')).toBeTruthy();
    expect(newCard().getByTestId('interest-pill-museums')).toBeTruthy();

    await fireEvent.press(newCard().getByRole('button', { name: 'Anuluj' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Odrzuć' }));
    await waitFor(() => expect(screen.queryByTestId('trip-friend-new')).toBeNull());
    expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
    expect(button('Dodaj osobę')).toBeTruthy();
    expect(spies.addMember).not.toHaveBeenCalled();
  });

  it('with a missing name or interests opens the same full-screen error as the wizard, and sends nothing', async () => {
    await setup();
    await openFriends();
    await fireEvent.press(button('Dodaj osobę'));
    await submitNew();
    expect(await screen.findByText('Czegoś jeszcze brakuje')).toBeTruthy();
    expect(screen.getByText(/Znajomy 3: brakuje imienia i zainteresowań/)).toBeTruthy();
    expect(spies.addMember).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Uzupełnij' }));
    await waitFor(() => expect(screen.queryByText('Czegoś jeszcze brakuje')).toBeNull());
    expect(screen.getByTestId('trip-friend-new')).toBeTruthy();
  });

  it('sends the person with a new id, no code and the organizer’s daily amount, then shows a normal card and says so', async () => {
    await setup();
    await openFriends();
    await fillNewCard('Ewa');
    await submitNew();
    await waitFor(() => expect(spies.addMember).toHaveBeenCalledTimes(1));
    const call = spies.addMember.mock.calls[0][0];
    expect(call.id).toMatch(UUID);
    expect(call).toMatchObject({ tripId, friend: { displayName: 'Ewa', interests: ['museums'], friendCode: null }, dailyBudgetMinor: 100000 });
    expect(await within(await screen.findByTestId('snackbar')).findByText(SAVED)).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('trip-friend-new')).toBeNull());
    expect(await screen.findByRole('button', { name: 'Edytuj imię, Ewa' })).toBeTruthy();
    expect(button('Dodaj osobę')).toBeTruthy();
  });

  it('reuses the same member id when the add is tried again, so an unclear failure never adds twice', async () => {
    let fail = true;
    await setup((base) => ({ addMember: (arg) => (fail ? Promise.reject(new ServerUnreachableError('down')) : base.addMember(arg)) }));
    await openFriends();
    await fillNewCard('Ewa');
    await submitNew();
    await screen.findByText('Nie udało się dodać osoby');
    fail = false;
    await fireEvent.press(button('Spróbuj ponownie'));
    await waitFor(() => expect(screen.queryByText('Nie udało się dodać osoby')).toBeNull());
    const ids = spies.addMember.mock.calls.map(([arg]) => arg.id);
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
    expect((await mockRepository.current())!.overview.members).toHaveLength(3);
  });

  it('replaces the button with a sentence at the limit of 19 friends (Z6)', async () => {
    await setup(() => ({}), 19);
    await openScreen();
    expect(await screen.findByText('W podróży może być najwyżej 19 znajomych.')).toBeTruthy();
    expect(queryButton('Dodaj osobę')).toBeNull();
  });
});

describe('Trip friends: leaving with an unsaved new card', () => {
  it('asks first when the new card has a name, and "Zostań" keeps it', async () => {
    await setup();
    await openFriends();
    await fireEvent.press(button('Dodaj osobę'));
    await typeName(newCard(), 'Znajomy 3', 'Ew');
    await act(async () => router.back());
    expect(await screen.findByText('Odrzucić nową osobę?')).toBeTruthy();
    expect(screen.getByText('Ta osoba nie zostanie dodana do podróży.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Zostań' }));
    expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
    expect(newCard().getByLabelText('Znajomy 3').props.value).toBe('Ew');
  });

  it('leaves on "Odrzuć", and leaves at once when the new card is empty', async () => {
    await setup();
    await openFriends();
    await fireEvent.press(button('Dodaj osobę'));
    await typeName(newCard(), 'Znajomy 3', 'Ew');
    await act(async () => router.back());
    await fireEvent.press(await screen.findByRole('button', { name: 'Odrzuć' }));
    await waitFor(() => expect(app.getPathname()).toBe('/'));

    await act(async () => router.push({ pathname: '/trips/[tripId]/friends', params: { tripId } }));
    await screen.findByTestId(`trip-friend-${kasiaId}`);
    await fireEvent.press(button('Dodaj osobę'));
    await act(async () => router.back());
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(screen.queryByText('Odrzucić nową osobę?')).toBeNull();
  });
});

describe('Trip friends: removing a person (D1)', () => {
  it('asks first, naming the person, and sends nothing on "Anuluj"', async () => {
    await setup();
    await openFriends();
    await fireEvent.press(removeButton(kasiaId));
    expect(await screen.findByText('Usunąć z podróży: Kasia?')).toBeTruthy();
    expect(screen.queryByText(/straci dostęp/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Anuluj' }));
    expect(spies.removeMember).not.toHaveBeenCalled();
    expect(cardOf(kasiaId).getByText('Plaże')).toBeTruthy();
  });

  it('removes the person on confirm, and the card goes', async () => {
    await setup();
    await openFriends();
    await fireEvent.press(removeButton(kasiaId));
    await fireEvent.press(await screen.findByRole('button', { name: 'Usuń' }));
    await waitFor(() => expect(spies.removeMember).toHaveBeenCalledWith({ id: kasiaId, tripId }));
    await waitFor(() => expect(screen.queryByTestId(`trip-friend-${kasiaId}`)).toBeNull());
    expect(cardOf(olaId).getByText('Muzea')).toBeTruthy();
    expect(await within(await screen.findByTestId('snackbar')).findByText(SAVED)).toBeTruthy();
  });

  it('says that a friend with an account loses access to the trip', async () => {
    await setup(linkKasia);
    await openFriends();
    await fireEvent.press(removeButton(kasiaId));
    expect(await screen.findByText('Usunąć z podróży: Kasia?')).toBeTruthy();
    expect(screen.getByText(/Kasia straci dostęp do tej podróży\./)).toBeTruthy();
  });
});

type Kind = 'update' | 'add' | 'remove';
const trigger: Record<Kind, () => Promise<unknown>> = {
  update: () => renameKasia(),
  add: async () => {
    await fillNewCard('Ewa');
    await submitNew();
  },
  remove: async () => {
    await fireEvent.press(removeButton(kasiaId));
    await fireEvent.press(await screen.findByRole('button', { name: 'Usuń' }));
  },
};
const TITLE: Record<Kind, string> = { update: 'Nie udało się zapisać zmian', add: 'Nie udało się dodać osoby', remove: 'Nie udało się usunąć osoby' };
const method = { update: 'updateMember', add: 'addMember', remove: 'removeMember' } as const;
const RETRY = ['Spróbuj ponownie', 'Zamknij'];
const NO_CONNECTION = 'Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.';
const SOMETHING = 'Coś poszło nie tak po naszej stronie. Spróbuj ponownie.';
const expensesMessage = (count: string, them = 'je') => `Kasia ma ${count}. Usuń ${them} albo przypisz komuś innemu.`;

describe('Trip friends: failures show a full-screen error (D2)', () => {
  it.each<[string, Kind, () => Error, string, string[]]>([
    ['no connection while changing', 'update', () => new ServerUnreachableError('x'), NO_CONNECTION, RETRY],
    ['no connection while adding', 'add', () => new ServerUnreachableError('x'), NO_CONNECTION, RETRY],
    ['no connection while removing', 'remove', () => new ServerUnreachableError('x'), NO_CONNECTION, RETRY],
    ['an unknown error', 'update', () => new Error('boom'), SOMETHING, RETRY],
    ['the organizer’s own code', 'add', () => new OwnFriendCodeError('x'), 'Ten kod znajomego należy do Ciebie. Wpisz kod innej osoby.', ['OK']],
    ['the same friend twice', 'add', () => new FriendAlreadyAddedError('x'), 'Ta osoba jest już w tej podróży.', ['OK']],
    ['the daily code limit', 'add', () => new FriendCodeLimitError('x'), 'Dzisiejszy limit kodów znajomych został wykorzystany. Dodaj osobę bez kodu albo spróbuj jutro.', ['OK']],
    ['the limit of people', 'add', () => new TripMemberLimitError('x'), 'W podróży może być najwyżej 19 znajomych.', ['OK']],
    ['expenses still on this phone', 'remove', () => new UnsentExpensesError('x'), 'Wydatki tej osoby nie zostały jeszcze wysłane z tego telefonu. Sprawdź internet i spróbuj ponownie za chwilę.', ['OK']],
    ['a friend who cannot be edited', 'update', () => new MemberNotEditableError('x'), 'Tej osoby nie da się już zmienić. Pokazujemy aktualne dane podróży.', ['OK']],
    ['1 expense', 'remove', () => new MemberHasExpensesError('x', 1), expensesMessage('1 wydatek', 'go'), ['Pokaż wydatki', 'Zamknij']],
    ['3 expenses', 'remove', () => new MemberHasExpensesError('x', 3), expensesMessage('3 wydatki'), ['Pokaż wydatki', 'Zamknij']],
    ['5 expenses', 'remove', () => new MemberHasExpensesError('x', 5), expensesMessage('5 wydatków'), ['Pokaż wydatki', 'Zamknij']],
    ['expenses without a count', 'remove', () => new MemberHasExpensesError('x', null), 'Kasia ma zapisane wydatki. Usuń je albo przypisz komuś innemu.', ['Pokaż wydatki', 'Zamknij']],
  ])('%s: what failed, why, and the right buttons', async (_name, kind, error, message, buttons) => {
    await setup(() => ({ [method[kind]]: () => Promise.reject(error()) }));
    await openFriends();
    await trigger[kind]();
    expect(await screen.findByText(TITLE[kind])).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    const modal = within(screen.getByTestId('trip-friends-error'));
    expect(modal.getAllByRole('button')).toHaveLength(buttons.length);
    buttons.forEach((name) => expect(modal.getByRole('button', { name })).toBeTruthy());
  });

  it('opens the expenses from "Pokaż wydatki"', async () => {
    await setup(() => ({ removeMember: () => Promise.reject(new MemberHasExpensesError('x', 3)) }));
    await openFriends();
    await trigger.remove();
    await fireEvent.press(await screen.findByRole('button', { name: 'Pokaż wydatki' }));
    await waitFor(() => expect(app.getPathname()).toBe('/expenses'));
  });

  it('tries the same change again on "Spróbuj ponownie"', async () => {
    let fail = true;
    await setup((base) => ({ updateMember: (arg) => (fail ? Promise.reject(new ServerUnreachableError('x')) : base.updateMember(arg)) }));
    await openFriends();
    await renameKasia();
    await screen.findByText(TITLE.update);
    fail = false;
    await fireEvent.press(button('Spróbuj ponownie'));
    await waitFor(() => expect(screen.queryByText(TITLE.update)).toBeNull());
    expect(spies.updateMember).toHaveBeenCalledTimes(2);
    expect(spies.updateMember.mock.calls[1][0]).toEqual(spies.updateMember.mock.calls[0][0]);
    expect(await cardOf(kasiaId).findByRole('button', { name: 'Edytuj imię, Kasia B.' })).toBeTruthy();
  });

  it('after "Zamknij" shows the trip’s real data again for a saved card', async () => {
    await setup(() => ({ updateMember: () => Promise.reject(new Error('boom')) }));
    await openFriends();
    await renameKasia();
    await fireEvent.press(await screen.findByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.queryByText(TITLE.update)).toBeNull());
    expect(await cardOf(kasiaId).findByRole('button', { name: 'Edytuj imię, Kasia' })).toBeTruthy();
    expect(cardOf(kasiaId).queryByText('Kasia B.')).toBeNull();
  });

  it('after "Zamknij" keeps what was typed on an unsaved new card', async () => {
    await setup(() => ({ addMember: () => Promise.reject(new Error('boom')) }));
    await openFriends();
    await trigger.add();
    await fireEvent.press(await screen.findByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.queryByText(TITLE.add)).toBeNull());
    expect(newCard().getByText('Ewa')).toBeTruthy();
    expect(newCard().getByTestId('interest-pill-museums')).toBeTruthy();
    expect(button('Dodaj do podróży')).toBeTruthy();
  });

  it('shows the error only after the confirm dialog and the interests sheet have left (iOS cannot stack two modals)', async () => {
    await setup(() => ({ removeMember: () => Promise.reject(new Error('boom')), updateMember: () => Promise.reject(new Error('boom')) }));
    await openFriends();
    await trigger.remove();
    expect(await screen.findByText(TITLE.remove)).toBeTruthy();
    expect(screen.queryByTestId('confirm-dialog')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.queryByText(TITLE.remove)).toBeNull());

    await openInterestsOf(kasiaId, 'Kasia');
    await fireEvent.press(await checkbox('Muzea'));
    await fireEvent.press(screen.getByRole('button', { name: /^Gotowe/ }));
    expect(await screen.findByText(TITLE.update)).toBeTruthy();
    expect(screen.queryByTestId('bottom-sheet')).toBeNull();
  });
});

describe('Trip friends: nothing is lost when saves overlap or the user leaves', () => {
  /** A repository whose update waits until the test lets it finish; the later calls run at once. */
  function slowFirstUpdate() {
    let release: () => void = () => {};
    let first = true;
    return {
      release: () => release(),
      patch: ((base) => ({
        updateMember: (arg) => {
          if (!first) return base.updateMember(arg);
          first = false;
          return new Promise<void>((resolve) => (release = () => resolve(base.updateMember(arg))));
        },
      })) as Patch,
    };
  }

  it('leaving saves a name that was typed but not yet left, then leaves by itself', async () => {
    await setup();
    await openFriends();
    await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' }));
    await typeName(cardOf(kasiaId), 'Znajomy 1', 'Kasia B.');
    await act(async () => router.back());
    await waitFor(() => expect(spies.updateMember).toHaveBeenCalledWith({ id: kasiaId, tripId, displayName: 'Kasia B.' }));
    await waitFor(() => expect(app.getPathname()).toBe('/'));
  });

  it('leaving with blank text in a name field is not blocked, and saves nothing', async () => {
    await setup();
    await openFriends();
    await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' }));
    await typeName(cardOf(kasiaId), 'Znajomy 1', '  ');
    await act(async () => router.back());
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(spies.updateMember).not.toHaveBeenCalled();
  });

  it('leaving while a save runs waits for it, and leaves once it is saved', async () => {
    const slow = slowFirstUpdate();
    await setup(slow.patch);
    await openFriends();
    await renameKasia();
    await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
    await act(async () => router.back());
    expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
    await act(async () => slow.release());
    await waitFor(() => expect(app.getPathname()).toBe('/'));
  });

  it('leaving while a save runs that then fails stays and says what failed', async () => {
    let fail: (error: Error) => void = () => {};
    await setup(() => ({ updateMember: () => new Promise<void>((_resolve, reject) => (fail = reject)) }));
    await openFriends();
    await renameKasia();
    await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
    await act(async () => router.back());
    await act(async () => fail(new ServerUnreachableError('down')));
    expect(await screen.findByText(TITLE.update)).toBeTruthy();
    expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
  });

  it('keeps the interests chosen while the same card’s name save runs: both are saved, one after the other', async () => {
    const slow = slowFirstUpdate();
    await setup(slow.patch);
    await openFriends();
    await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' }));
    await typeName(cardOf(kasiaId), 'Znajomy 1', 'Kasia B.');
    const field = cardOf(kasiaId).getByLabelText('Znajomy 1');
    // The pill is tapped while the name field is still focused: the sheet opens, and the field loses focus on the way.
    await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Dodaj zainteresowania, Kasia B.' }));
    await fireEvent(field, 'blur');
    await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
    await fireEvent.press(await checkbox('Muzea'));
    await fireEvent.press(screen.getByRole('button', { name: /^Gotowe/ }));
    expect(spies.updateMember).toHaveBeenCalledTimes(1); // queued behind the name, not dropped
    await act(async () => slow.release());
    await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(2));
    expect(spies.updateMember.mock.calls[0][0]).toEqual({ id: kasiaId, tripId, displayName: 'Kasia B.' });
    expect(spies.updateMember.mock.calls[1][0].interests).toHaveLength(3);
    const saved = (await mockRepository.current())!.overview.members.find((m) => m.id === kasiaId)!;
    expect(saved).toMatchObject({ displayName: 'Kasia B.' });
    expect(saved.interests).toHaveLength(3);
  });

  describe('a lost answer on add', () => {
    // The server saved the person, but the phone only saw a failure.
    const lostAnswer = (): Patch => {
      let lost = true;
      return (base) => ({
        addMember: async (arg) => {
          await base.addMember(arg);
          if (!lost) return;
          lost = false;
          throw new ServerUnreachableError('lost');
        },
      });
    };

    it('drops the new card, because the person is in the list now: no second card', async () => {
      await setup(lostAnswer());
      await openFriends();
      await fillNewCard('Ewa');
      await submitNew();
      expect(await screen.findByText(TITLE.add)).toBeTruthy();
      await waitFor(() => expect(screen.queryByTestId('trip-friend-new')).toBeNull());
      expect(screen.getAllByRole('button', { name: 'Edytuj imię, Ewa' })).toHaveLength(1);
      expect(button('Dodaj osobę')).toBeTruthy();
    });

    it('lets the user leave without asking, and "Spróbuj ponownie" simply succeeds without a second person', async () => {
      await setup(lostAnswer());
      await openFriends();
      await fillNewCard('Ewa');
      await submitNew();
      await screen.findByText(TITLE.add);
      await fireEvent.press(button('Spróbuj ponownie'));
      await waitFor(() => expect(spies.addMember).toHaveBeenCalledTimes(2));
      expect((await mockRepository.current())!.overview.members).toHaveLength(3);
      await act(async () => router.back());
      await waitFor(() => expect(app.getPathname()).toBe('/'));
      expect(screen.queryByText('Odrzucić nową osobę?')).toBeNull();
    });
  });

  // A person added through "Spróbuj ponownie" and removed later must not come back as a filled new card.
  describe('a person added by a retry and then removed', () => {
    const failsFirstAdd = (saved: boolean): Patch => {
      let first = true;
      return (base) => ({
        addMember: async (arg) => {
          if (!first) return base.addMember(arg);
          first = false;
          if (saved) await base.addMember(arg); // the answer is lost
          throw new ServerUnreachableError('down');
        },
      });
    };

    it.each([
      ['the server saved the first try (lost answer)', true],
      ['the server did not save the first try', false],
    ])('is gone for good when %s', async (_name, saved) => {
      await setup(failsFirstAdd(saved));
      await openFriends();
      await fillNewCard('Ewa');
      await submitNew();
      await screen.findByText(TITLE.add);
      await fireEvent.press(button('Spróbuj ponownie'));
      await waitFor(() => expect(spies.addMember).toHaveBeenCalledTimes(2));
      const ewa = spies.addMember.mock.calls[0][0].id; // the id the new card was given, kept by the retry
      await screen.findByTestId(`trip-friend-${ewa}`);

      await fireEvent.press(removeButton(ewa));
      await fireEvent.press(await screen.findByRole('button', { name: 'Usuń' }));
      await waitFor(() => expect(spies.removeMember).toHaveBeenCalledWith({ id: ewa, tripId }));
      // Wait until the removal is finished on screen before looking for what might come back.
      await waitFor(() => expect(screen.queryByTestId(`trip-friend-${ewa}`)).toBeNull());

      expect(screen.queryByTestId('trip-friend-new')).toBeNull();
      expect(screen.queryByText('Ewa')).toBeNull();
      expect(button('Dodaj osobę')).toBeTruthy();
      await act(async () => router.back());
      await waitFor(() => expect(app.getPathname()).toBe('/'));
      expect(screen.queryByText('Odrzucić nową osobę?')).toBeNull();
    });
  });

  describe('errors wait for every modal of the screen (iOS presents one at a time)', () => {
    const wait = async (ms: number) => {
      const end = Date.now() + ms;
      await waitFor(
        () => {
          if (Date.now() < end) throw new Error('waiting');
        },
        { timeout: ms + 2000 },
      );
    };
    /** A name save that fails when the test says so. */
    function failingSave() {
      let fail: () => void = () => {};
      return { fail: () => act(async () => fail()), patch: (() => ({ updateMember: () => new Promise<void>((_ok, reject) => (fail = () => reject(new Error('boom')))) })) as Patch };
    }

    it('a failure that arrives while the code sheet is open shows only after it has closed', async () => {
      const save = failingSave();
      await setup(save.patch);
      await openFriends();
      await renameKasia();
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
      await fireEvent.press(button('Dodaj osobę'));
      await fireEvent.press(await newCard().findByRole('button', { name: 'Ma Travelo? Użyj kodu' }));
      await save.fail();
      await wait(600);
      expect(screen.queryByText(TITLE.update)).toBeNull();
      await fireEvent.press((await screen.findAllByRole('button', { name: 'Zamknij' })).at(-1)!);
      expect(await screen.findByText(TITLE.update)).toBeTruthy();
    });

    it('a failure that arrives while the leave dialog is open shows only after "Zostań"', async () => {
      const save = failingSave();
      await setup(save.patch);
      await openFriends();
      await renameKasia();
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
      await fireEvent.press(button('Dodaj osobę'));
      await typeName(newCard(), 'Znajomy 3', 'Ew');
      await act(async () => router.back());
      await screen.findByText('Odrzucić nową osobę?');
      await save.fail();
      await wait(600);
      expect(screen.queryByText(TITLE.update)).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: 'Zostań' }));
      expect(await screen.findByText(TITLE.update)).toBeTruthy();
    });

    it('a failure that arrives while the "Anuluj" dialog is open shows only after it has closed', async () => {
      const save = failingSave();
      await setup(save.patch);
      await openFriends();
      await renameKasia();
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
      await fillNewCard('Ewa');
      await fireEvent.press(newCard().getByRole('button', { name: 'Anuluj' }));
      await screen.findByText('Odrzucić nową osobę?');
      await save.fail();
      await wait(600);
      expect(screen.queryByText(TITLE.update)).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: 'Zostań' }));
      expect(await screen.findByText(TITLE.update)).toBeTruthy();
    });

    it('"Spróbuj ponownie" that fails at once reopens the error only after the first one has left', async () => {
      await setup(() => ({ updateMember: () => Promise.reject(new ServerUnreachableError('x')) }));
      await openFriends();
      await renameKasia();
      await screen.findByText(TITLE.update);
      await fireEvent.press(button('Spróbuj ponownie'));
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(2));
      expect(screen.queryByText(TITLE.update)).toBeNull();
      expect(await screen.findByText(TITLE.update)).toBeTruthy();
    });
  });

  it('sends the interests only once when "Gotowe" is tapped twice while the sheet slides out', async () => {
    await setup();
    await openFriends();
    await openInterestsOf(kasiaId, 'Kasia');
    await fireEvent.press(await checkbox('Muzea'));
    const done = screen.getByRole('button', { name: /^Gotowe/ });
    await fireEvent.press(done);
    await fireEvent.press(done);
    await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
  });

  it('leaving after the connection was lost mid-edit still tries the save: error with retry, real name after "Zamknij", then leaving works', async () => {
    let down = false;
    await setup((base) => ({ updateMember: (arg) => (down ? Promise.reject(new ServerUnreachableError('x')) : base.updateMember(arg)) }));
    await openFriends();
    await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' }));
    await typeName(cardOf(kasiaId), 'Znajomy 1', 'Kasia B.');
    down = true;
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await act(async () => router.back());
    expect(await screen.findByText(TITLE.update)).toBeTruthy();
    expect(screen.getByText(NO_CONNECTION)).toBeTruthy();
    expect(button('Spróbuj ponownie')).toBeTruthy();
    expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
    await fireEvent.press(button('Zamknij'));
    // The field never lost focus, so the card is still in entry, now with the real name.
    await waitFor(() => expect(cardOf(kasiaId).getByLabelText('Znajomy 1').props.value).toBe('Kasia'));
    await act(async () => router.back());
    await waitFor(() => expect(app.getPathname()).toBe('/'));
  });

  describe('busy feedback: the used control shows a spinner (step 7a)', () => {
    const spinnerIn = (control: ReturnType<typeof button>) => within(control).queryAllByTestId(/spinner/, { includeHiddenElements: true }).length > 0;
    const never = () => new Promise<void>(() => {});

    it('the name button while a name is saving', async () => {
      await setup(() => ({ updateMember: never }));
      await openFriends();
      await renameKasia();
      const edit = await cardOf(kasiaId).findByRole('button', { name: /Edytuj imię/ });
      await waitFor(() => expect(spinnerIn(edit)).toBe(true));
      expect(spinnerIn(removeButton(kasiaId))).toBe(false);
    });

    it('the interests pill while interests are saving, and not the name button', async () => {
      await setup(() => ({ updateMember: never }));
      await openFriends();
      await openInterestsOf(kasiaId, 'Kasia');
      await fireEvent.press(await checkbox('Muzea'));
      await fireEvent.press(screen.getByRole('button', { name: /^Gotowe/ }));
      const pill = await cardOf(kasiaId).findByRole('button', { name: /^Dodaj więcej zainteresowań, / });
      await waitFor(() => expect(spinnerIn(pill)).toBe(true));
      expect(spinnerIn(cardOf(kasiaId).getByRole('button', { name: /Edytuj imię/ }))).toBe(false);
    });

    it('the "Usuń z podróży" row while the person is removed', async () => {
      await setup(() => ({ removeMember: never }));
      await openFriends();
      await trigger.remove();
      await waitFor(() => expect(spinnerIn(removeButton(kasiaId))).toBe(true));
      expect(spinnerIn(cardOf(kasiaId).getByRole('button', { name: /Edytuj imię/ }))).toBe(false);
      expect(removeButton(kasiaId).props.accessibilityState).toMatchObject({ busy: true });
    });
  });

  // Step 7b B: failures of two cards are shown one at a time, in the order they happened, none lost.
  describe('two failures at once', () => {
    const wait = async (ms: number) => {
      const end = Date.now() + ms;
      await waitFor(
        () => {
          if (Date.now() < end) throw new Error('waiting');
        },
        { timeout: ms + 2000 },
      );
    };
    /** The first update of each card waits for the test to fail it; later ones go through. */
    function heldUpdates() {
      const reject: Record<string, (error: Error) => void> = {};
      const seen = new Set<string>();
      const patch: Patch = (base) => ({
        updateMember: (arg) => {
          if (seen.has(arg.id)) return base.updateMember(arg);
          seen.add(arg.id);
          return new Promise<void>((_ok, fail) => (reject[arg.id] = fail));
        },
      });
      return { reject, patch };
    }
    async function renameOla(name = 'Ola B.') {
      await fireEvent.press(cardOf(olaId).getByRole('button', { name: 'Edytuj imię, Ola' }));
      await typeName(cardOf(olaId), 'Znajomy 2', name);
      await leaveName(cardOf(olaId), 'Znajomy 2');
    }
    /** Kasia's and Ola's saves are on their way; Kasia's fails first, then Ola's. */
    async function bothFail(held: ReturnType<typeof heldUpdates>) {
      await openFriends();
      await renameKasia();
      await renameOla();
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(2));
      await act(async () => held.reject[kasiaId](new ServerUnreachableError('x')));
      await act(async () => held.reject[olaId](new Error('boom')));
    }

    it('shows the first failure first, retries that person, then shows the second and retries that person', async () => {
      const held = heldUpdates();
      await setup(held.patch);
      await bothFail(held);
      expect(await screen.findByText(NO_CONNECTION)).toBeTruthy();
      expect(screen.queryByText(SOMETHING)).toBeNull();
      await fireEvent.press(button('Spróbuj ponownie'));
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(3));
      expect(spies.updateMember.mock.calls[2][0]).toEqual({ id: kasiaId, tripId, displayName: 'Kasia B.' });
      expect(await screen.findByText(SOMETHING)).toBeTruthy();
      await fireEvent.press(button('Spróbuj ponownie'));
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(4));
      expect(spies.updateMember.mock.calls[3][0]).toEqual({ id: olaId, tripId, displayName: 'Ola B.' });
      await waitFor(() => expect(screen.queryByText(SOMETHING)).toBeNull());
    });

    it('still shows the second failure after the first is closed with "Zamknij"', async () => {
      const held = heldUpdates();
      await setup(held.patch);
      await bothFail(held);
      await screen.findByText(NO_CONNECTION);
      await fireEvent.press(button('Zamknij'));
      expect(await screen.findByText(SOMETHING)).toBeTruthy();
      expect(screen.queryByText(NO_CONNECTION)).toBeNull();
      await fireEvent.press(button('Zamknij'));
      await waitFor(() => expect(screen.queryByText(SOMETHING)).toBeNull());
      await wait(600);
      expect(screen.queryByText(SOMETHING)).toBeNull();
    });

    it('shows the next failure only after the gap, never at once', async () => {
      const held = heldUpdates();
      await setup(held.patch);
      await bothFail(held);
      await screen.findByText(NO_CONNECTION);
      await fireEvent.press(button('Zamknij'));
      expect(screen.queryByText(SOMETHING)).toBeNull(); // not at once
      expect(await screen.findByText(SOMETHING)).toBeTruthy();
    });

    it('after "Pokaż wydatki" the second failure does not pop up over the expenses', async () => {
      const held = heldUpdates();
      let failRemove: (error: Error) => void = () => {};
      await setup((base) => ({
        ...held.patch(base),
        removeMember: () => new Promise<void>((_ok, fail) => (failRemove = fail)),
      }));
      await openFriends();
      await renameOla();
      await trigger.remove(); // Kasia
      await waitFor(() => expect(spies.removeMember).toHaveBeenCalledTimes(1));
      await act(async () => failRemove(new MemberHasExpensesError('x', 3)));
      await act(async () => held.reject[olaId](new Error('boom')));
      expect(await screen.findByText(expensesMessage('3 wydatki'))).toBeTruthy();
      await fireEvent.press(button('Pokaż wydatki'));
      await waitFor(() => expect(app.getPathname()).toBe('/expenses'));
      await wait(700);
      // The friends screen stays mounted (hidden) under the expenses; a native Modal there would cover them.
      expect(screen.queryByText(SOMETHING, { includeHiddenElements: true })).toBeNull();
      expect(screen.queryByText(TITLE.update, { includeHiddenElements: true })).toBeNull();
    });

    // Step 7b findings. The friends screen stays mounted (hidden) under the expenses, so the failure does arrive there.
    describe('a save still running when "Pokaż wydatki" is pressed', () => {
      async function openExpensesWhileOlaSaves() {
        const held = heldUpdates();
        let failRemove: (error: Error) => void = () => {};
        await setup((base) => ({
          ...held.patch(base),
          removeMember: () => new Promise<void>((_ok, fail) => (failRemove = fail)),
        }));
        await openFriends();
        await renameOla();
        await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
        await trigger.remove(); // Kasia
        await waitFor(() => expect(spies.removeMember).toHaveBeenCalledTimes(1));
        await act(async () => failRemove(new MemberHasExpensesError('x', 3)));
        await fireEvent.press(await screen.findByRole('button', { name: 'Pokaż wydatki' }));
        await waitFor(() => expect(app.getPathname()).toBe('/expenses'));
        await act(async () => held.reject[olaId](new Error('boom'))); // Ola's save fails only now, over the expenses
      }

      it('does not show its error over the expenses', async () => {
        await openExpensesWhileOlaSaves();
        await wait(700);
        expect(screen.queryByText(SOMETHING, { includeHiddenElements: true })).toBeNull();
        expect(screen.queryByText(TITLE.update, { includeHiddenElements: true })).toBeNull();
      });

      it('shows its error once the user is back on the friends screen, not lost', async () => {
        await openExpensesWhileOlaSaves();
        await wait(700);
        // One back goes to "/" (tab history), a second reaches the friends screen.
        for (let i = 0; i < 3 && app.getPathname() !== `/trips/${tripId}/friends`; i++) await act(async () => router.back());
        expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
        expect(await screen.findByText(TITLE.update)).toBeTruthy();
        expect(screen.getByText(SOMETHING)).toBeTruthy();
      });
    });
  });

  // Step 7b C: leaving waits for the running saves, then looks at the screen again.
  describe('leaving while a save runs, and the screen changes during the wait', () => {
    /** Kasia's name is saving and the user presses back: leaving waits. */
    async function leaveWhileSaving() {
      const slow = slowFirstUpdate();
      await setup(slow.patch);
      await openFriends();
      await renameKasia();
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
      await act(async () => router.back());
      return slow;
    }

    it('asks about a new card filled during the wait; "Odrzuć" then leaves', async () => {
      const slow = await leaveWhileSaving();
      await fillNewCard('Ewa');
      await act(async () => slow.release());
      expect(await screen.findByText('Odrzucić nową osobę?')).toBeTruthy();
      expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
      await fireEvent.press(screen.getByRole('button', { name: 'Odrzuć' }));
      await waitFor(() => expect(app.getPathname()).toBe('/'));
      expect(spies.addMember).not.toHaveBeenCalled();
    });

    it('asks about a new card filled during the wait; "Zostań" stays with the card intact', async () => {
      const slow = await leaveWhileSaving();
      await fillNewCard('Ewa');
      await act(async () => slow.release());
      await screen.findByText('Odrzucić nową osobę?');
      await fireEvent.press(screen.getByRole('button', { name: 'Zostań' }));
      await waitFor(() => expect(screen.queryByText('Odrzucić nową osobę?')).toBeNull());
      expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
      expect(newCard().getByText('Ewa')).toBeTruthy();
      expect(newCard().getByTestId('interest-pill-museums')).toBeTruthy();
    });

    it('saves a name typed for another person during the wait before it leaves', async () => {
      const slow = await leaveWhileSaving();
      await fireEvent.press(cardOf(olaId).getByRole('button', { name: 'Edytuj imię, Ola' }));
      await typeName(cardOf(olaId), 'Znajomy 2', 'Ola B.');
      await act(async () => slow.release());
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledWith({ id: olaId, tripId, displayName: 'Ola B.' }));
      await waitFor(() => expect(app.getPathname()).toBe('/'));
    });

    it('does not ask twice about a card whose discard was already confirmed for this leave', async () => {
      const slow = slowFirstUpdate();
      await setup(slow.patch);
      await openFriends();
      await renameKasia();
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
      await fillNewCard('Ewa');
      await act(async () => router.back());
      await fireEvent.press(await screen.findByRole('button', { name: 'Odrzuć' }));
      await act(async () => slow.release());
      await waitFor(() => expect(app.getPathname()).toBe('/'));
      expect(screen.queryByText('Odrzucić nową osobę?')).toBeNull();
    });

    it('stays and shows the error of another person whose save failed during the wait; leaves after "Zamknij"', async () => {
      let release: () => void = () => {};
      let first = true;
      await setup((base) => ({
        updateMember: (arg) => {
          if (!first) return Promise.reject(new Error('boom')); // Ola's save fails at once
          first = false;
          return new Promise<void>((resolve) => (release = () => resolve(base.updateMember(arg))));
        },
      }));
      await openFriends();
      await renameKasia();
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
      await act(async () => router.back());
      await fireEvent.press(cardOf(olaId).getByRole('button', { name: 'Edytuj imię, Ola' }));
      await typeName(cardOf(olaId), 'Znajomy 2', 'Ola B.');
      await leaveName(cardOf(olaId), 'Znajomy 2');
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(2));
      await act(async () => release());
      expect(await screen.findByText(TITLE.update)).toBeTruthy();
      expect(screen.getByText(SOMETHING)).toBeTruthy();
      expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
      await fireEvent.press(button('Zamknij'));
      await waitFor(() => expect(screen.queryByText(TITLE.update)).toBeNull());
      await act(async () => router.back());
      await waitFor(() => expect(app.getPathname()).toBe('/'));
    });

    it('does not ask about an empty new card added during the wait', async () => {
      const slow = await leaveWhileSaving();
      await fireEvent.press(button('Dodaj osobę'));
      await act(async () => slow.release());
      await waitFor(() => expect(app.getPathname()).toBe('/'));
      expect(screen.queryByText('Odrzucić nową osobę?')).toBeNull();
    });

    it('"Zostań" cancels the waiting leave: no second question when the save completes, and a new back asks again', async () => {
      const slow = await leaveWhileSaving();
      await fillNewCard('Ewa');
      await act(async () => router.back());
      await fireEvent.press(await screen.findByRole('button', { name: 'Zostań' }));
      await waitFor(() => expect(screen.queryByText('Odrzucić nową osobę?')).toBeNull());
      await act(async () => slow.release());
      expect(await cardOf(kasiaId).findByRole('button', { name: 'Edytuj imię, Kasia B.' })).toBeTruthy();
      await act(async () => {});
      await act(async () => {});
      expect(screen.queryByText('Odrzucić nową osobę?')).toBeNull();
      expect(app.getPathname()).toBe(`/trips/${tripId}/friends`);
      expect(newCard().getByText('Ewa')).toBeTruthy();
      expect(newCard().getByTestId('interest-pill-museums')).toBeTruthy();

      await act(async () => router.back());
      await fireEvent.press(await screen.findByRole('button', { name: 'Odrzuć' }));
      await waitFor(() => expect(app.getPathname()).toBe('/'));
      expect(spies.addMember).not.toHaveBeenCalled();
    });
  });

  describe('a name committed after the leave already started saving it', () => {
    it('saves that name once', async () => {
      const slow = slowFirstUpdate();
      await setup(slow.patch);
      await openFriends();
      await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia' }));
      await typeName(cardOf(kasiaId), 'Znajomy 1', 'Kasia B.');
      // iOS can still send blur to a field that was disabled meanwhile (RNTL would skip it), so call the handler itself.
      const blur = cardOf(kasiaId).getByLabelText('Znajomy 1').props.onBlur as () => void;
      await act(async () => router.back()); // the leave pass starts the save
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
      await act(async () => blur()); // the field is left after that
      await act(async () => slow.release());
      await waitFor(() => expect(app.getPathname()).toBe('/'));
      expect(spies.updateMember).toHaveBeenCalledTimes(1);
    });

    it('still saves a later rename, also back to the original name', async () => {
      const slow = slowFirstUpdate();
      await setup(slow.patch);
      await openFriends();
      await renameKasia(); // the save of "Kasia B." is running
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(1));
      await act(async () => slow.release());
      await cardOf(kasiaId).findByRole('button', { name: 'Edytuj imię, Kasia B.' });
      await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia B.' }));
      await typeName(cardOf(kasiaId), 'Znajomy 1', 'Kasia C.');
      await leaveName(cardOf(kasiaId), 'Znajomy 1');
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(2));
      expect(spies.updateMember.mock.calls[1][0]).toEqual({ id: kasiaId, tripId, displayName: 'Kasia C.' });
      await cardOf(kasiaId).findByRole('button', { name: 'Edytuj imię, Kasia C.' });
      await fireEvent.press(cardOf(kasiaId).getByRole('button', { name: 'Edytuj imię, Kasia C.' }));
      await typeName(cardOf(kasiaId), 'Znajomy 1', 'Kasia');
      await leaveName(cardOf(kasiaId), 'Znajomy 1');
      await waitFor(() => expect(spies.updateMember).toHaveBeenCalledTimes(3));
      expect(spies.updateMember.mock.calls[2][0]).toEqual({ id: kasiaId, tripId, displayName: 'Kasia' });
    });
  });
});
