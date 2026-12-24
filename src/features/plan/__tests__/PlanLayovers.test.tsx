import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';

import { PlanResult } from '@/features/plan/PlanResult';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import i18n from '@/i18n';
import { tokens } from '@/theme/tokens';
import type { PlanPersonView } from '@/lib/plan-people-view';
import type { PlaceDetails, PlanPersonRef, StoredLayover, TripPlan } from '@/schemas';

const mockWithDelay = jest.fn((_delayMs: number, animation: number) => animation);
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withDelay: (delayMs: number, animation: number) => mockWithDelay(delayMs, animation),
}));
jest.mock('@/hooks/useReduceMotion');

const TRIP_ID = '11111111-1111-4111-8111-111111111111';
const item = (placeId: string, reason = 'Warto zobaczyć') => ({ placeId, slot: 'morning' as const, reason, forPeople: ['owner' as const] });
const stop = (placeId: string, reason = 'Blisko lotniska') => ({ placeId, reason, forPeople: ['owner' as const] });
// 14:30Z-20:10Z is 22:30 on 20 Nov to 04:10 on 21 Nov in Beijing (UTC+8).
const pek: StoredLayover = { airportIata: 'PEK', start: '2026-11-20T14:30:00Z', end: '2026-11-20T20:10:00Z', items: [stop('forbidden'), stop('gone')], direction: 'outbound' };
const retPek: StoredLayover = { ...pek, direction: 'return' };
const sameDay: StoredLayover = { airportIata: 'PEK', start: '2026-11-20T01:00:00Z', end: '2026-11-20T07:00:00Z', items: [stop('forbidden')], direction: 'outbound' };
const places: Record<string, PlaceDetails> = {
  a: { placeId: 'a', name: 'Park Guell', address: null, googleMapsUri: 'https://maps.google.com/?cid=1', websiteUri: null, location: null },
  b: { placeId: 'b', name: 'Casa Mila', address: null, googleMapsUri: 'https://maps.google.com/?cid=2', websiteUri: null, location: null },
  forbidden: { placeId: 'forbidden', name: 'Zakazane Miasto', address: 'Jingshan', googleMapsUri: 'https://maps.google.com/?cid=3', websiteUri: 'https://dpm.org.cn/', location: null },
};
const day = (date: string, items: TripPlan['days'][number]['items'], layovers?: StoredLayover[]) => ({ date, cityIata: 'BCN', items, ...(layovers ? { layovers } : {}) });
const plan = (days: TripPlan['days']): TripPlan => ({ tripId: TRIP_ID, model: 'm', createdAt: '2026-11-14T10:00:00+01:00', days });
const people: Record<string, PlanPersonView> = { owner: { key: 'owner', name: 'Kasia' } };
const resolvePeople = (refs: readonly PlanPersonRef[]) => refs.flatMap((r) => (people[r] ? [people[r]] : []));

const setup = async (p: TripPlan, today = '2026-11-20') =>
  render(<PlanResult plan={p} places={places} cityName={(i) => (i === 'BCN' ? 'Barcelona' : i)} resolvePeople={resolvePeople} today={today} onRegenerate={jest.fn()} canRegenerate />);
const order = (...names: string[]) => {
  const texts = screen.getAllByText(new RegExp(`^(${names.join('|')})$`)).map((n) => n.props.children as string);
  return texts;
};

beforeEach(async () => {
  mockWithDelay.mockClear();
  await i18n.changeLanguage('pl');
  jest.mocked(useReduceMotion).mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());

describe('layover block in the plan', () => {
  it('renders an outbound layover on the first day before its timeline', async () => {
    await setup(plan([day('2026-11-20', [item('a')], [pek]), day('2026-11-21', [item('b')])]));
    expect(order('Zakazane Miasto', 'Park Guell')).toEqual(['Zakazane Miasto', 'Park Guell']);
    expect(screen.getByRole('header', { name: 'Przesiadka · PEK' })).toBeOnTheScreen();
  });

  it('renders a return layover on the last day after its timeline', async () => {
    await setup(plan([day('2026-11-19', [item('b')]), day('2026-11-20', [item('a')], [retPek])]), '2026-11-20');
    expect(order('Zakazane Miasto', 'Park Guell')).toEqual(['Park Guell', 'Zakazane Miasto']);
  });

  it('shows the layover window on a 24-hour clock with two-digit hours in Indonesian', async () => {
    await i18n.changeLanguage('id');
    await setup(plan([day('2026-11-20', [item('a')], [pek]), day('2026-11-21', [])]));
    expect(screen.getByText(/^20 Nov\D+22\D30 – 21 Nov\D+04\D10$/)).toBeOnTheScreen();
  });

  it('shows the window in airport local time with both dates when they differ, whatever the device zone', async () => {
    const previous = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      await setup(plan([day('2026-11-20', [item('a')], [pek]), day('2026-11-21', [])]));
      expect(screen.getByText('20 lis, 22:30 – 21 lis, 04:10')).toBeOnTheScreen();
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });

  it('shows one date when the window stays within a local day', async () => {
    await setup(plan([day('2026-11-20', [item('a')], [sameDay]), day('2026-11-21', [])]));
    expect(screen.getByText('20 lis, 09:00–15:00')).toBeOnTheScreen();
  });

  it('shows the visa and transit note in pl and en', async () => {
    await setup(plan([day('2026-11-20', [item('a')], [pek]), day('2026-11-21', [])]));
    expect(screen.getByText('Sprawdź wizę i zasady tranzytu przed wyjściem z lotniska.')).toBeOnTheScreen();
  });

  it('is English in en', async () => {
    await i18n.changeLanguage('en');
    await setup(plan([day('2026-11-20', [item('a')], [pek]), day('2026-11-21', [])]));
    expect(screen.getByRole('header', { name: 'Layover · PEK' })).toBeOnTheScreen();
    expect(screen.getByText('Check visa and transit rules before leaving the airport.')).toBeOnTheScreen();
    expect(screen.getByText(/^Nov 20, 10:30\sPM – Nov 21, 4:10\sAM$/)).toBeOnTheScreen();
  });

  it('hides a reason that mentions a person id, keeps a normal one, and falls back for an unknown place', async () => {
    const l: StoredLayover = { ...pek, items: [stop('forbidden', 'Great for P1'), stop('gone', 'Krótki spacer')] };
    await setup(plan([day('2026-11-20', [item('a')], [l]), day('2026-11-21', [])]));
    expect(screen.queryByText('Great for P1')).toBeNull();
    expect(screen.getByText('Krótki spacer')).toBeOnTheScreen();
    expect(screen.getByText('Miejsce niedostępne')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Wybrane dla: Kasia').length).toBeGreaterThan(0);
  });

  it('opens Maps and the official website of a layover place', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    await setup(plan([day('2026-11-20', [item('a')], [pek]), day('2026-11-21', [])]));
    await fireEvent.press(screen.getByRole('button', { name: 'Strona miejsca, Zakazane Miasto' }));
    expect(open).toHaveBeenCalledWith('https://dpm.org.cn/');
    await fireEvent.press(screen.getByRole('button', { name: 'Otwórz w Mapach Google, Zakazane Miasto' }));
    expect(open).toHaveBeenCalledWith('https://maps.google.com/?cid=3');
  });

  it('tells the user when a website open fails and keeps the plan', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
    await setup(plan([day('2026-11-20', [item('a')], [pek]), day('2026-11-21', [])]));
    await fireEvent.press(screen.getByRole('button', { name: 'Strona miejsca, Zakazane Miasto' }));
    expect(screen.getByText('Zakazane Miasto')).toBeOnTheScreen();
    expect(await screen.findByText('Nie udało się otworzyć linku. Spróbuj ponownie.')).toBeOnTheScreen();
  });

  it('shows the IATA code for an unknown airport and does not crash', async () => {
    const unknown: StoredLayover = { ...pek, airportIata: 'ZZZ' };
    await setup(plan([day('2026-11-20', [item('a')], [unknown]), day('2026-11-21', [])]));
    expect(screen.getByRole('header', { name: 'Przesiadka · ZZZ' })).toBeOnTheScreen();
    expect(screen.getByText('Zakazane Miasto')).toBeOnTheScreen();
  });

  it('counts layover places in the AI suggestion count', async () => {
    await setup(plan([day('2026-11-20', [item('a')], [pek]), day('2026-11-21', [])]));
    expect(screen.getByText('3 propozycje AI do przejrzenia')).toBeOnTheScreen();
  });

  it('shows both the layover and the free-day text on a free day', async () => {
    await setup(plan([day('2026-11-20', [], [pek]), day('2026-11-21', [item('b')])]));
    expect(screen.getByText('Zakazane Miasto')).toBeOnTheScreen();
    expect(screen.getByText('Dzień wolny — odpocznij albo odkrywaj na własną rękę.')).toBeOnTheScreen();
  });

  it('renders a plan without layovers with no layover header or note', async () => {
    await setup(plan([day('2026-11-20', [item('a')]), day('2026-11-21', [])]));
    expect(screen.queryByText(/Przesiadka/)).toBeNull();
    expect(screen.queryByText(/wizę/)).toBeNull();
    expect(screen.getByText('1 propozycja AI do przejrzenia')).toBeOnTheScreen();
  });

  it.each([
    ['before', [day('2026-11-20', [item('a')], [pek]), day('2026-11-21', [item('b')])], '2026-11-20'],
    ['after', [day('2026-11-19', [item('b')]), day('2026-11-20', [item('a')], [retPek])], '2026-11-20'],
  ] as const)('separates a %s layover from the timeline by the section gap token', async (_pos, days, today) => {
    await setup(plan([...days]), today);
    const list = StyleSheet.flatten(screen.getByTestId('plan-result-day-list').props.style);
    expect(list.gap).toBe(tokens.layout.sectionGap);
    expect(StyleSheet.flatten(screen.getByTestId('plan-layover').props.style).paddingBottom).toBeUndefined();
  });

  it('adds no day-list gap spacing for a day without layovers', async () => {
    await setup(plan([day('2026-11-20', [item('a')])]));
    const list = screen.getByTestId('plan-result-day-list');
    expect(list.children).toHaveLength(1);
  });
});

describe('layover direction', () => {
  const outbound: StoredLayover = { ...pek, direction: 'outbound', items: [stop('forbidden')] };
  const ret: StoredLayover = { ...pek, direction: 'return', items: [stop('gone')] };

  it('puts outbound before and return after the timeline of a one-day plan, whatever the dates', async () => {
    await setup(plan([day('2026-11-20', [item('a')], [ret, outbound])]));
    expect(order('Zakazane Miasto', 'Park Guell', 'Miejsce niedostępne')).toEqual(['Zakazane Miasto', 'Park Guell', 'Miejsce niedostępne']);
  });

  it('trusts direction over the date: an outbound block dated after the day still goes first', async () => {
    const late: StoredLayover = { ...outbound, start: '2026-11-25T10:00:00Z', end: '2026-11-25T15:00:00Z' };
    await setup(plan([day('2026-11-20', [item('a')], [late])]));
    expect(order('Zakazane Miasto', 'Park Guell')).toEqual(['Zakazane Miasto', 'Park Guell']);
  });
});

describe('layover block details', () => {
  it('puts the visa note directly under the window line, before the place cards', async () => {
    await setup(plan([day('2026-11-20', [item('a')], [sameDay]), day('2026-11-21', [])]));
    const texts = within(screen.getByTestId('plan-layover')).getAllByText(/./).map((n) => n.props.children as string);
    const note = texts.indexOf('Sprawdź wizę i zasady tranzytu przed wyjściem z lotniska.');
    expect(texts.indexOf('20 lis, 09:00–15:00')).toBe(note - 1);
    expect(note).toBeLessThan(texts.indexOf('Zakazane Miasto'));
  });
});

describe('layover entry animation', () => {
  const outbound: StoredLayover = { ...pek, direction: 'outbound', items: [stop('forbidden'), stop('forbidden')] };
  const ret: StoredLayover = { ...pek, direction: 'return', items: [stop('gone')] };
  const days = () => plan([day('2026-11-20', [item('a')], [ret, outbound])]);

  it('does not animate in reduced motion', async () => {
    await setup(days());
    expect(mockWithDelay).not.toHaveBeenCalled();
  });

  it('continues the stagger indices in visual order: before cards, day items, after cards, and does not re-stagger on day switch', async () => {
    jest.mocked(useReduceMotion).mockReturnValue(false);
    await setup(plan([...days().days, day('2026-11-21', [item('b')])]));
    const ids = screen.getAllByTestId(/^plan-result-item-/).map((n) => n.props.testID as string);
    expect(ids).toEqual(['plan-result-item-0', 'plan-result-item-1', 'plan-result-item-2', 'plan-result-item-3']);
    expect(within(screen.getByTestId('plan-result-item-2')).getByText('Park Guell')).toBeOnTheScreen();
    expect(within(screen.getByTestId('plan-result-item-3')).getByText('Miejsce niedostępne')).toBeOnTheScreen();
    expect(mockWithDelay.mock.calls.map(([ms]) => ms)).toEqual([45, 90, 135]);
    mockWithDelay.mockClear();
    await fireEvent.press(screen.getAllByRole('tab')[1]);
    expect(mockWithDelay).not.toHaveBeenCalled();
  });
});

describe('layover match line (plan-offline step 4c)', () => {
  it('labels the avatars of each layover card', async () => {
    await setup(plan([day('2026-11-20', [item('a')], [sameDay]), day('2026-11-21', [])]));
    expect(within(screen.getByTestId('plan-layover')).getAllByText('Wybrane dla', { includeHiddenElements: true })).toHaveLength(1);
  });

  it('shows the line on a layover card only where the item has a match', async () => {
    const matched: StoredLayover = { ...sameDay, items: [{ ...stop('forbidden'), match: { group: 'culture', count: 1, total: 1 } }, stop('gone')] };
    await setup(plan([day('2026-11-20', [item('a')], [matched]), day('2026-11-21', [])]));
    expect(within(screen.getByTestId('plan-layover')).getAllByText('Lubisz kulturę')).toHaveLength(1);
    expect(screen.getAllByText(/lubi|Lubisz/)).toHaveLength(1);
  });
});

describe('layover continuous rail', () => {
  it('joins the rows of a layover with no gap and no rail above the first', async () => {
    await setup(plan([day('2026-11-20', [item('a')], [pek]), day('2026-11-21', [item('b')])]));
    const block = within(screen.getByTestId('plan-layover'));
    expect(block.getAllByTestId('timeline-rail-above', { includeHiddenElements: true })).toHaveLength(1);
  });
});
