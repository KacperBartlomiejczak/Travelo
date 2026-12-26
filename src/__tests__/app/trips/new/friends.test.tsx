import * as Reanimated from 'react-native-reanimated';
import { useFonts } from 'expo-font';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Pressable, ScrollView, Text } from 'react-native';

import DrawerLayout from '@/app/(drawer)/_layout';
import TabsLayout from '@/app/(drawer)/(tabs)/_layout';
import HomeScreen from '@/app/(drawer)/(tabs)/index';
import RootLayout from '@/app/_layout';
import BudgetStep from '@/app/trips/new/budget';
import FriendsStep from '@/app/trips/new/friends';
import NewTripLayout from '@/app/trips/new/_layout';
import SummaryStep from '@/app/trips/new/summary';
import { emptyFriend, emptySegment, withCompanionCount, withFoundFriend, type FriendDraft, type TripDraft } from '@/features/trip-create/draft';
import { useTripDraft } from '@/features/trip-create/TripDraftContext';
import { useGoToNextStep } from '@/features/trip-create/WizardScreen';
import { FriendCodeLimitError, ServerUnreachableError } from '@/data/errors';
import { createInMemoryProfileRepository, type ProfileRepository } from '@/data/profile-repository';
import i18n from '@/i18n';
import { setNetwork } from '@/test/mock-network';
import { repositoryWithProfile, setAppProfileRepository } from '@/test/fake-profile-repository';

// Home's weather card never calls the Edge Function in these tests.
jest.mock('@/data/app-weather', () => ({ fetchAppWeather: jest.fn(() => new Promise(() => {})) }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: jest.fn() }));
jest.mocked(useFonts).mockReturnValue([true, null]);


// The first render of a Modal loads react-native's lazy modules and is slow, and this screen mounts three of them.
jest.setTimeout(30_000);

// What the draft holds for the friends, as the tests read it.
function FriendsWithProbe() {
  const { draft } = useTripDraft();
  return (
    <>
      <FriendsStep />
      <Text testID="draft-friends">
        {JSON.stringify(draft.friends.map(({ displayName, interests, friendCode }) => ({ displayName, interests, friendCode })))}
      </Text>
    </>
  );
}

const draftFriends = () => JSON.parse(String(screen.getByTestId('draft-friends').props.children));

const OLA = { username: 'ola_b', interests: ['museums' as const, 'beaches' as const] };
const TOMEK = { username: 'tomek', interests: ['cycling' as const] };
const OLA_CODE = '5ZMRX8';
const TOMEK_CODE = 'K7PQ2D';
const LIMIT_TEXT = 'Dzisiejszy limit wyszukiwania kodów został wykorzystany. Zamknij to okno i wpisz imię albo spróbuj jutro.';

// The accounts the friend codes belong to; call before the app is rendered. Returns the lookup spy and the user's own code.
async function setUpAccounts(override?: (base: ProfileRepository) => Partial<ProfileRepository>) {
  const base = await repositoryWithProfile(
    createInMemoryProfileRepository({ friendAccounts: { [OLA_CODE]: OLA, [TOMEK_CODE]: TOMEK } }),
  );
  const findByFriendCode = jest.fn((code: string) => base.findByFriendCode(code));
  setAppProfileRepository({ ...base, findByFriendCode, ...override?.(base) });
  const ownCode = (await base.myProfile())?.profile.friendCode ?? '';
  return { findByFriendCode, ownCode };
}

// Valid flights (as in budget.test.tsx): the budget step sends a draft without them back to step 1.
const withFlights = (draft: TripDraft): TripDraft => ({
  ...draft,
  outbound: [{ ...emptySegment(), fromIata: 'WAW', departTz: 'Europe/Warsaw', toIata: 'BKK', arriveTz: 'Asia/Bangkok', departAt: '2026-11-02T22:00', arriveAt: '2026-11-03T14:00' }],
  return: [{ ...emptySegment(), fromIata: 'BKK', departTz: 'Asia/Bangkok', toIata: 'WAW', arriveTz: 'Europe/Warsaw', departAt: '2026-11-15T18:00', arriveAt: '2026-11-15T23:00' }],
});

const person = (displayName: string, interests: FriendDraft['interests'] = []): FriendDraft => ({ ...emptyFriend(), displayName, interests });

// The friends the stand-in for step 1 puts in the draft, by the label of its button.
const SEEDS: Record<string, FriendDraft[]> = {
  'test: two friends': [emptyFriend(), emptyFriend()],
  'test: two complete friends': [person('Kasia', ['beaches']), person('Ola', ['museums'])],
  'test: the second friend has no interests': [person('Kasia', ['beaches']), person('Ola')],
  'test: the second friend has no name': [person('Kasia', ['beaches']), person('', ['museums'])],
  'test: the first friend has a name that is too long': [person('a'.repeat(41), ['beaches']), person('Ola', ['museums'])],
  'test: the first friend is linked': [withFoundFriend(emptyFriend(), OLA_CODE, OLA), emptyFriend()],
  'test: the same linked friend twice': [withFoundFriend(emptyFriend(), OLA_CODE, OLA), withFoundFriend(emptyFriend(), OLA_CODE, OLA)],
};

// Stand-in for step 1 (tested in flights.test.tsx): fills the flights, sets the companions and moves on.
function FlightsWithCompanions() {
  const { setDraft } = useTripDraft();
  const goNext = useGoToNextStep('flights');
  return (
    <>
      {Object.entries(SEEDS).map(([label, friends]) => (
        <Pressable key={label} onPress={() => setDraft((draft) => ({ ...withCompanionCount(withFlights(draft), 2), friends }))}>
          <Text>{label}</Text>
        </Pressable>
      ))}
      <Pressable onPress={goNext}>
        <Text>test: next</Text>
      </Pressable>
    </>
  );
}

async function openFriends(setUp = 'test: two friends') {
  const rendered = await renderRouter(
    {
      _layout: RootLayout,
      '(drawer)/_layout': DrawerLayout,
      '(drawer)/(tabs)/_layout': TabsLayout,
      '(drawer)/(tabs)/index': HomeScreen,
      'trips/new/_layout': NewTripLayout,
      'trips/new/index': FlightsWithCompanions,
      'trips/new/friends': FriendsWithProbe,
      'trips/new/budget': BudgetStep,
      'trips/new/summary': SummaryStep,
    },
    { initialUrl: '/' },
  );
  await fireEvent.press(await screen.findByText('Utwórz podróż'));
  await fireEvent.press(screen.getByText(setUp));
  await fireEvent.press(screen.getByText('test: next'));
  return { getPathname: () => rendered.getPathname() };
}

const friend = (number: number) => within(screen.getByTestId(`friend-${number}`));
const nameField = (number: number) => friend(number).getByLabelText(`Znajomy ${number}`);
const typeName = (number: number, text: string) => fireEvent.changeText(nameField(number), text);
const leaveName = (number: number) => fireEvent(nameField(number), 'blur');
const openInterests = (number: number) => fireEvent.press(friend(number).getByRole('button', { name: /Dodaj (zainteresowania|więcej)/ }));
const openCode = (number: number) => fireEvent.press(friend(number).getByRole('button', { name: /Ma Travelo\? Użyj kodu/ }));
const codeField = () => screen.getByLabelText('Kod znajomego');
const typeCode = (text: string) => fireEvent.changeText(codeField(), text);
const addFriendButton = () => screen.getByRole('button', { name: 'Dodaj znajomego' });
// Both sheets can be on screen for a moment while one slides out; the one that was opened last is the last.
const closeSheet = async () => fireEvent.press((await screen.findAllByRole('button', { name: 'Zamknij' })).at(-1)!);
const next = () => fireEvent.press(screen.getByText('Dalej'));

async function pickInterests(number: number, ...labels: string[]) {
  await openInterests(number);
  for (const label of labels) await fireEvent.press(await screen.findByRole('checkbox', { name: label }));
  await fireEvent.press(screen.getByRole('button', { name: /^Gotowe/ }));
}

// The way a person fills a card: a name, then leaving the field, then the interests.
async function fillCard(number: number, name: string, ...interests: string[]) {
  await typeName(number, name);
  await leaveName(number);
  if (interests.length > 0) await pickInterests(number, ...interests);
}

// A friend found by the code, through the real sheet and the lookup.
async function linkByCode(number: number, code: string, username: string) {
  await openCode(number);
  await typeCode(code);
  await screen.findByText(`Znaleziono: ${username}`);
  await fireEvent.press(addFriendButton());
}

const MISSING_TITLE = 'Czegoś jeszcze brakuje';
// The text of the full-screen error, as lines (the test renderer would collapse the line breaks in a text query).
const missingMessage = () => String(screen.getByText(/: brakuje/).props.children);
const missingLines = () => missingMessage().split('\n').filter((line) => line.includes(': brakuje'));

beforeEach(async () => {
  setNetwork({ isConnected: true, isInternetReachable: true });
  await i18n.changeLanguage('pl');
});

describe('Friends step', () => {
  it('shows one card per companion, each with a single name field and a code row (D10, D32)', async () => {
    const app = await openFriends();
    expect(app.getPathname()).toBe('/trips/new/friends');
    expect(screen.getByRole('header', { name: 'Kto leci z Tobą?' })).toBeTruthy();
    expect(screen.getByText('Wpisz imiona i zaznacz, co kto lubi. Plan dnia to uwzględni.')).toBeTruthy();
    expect(screen.queryByText(/wystarczą|first names/i)).toBeNull();
    expect(screen.getByLabelText('Znajomy 1')).toBeTruthy();
    expect(screen.getByLabelText('Znajomy 2')).toBeTruthy();
    expect(screen.queryByLabelText('Znajomy 3')).toBeNull();
    for (const number of [1, 2]) {
      expect(friend(number).getAllByPlaceholderText('Imię')).toHaveLength(1);
      expect(friend(number).getByText('Ma Travelo? Użyj kodu')).toBeTruthy();
    }
  });

  it('animates cards added or removed by the companion count, but not on the first render (M6, P13)', async () => {
    const layoutConfig = jest.spyOn(Reanimated, 'LayoutAnimationConfig');
    layoutConfig.mockClear(); // a spy from an earlier test is reused, with its calls
    await openFriends();
    const row = screen.getByTestId('friend-row-1');
    expect(row.props.entering).toEqual(expect.any(Function));
    expect(row.props.exiting).toEqual(expect.any(Function));
    expect(row.props.layout).toBeDefined();
    expect(within(row).getByTestId('friend-1')).toBeTruthy();
    expect(layoutConfig.mock.calls[0][0]).toEqual(expect.objectContaining({ skipEntering: true }));
  });

  it('the pill appears once there is a name, a card with a name that was left shows the summary', async () => {
    await openFriends();
    expect(friend(1).queryByText('+ Dodaj zainteresowania')).toBeNull();
    await typeName(1, 'Kasia');
    expect(friend(1).getByText('+ Dodaj zainteresowania')).toBeTruthy();
    await leaveName(1);
    expect(friend(1).getByRole('button', { name: /Edytuj imię.*Kasia/ })).toBeTruthy();
    expect(friend(2).getByLabelText('Znajomy 2')).toBeTruthy();
  });

  describe('interests sheet', () => {
    it('opens for the friend whose card was tapped, by name', async () => {
      await openFriends('test: two complete friends');
      await openInterests(2);
      expect(await screen.findByRole('header', { name: 'Co lubi Ola?' })).toBeTruthy();
      expect(screen.getByRole('checkbox', { name: 'Muzea' })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Plaże' })).not.toBeChecked();
    });

    it('changes the draft live, per friend, and a pill on the card follows', async () => {
      await openFriends();
      await typeName(1, 'Kasia');
      await leaveName(1);
      await openInterests(1);
      await fireEvent.press(await screen.findByRole('checkbox', { name: 'Plaże' }));
      expect(draftFriends()[0].interests).toEqual(['beaches']);
      expect(draftFriends()[1].interests).toEqual([]);
      await fireEvent.press(screen.getByRole('checkbox', { name: 'Muzea' }));
      expect(draftFriends()[0].interests).toEqual(['beaches', 'museums']);
      await fireEvent.press(screen.getByRole('checkbox', { name: 'Plaże' }));
      expect(draftFriends()[0].interests).toEqual(['museums']);
      await fireEvent.press(screen.getByRole('button', { name: /^Gotowe \(1\)/ }));
      expect(friend(1).getByText('Muzea')).toBeTruthy();
      expect(friend(1).queryByText('Plaże')).toBeNull();
    });

    it('closing with X keeps what was chosen, as in the prototype', async () => {
      await openFriends();
      await typeName(1, 'Kasia');
      await leaveName(1);
      await openInterests(1);
      await fireEvent.press(await screen.findByRole('checkbox', { name: 'Plaże' }));
      await closeSheet();
      expect(draftFriends()[0].interests).toEqual(['beaches']);
      await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Plaże' })).toBeNull());
      expect(friend(1).getByText('Plaże')).toBeTruthy();
    });

    it('"+ Dodaj więcej" adds to what is already chosen', async () => {
      await openFriends('test: two complete friends');
      await pickInterests(1, 'Muzea');
      expect(draftFriends()[0].interests).toEqual(['beaches', 'museums']);
      expect(friend(1).getByText('Plaże')).toBeTruthy();
      expect(friend(1).getByText('Muzea')).toBeTruthy();
    });

    it('shows the 17 interests in the 6 groups (D11)', async () => {
      await openFriends();
      await typeName(1, 'Kasia');
      await leaveName(1);
      await openInterests(1);
      for (const group of ['Zabawa', 'Natura', 'Kultura', 'Jedzenie', 'Aktywnie', 'Relaks i inne']) {
        expect(await screen.findByText(group)).toBeTruthy();
      }
      expect(screen.getAllByRole('checkbox')).toHaveLength(17);
    });
  });

  it('limits names to the schema length, with the limit in the message', async () => {
    const app = await openFriends('test: the first friend has a name that is too long');
    await next();
    expect(app.getPathname()).toBe('/trips/new/friends');
    // An invalid name takes the card back to entry, where the field and the error are.
    expect(friend(1).getByText('Imię może mieć do 40 znaków')).toBeTruthy();
    expect(nameField(1).props.value).toBe('a'.repeat(41));
  });

  it('a problem that is not a missing name or interests keeps "Dalej" here with the field error, scrolls to it and announces it, without the full-screen error', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const scrollTo = jest.mocked(ScrollView.prototype.scrollTo);
    scrollTo.mockClear();
    await openFriends('test: the first friend has a name that is too long');
    await fireEvent(screen.getByTestId('friend-1'), 'layout', { nativeEvent: { layout: { x: 0, y: 300, width: 335, height: 200 } } });
    await next();
    expect(screen.queryByRole('header', { name: MISSING_TITLE })).toBeNull();
    expect(announce).toHaveBeenCalledWith('Popraw zaznaczone pola');
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 300 - 16, animated: true });
    announce.mockRestore();
  });

  it('shows the schema error for the same friend twice on the second card, if it ever reaches the form', async () => {
    await setUpAccounts();
    const app = await openFriends('test: the same linked friend twice');
    await next();
    expect(app.getPathname()).toBe('/trips/new/friends');
    expect(friend(2).getByText('Ten znajomy jest już dodany.')).toBeTruthy();
    expect(friend(1).queryByText('Ten znajomy jest już dodany.')).toBeNull();
  });

  describe('"Dalej" with something missing (D2, Z4)', () => {
    it('is always enabled, even with every card empty', async () => {
      await openFriends();
      expect(screen.getByRole('button', { name: 'Dalej' })).toBeEnabled();
    });

    it('does not move on, and opens a full-screen error that names each person and what they lack', async () => {
      const app = await openFriends();
      await fillCard(1, 'Kasia', 'Plaże');
      await next();
      expect(app.getPathname()).toBe('/trips/new/friends');
      expect(await screen.findByRole('header', { name: MISSING_TITLE })).toBeTruthy();
      // Kasia is complete and is not mentioned; the second card has neither a name nor interests, so one line says both.
      expect(missingLines()).toEqual(['Znajomy 2: brakuje imienia i zainteresowań']);
      expect(screen.getByRole('button', { name: 'Uzupełnij' })).toBeTruthy();
    });

    it.each([
      ['a person with a name lacks only interests: by their name', 'test: the second friend has no interests', 'Ola: brakuje zainteresowań'],
      ['a person with interests lacks only a name: "Znajomy 2"', 'test: the second friend has no name', 'Znajomy 2: brakuje imienia'],
    ])('%s', async (_label, seed, line) => {
      await openFriends(seed);
      await next();
      expect(await screen.findByRole('header', { name: MISSING_TITLE })).toBeTruthy();
      expect(missingLines()).toEqual([line]);
      // Why interests are needed is said only when somebody lacks them.
      expect(missingMessage().includes('Zainteresowania są potrzebne')).toBe(line.includes('zainteresowań'));
    });

    it('gives one line per person and says once why interests are needed', async () => {
      await openFriends();
      await next();
      await screen.findByRole('header', { name: MISSING_TITLE });
      expect(missingLines()).toEqual(['Znajomy 1: brakuje imienia i zainteresowań', 'Znajomy 2: brakuje imienia i zainteresowań']);
      // Why interests are needed is said once, for everybody.
      expect(missingMessage().match(/Zainteresowania są potrzebne, żeby plan dnia pasował do każdej osoby\./g)).toHaveLength(1);
    });

    it('is announced by the modal once, and not a second time by the screen', async () => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      await openFriends();
      announce.mockClear();
      await next();
      await screen.findByRole('header', { name: MISSING_TITLE });
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith(expect.stringMatching(/^Czegoś jeszcze brakuje\. /));
      expect(announce).not.toHaveBeenCalledWith('Popraw zaznaczone pola');
      announce.mockRestore();
    });

    it('"Uzupełnij" closes it and scrolls to the first card that lacks something, with a gap', async () => {
      const scrollTo = jest.mocked(ScrollView.prototype.scrollTo);
      await openFriends('test: the second friend has no interests');
      await fireEvent(screen.getByTestId('friend-2'), 'layout', { nativeEvent: { layout: { x: 0, y: 700, width: 335, height: 900 } } });
      scrollTo.mockClear();
      await next();
      await screen.findByRole('header', { name: MISSING_TITLE });
      expect(scrollTo).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole('button', { name: 'Uzupełnij' }));
      expect(screen.queryByRole('header', { name: MISSING_TITLE })).toBeNull();
      expect(scrollTo).toHaveBeenLastCalledWith({ y: 700 - 16, animated: true });
    });

    it('leaves inline errors on the cards after "Uzupełnij", which clear as each one is fixed', async () => {
      const app = await openFriends();
      await fillCard(1, 'Kasia');
      await next();
      await screen.findByRole('header', { name: MISSING_TITLE });
      await fireEvent.press(screen.getByRole('button', { name: 'Uzupełnij' }));
      // Card 1 has a name and no interests; card 2 has neither.
      expect(friend(1).getByText('Wybierz co najmniej jedno.')).toBeTruthy();
      expect(friend(2).getByText('Wpisz imię')).toBeTruthy();
      await typeName(2, 'Ola');
      expect(friend(2).queryByText('Wpisz imię')).toBeNull();
      await leaveName(2);
      expect(friend(2).getByText('Wybierz co najmniej jedno.')).toBeTruthy();
      await pickInterests(1, 'Plaże');
      expect(friend(1).queryByText('Wybierz co najmniej jedno.')).toBeNull();
      await pickInterests(2, 'Muzea');
      expect(friend(2).queryByText('Wybierz co najmniej jedno.')).toBeNull();
      await next();
      expect(app.getPathname()).toBe('/trips/new/budget');
    });

    it('does not show any error before "Dalej" was pressed', async () => {
      await openFriends('test: the second friend has no interests');
      expect(screen.queryByText('Wybierz co najmniej jedno.')).toBeNull();
      expect(screen.queryByRole('header', { name: MISSING_TITLE })).toBeNull();
    });

    it('speaks English', async () => {
      const app = await openFriends();
      // The stand-in for step 1 and Home are found in Polish; the language changes on the friends step.
      await act(async () => void (await i18n.changeLanguage('en')));
      await fireEvent.press(screen.getByText('Next'));
      expect(app.getPathname()).toBe('/trips/new/friends');
      expect(await screen.findByRole('header', { name: "Something's still missing" })).toBeTruthy();
      expect(screen.getByText(/Friend 1: name and interests are missing/)).toBeTruthy();
      expect(screen.getByText(/Interests are needed so the day plan fits every person/)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Fill in' })).toBeTruthy();
    });
  });

  it('moves on to the budget when every friend has a name and interests', async () => {
    const app = await openFriends();
    await fillCard(1, 'Kasia', 'Plaże');
    await fillCard(2, 'Ola', 'Muzea');
    await next();
    expect(app.getPathname()).toBe('/trips/new/budget');
    expect(screen.queryByRole('header', { name: MISSING_TITLE })).toBeNull();
  });

  it('works as before without a code: nothing is asked of the server', async () => {
    const { findByFriendCode } = await setUpAccounts();
    const app = await openFriends('test: two complete friends');
    await next();
    expect(app.getPathname()).toBe('/trips/new/budget');
    expect(findByFriendCode).not.toHaveBeenCalled();
  });

  describe('adding a friend by code (friend-invite, friends-edit reference 3-code.png)', () => {
    it('opens the code sheet from the row at the bottom of a card', async () => {
      await setUpAccounts();
      await openFriends();
      await openCode(1);
      expect(await screen.findByRole('header', { name: 'Dodaj przez kod znajomego' })).toBeTruthy();
      expect(codeField().props.value).toBe('');
    });

    it('a found code makes that card linked: name, interests and code, which cannot be edited (Z1)', async () => {
      await setUpAccounts();
      await openFriends();
      await linkByCode(1, '5zmrx8', 'ola_b');
      await waitFor(() => expect(screen.queryByLabelText('Kod znajomego')).toBeNull());
      expect(friend(1).getByText('ola_b')).toBeTruthy();
      expect(friend(1).getByText('Używa Travelo')).toBeTruthy();
      expect(friend(1).getByText('Muzea')).toBeTruthy();
      expect(friend(1).getByText('Plaże')).toBeTruthy();
      expect(friend(1).queryByLabelText('Znajomy 1')).toBeNull();
      expect(friend(1).queryByRole('button', { name: /Edytuj imię|Dodaj więcej|Dodaj zainteresowania/ })).toBeNull();
      expect(draftFriends()[0]).toEqual({ displayName: 'ola_b', interests: ['museums', 'beaches'], friendCode: OLA_CODE });
      // The other card is untouched.
      expect(draftFriends()[1]).toEqual({ displayName: '', interests: [], friendCode: null });
      expect(friend(2).getByLabelText('Znajomy 2').props.value).toBe('');
    });

    it('checks the code once, right after the 6th character', async () => {
      const { findByFriendCode } = await setUpAccounts();
      await openFriends();
      await openCode(1);
      await typeCode('k7pq2');
      expect(findByFriendCode).not.toHaveBeenCalled();
      await typeCode('k7pq2d');
      await screen.findByText('Znaleziono: tomek');
      expect(findByFriendCode).toHaveBeenCalledTimes(1);
      expect(findByFriendCode).toHaveBeenCalledWith('K7PQ2D');
    });

    it('overwrites a name typed before the code was found', async () => {
      await setUpAccounts();
      await openFriends();
      await typeName(1, 'Aleksandra');
      await linkByCode(1, OLA_CODE, 'ola_b');
      await waitFor(() => expect(draftFriends()[0].displayName).toBe('ola_b'));
      expect(draftFriends()[0].interests).toEqual(['museums', 'beaches']);
    });

    it('opening the sheet and closing it without a friend changes nothing on the card (D9)', async () => {
      await setUpAccounts();
      await openFriends();
      await typeName(1, 'Kasia');
      await openCode(1);
      await typeCode('ABCDEF');
      await screen.findByText('Nie ma użytkownika z tym kodem.');
      expect(addFriendButton()).toBeDisabled();
      await closeSheet();
      expect(draftFriends()[0]).toEqual({ displayName: 'Kasia', interests: [], friendCode: null });
      expect(nameField(1).props.value).toBe('Kasia');
    });

    it('says it is the own code, without asking the server, and adds nothing (D7)', async () => {
      const { findByFriendCode, ownCode } = await setUpAccounts();
      await openFriends();
      await openCode(1);
      await typeCode(ownCode.toLowerCase());
      expect(await screen.findByText('To Twój kod.')).toBeTruthy();
      expect(addFriendButton()).toBeDisabled();
      expect(findByFriendCode).not.toHaveBeenCalled();
      expect(draftFriends()[0].friendCode).toBeNull();
    });

    it('says the friend is already added when another card has the code, without asking again', async () => {
      const { findByFriendCode } = await setUpAccounts();
      await openFriends();
      await linkByCode(1, OLA_CODE, 'ola_b');
      await waitFor(() => expect(screen.queryByLabelText('Kod znajomego')).toBeNull());
      await openCode(2);
      await typeCode(OLA_CODE);
      expect(await screen.findByText('Ten znajomy jest już dodany.')).toBeTruthy();
      expect(addFriendButton()).toBeDisabled();
      expect(findByFriendCode).toHaveBeenCalledTimes(1);
      expect(draftFriends()[1].friendCode).toBeNull();
    });

    it('says there is no such user when nobody has the code, and for look-alike letters without asking the server', async () => {
      const { findByFriendCode } = await setUpAccounts();
      await openFriends();
      await openCode(1);
      await typeCode('ABCDE0');
      expect(await screen.findByText('Nie ma użytkownika z tym kodem.')).toBeTruthy();
      expect(findByFriendCode).not.toHaveBeenCalled();
      await typeCode('ABCDEF');
      expect(await screen.findByText('Nie ma użytkownika z tym kodem.')).toBeTruthy();
      await waitFor(() => expect(findByFriendCode).toHaveBeenCalledTimes(1));
      expect(addFriendButton()).toBeDisabled();
    });

    it('asks to connect when the server cannot be reached, and checks again after the code is edited', async () => {
      const calls: string[] = [];
      await setUpAccounts((base) => ({
        findByFriendCode: async (text) => {
          calls.push(text);
          if (calls.length === 1) throw new ServerUnreachableError('offline');
          return base.findByFriendCode(text);
        },
      }));
      await openFriends();
      await openCode(1);
      await typeCode(OLA_CODE);
      expect(await screen.findByText('Połącz się z internetem, żeby sprawdzić kod.')).toBeTruthy();
      await typeCode('5ZMRX');
      await typeCode(OLA_CODE);
      expect(await screen.findByText('Znaleziono: ola_b')).toBeTruthy();
      expect(calls).toEqual([OLA_CODE, OLA_CODE]);
    });

    it('says the check failed for any other error, and checks again after the code is edited', async () => {
      const calls: string[] = [];
      await setUpAccounts((base) => ({
        findByFriendCode: async (text) => {
          calls.push(text);
          if (calls.length === 1) throw new Error('boom');
          return base.findByFriendCode(text);
        },
      }));
      await openFriends();
      await openCode(1);
      await typeCode(OLA_CODE);
      expect(await screen.findByText('Nie udało się sprawdzić kodu. Spróbuj ponownie.')).toBeTruthy();
      await typeCode('5ZMRX');
      await typeCode(OLA_CODE);
      expect(await screen.findByText('Znaleziono: ola_b')).toBeTruthy();
      expect(calls).toHaveLength(2);
    });

    it('says the daily limit is used up as an alert, adds nothing, and the friend can then be added by name (D13)', async () => {
      await setUpAccounts(() => ({
        findByFriendCode: async () => {
          throw new FriendCodeLimitError('limit');
        },
      }));
      const app = await openFriends();
      await openCode(1);
      await typeCode(OLA_CODE);
      const message = await screen.findByText(LIMIT_TEXT);
      expect(message.props.accessibilityRole).toBe('alert');
      expect(screen.queryByText('Nie udało się sprawdzić kodu. Spróbuj ponownie.')).toBeNull();
      expect(addFriendButton()).toBeDisabled();
      await closeSheet();
      await waitFor(() => expect(screen.queryByLabelText('Kod znajomego')).toBeNull());
      // Nothing was added, the card is still free for a name.
      expect(draftFriends()[0].friendCode).toBeNull();
      await fillCard(1, 'Kasia', 'Plaże');
      await fillCard(2, 'Ola', 'Muzea');
      await next();
      expect(app.getPathname()).toBe('/trips/new/budget');
    });

    it('offline: the sheet says to connect and its field is off; the card still works by name; back online the field is on (D5)', async () => {
      setNetwork({ isConnected: false, isInternetReachable: false });
      const { findByFriendCode } = await setUpAccounts();
      const app = await openFriends();
      await openCode(1);
      expect(codeField().props.editable).toBe(false);
      expect(screen.getByText('Połącz się z internetem, żeby sprawdzić kod.')).toBeTruthy();
      expect(addFriendButton()).toBeDisabled();
      await closeSheet();
      await waitFor(() => expect(screen.queryByLabelText('Kod znajomego')).toBeNull());
      await fillCard(1, 'Kasia', 'Plaże');
      await fillCard(2, 'Ola', 'Muzea');
      expect(findByFriendCode).not.toHaveBeenCalled();
      await next();
      expect(app.getPathname()).toBe('/trips/new/budget');
    });

    it('back online the code field of the sheet is on again', async () => {
      setNetwork({ isConnected: false, isInternetReachable: false });
      await setUpAccounts();
      await openFriends();
      await openCode(1);
      expect(codeField().props.editable).toBe(false);
      await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
      expect(codeField().props.editable).not.toBe(false);
      expect(screen.queryByText('Połącz się z internetem, żeby sprawdzić kod.')).toBeNull();
    });

    it('moves on with linked friends, whose names come from their accounts (D13)', async () => {
      await setUpAccounts();
      const app = await openFriends();
      await linkByCode(1, OLA_CODE, 'ola_b');
      await waitFor(() => expect(screen.queryByLabelText('Kod znajomego')).toBeNull());
      await linkByCode(2, TOMEK_CODE, 'tomek');
      await waitFor(() => expect(draftFriends()[1].friendCode).toBe(TOMEK_CODE));
      await next();
      expect(app.getPathname()).toBe('/trips/new/budget');
    });

    it('a quick second tap on "Dodaj znajomego" does not add anything twice or link the next card', async () => {
      await setUpAccounts();
      await openFriends();
      await openCode(1);
      await typeCode(OLA_CODE);
      await screen.findByText('Znaleziono: ola_b');
      const add = addFriendButton();
      await fireEvent.press(add);
      await fireEvent.press(add);
      expect(draftFriends()[0]).toEqual({ displayName: 'ola_b', interests: ['museums', 'beaches'], friendCode: OLA_CODE });
      expect(draftFriends()[1]).toEqual({ displayName: '', interests: [], friendCode: null });
    });
  });

  describe('"Odłącz" (unlinking a friend added by code)', () => {
    const unlink = () => fireEvent.press(friend(1).getByRole('button', { name: /Odłącz/ }));

    it('gives back an empty card in the same place, with the companion count unchanged', async () => {
      await openFriends('test: the first friend is linked');
      expect(friend(1).getByText('Używa Travelo')).toBeTruthy();
      await unlink();
      expect(draftFriends()).toEqual([
        { displayName: '', interests: [], friendCode: null },
        { displayName: '', interests: [], friendCode: null },
      ]);
      expect(nameField(1).props.value).toBe('');
      expect(friend(1).getByText('Ma Travelo? Użyj kodu')).toBeTruthy();
      expect(screen.getByTestId('friend-row-1')).toBeTruthy();
      expect(screen.getByTestId('friend-row-2')).toBeTruthy();
      expect(screen.queryByTestId('friend-row-3')).toBeNull();
    });

    it('says so in a snackbar, and "Cofnij" restores exactly that friend at that index', async () => {
      await openFriends('test: the first friend is linked');
      await unlink();
      expect(await screen.findByText('Odłączono ola_b.')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Cofnij' }));
      expect(draftFriends()).toEqual([
        { displayName: 'ola_b', interests: ['museums', 'beaches'], friendCode: OLA_CODE },
        { displayName: '', interests: [], friendCode: null },
      ]);
      expect(friend(1).getByText('Używa Travelo')).toBeTruthy();
    });

    // The rule: undo puts the friend back only into a card that is still empty (no name, no interests, no code) and only
    // while the code is on no other card; otherwise it does nothing. Removing a card is impossible on this screen: the
    // companion count is set on step 1, and leaving this screen takes the snackbar with it.
    it('undo does nothing when the card was filled in by hand in the meantime', async () => {
      await openFriends('test: the first friend is linked');
      await unlink();
      await screen.findByText('Odłączono ola_b.');
      await typeName(1, 'Kasia');
      await fireEvent.press(screen.getByRole('button', { name: 'Cofnij' }));
      expect(draftFriends()[0]).toEqual({ displayName: 'Kasia', interests: [], friendCode: null });
    });

    it('undo does nothing when the same friend was added to another card in the meantime', async () => {
      await setUpAccounts();
      await openFriends('test: the first friend is linked');
      await unlink();
      await screen.findByText('Odłączono ola_b.');
      await linkByCode(2, OLA_CODE, 'ola_b');
      await waitFor(() => expect(draftFriends()[1].friendCode).toBe(OLA_CODE));
      await fireEvent.press(screen.getByRole('button', { name: 'Cofnij' }));
      expect(draftFriends()[0]).toEqual({ displayName: '', interests: [], friendCode: null });
      expect(draftFriends()[1].friendCode).toBe(OLA_CODE);
    });

    it('lets the same friend be added to another card right away: the code is no longer taken (D9)', async () => {
      await setUpAccounts();
      await openFriends('test: the first friend is linked');
      await unlink();
      await linkByCode(2, OLA_CODE, 'ola_b');
      await waitFor(() => expect(draftFriends()[1].friendCode).toBe(OLA_CODE));
      expect(screen.queryByText('Ten znajomy jest już dodany.')).toBeNull();
    });
  });

  it('reads in English', async () => {
    await setUpAccounts();
    await openFriends('test: the first friend is linked');
    await act(async () => void (await i18n.changeLanguage('en')));
    expect(screen.getByText('Add names and pick what each person likes. The day plan will take it into account.')).toBeTruthy();
    expect(friend(1).getByText('Uses Travelo')).toBeTruthy();
    expect(friend(1).getByRole('button', { name: /Unlink/ })).toBeTruthy();
    expect(friend(2).getByLabelText('Friend 2').props.placeholder).toBe('Name');
    expect(friend(2).getByText('Has Travelo? Use their code')).toBeTruthy();
    await fireEvent.press(friend(2).getByRole('button', { name: /Has Travelo\? Use their code/ }));
    expect(await screen.findByRole('header', { name: 'Add with a friend code' })).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Friend code'), TOMEK_CODE);
    expect(await screen.findByText('Found: tomek')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add friend' }));
    await waitFor(() => expect(draftFriends()[1].friendCode).toBe(TOMEK_CODE));
    await fireEvent.press(friend(1).getByRole('button', { name: /Unlink/ }));
    expect(await screen.findByText('ola_b unlinked.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
  });
});
