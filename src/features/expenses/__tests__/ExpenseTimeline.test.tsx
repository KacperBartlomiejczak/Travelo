import * as Reanimated from 'react-native-reanimated';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import i18n from '@/i18n';
import { formatMoney } from '@/lib/money';
import { useRequestBudgetSync } from '@/providers/BudgetSync';
import type { LocalExpense, PersonBudget } from '@/schemas';
import { tokens } from '@/theme/tokens';

import { ExpenseTimeline } from '../ExpenseTimeline';

jest.mock('@/providers/BudgetSync');

const TRIP_ID = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';
const OLA = '33333333-3333-4333-8333-333333333333';
const PIOTR = '44444444-4444-4444-8444-444444444444';
const GHOST = '55555555-5555-4555-8555-555555555555';
const money = (amountMinor: number) => formatMoney({ amountMinor, currency: 'PLN' }, 'pl');
const none = { food: 0, transport: 0, stay: 0, activities: 0, other: 0 };
const person = (memberId: string | null, displayName: string): PersonBudget => ({ memberId, displayName, spentMinor: 0, leftMinor: 0, byCategory: none });
const people = [person(null, 'Ty'), person(OLA, 'Ola'), person(PIOTR, 'Piotr')];

let nextId = 0;
const expense = (over: Partial<LocalExpense> = {}): LocalExpense => ({
  id: `00000000-0000-4000-8000-${String(++nextId).padStart(12, '0')}`,
  tripId: TRIP_ID,
  memberId: null,
  name: 'Kolacja',
  amount: { amountMinor: 5000, currency: 'PLN' },
  category: 'food',
  spentOn: '2026-11-03',
  createdAt: '2026-11-03T10:00:00.000Z',
  updatedAt: '2026-11-03T10:00:00.000Z',
  deletedAt: null,
  syncStatus: 'synced',
  attempts: 0,
  ...over,
});

const requestSync = jest.fn();
const onEditExpense = jest.fn();
const ownerCan = () => true;
const friendCan = (e: { memberId: string | null }) => e.memberId === OLA;

function setup(expenses: LocalExpense[], canEdit: (e: { memberId: string | null }) => boolean = ownerCan, edit: typeof onEditExpense | null = onEditExpense) {
  return render(<ExpenseTimeline expenses={expenses} people={people} today="2026-11-05" currency="PLN" canEdit={canEdit} onEditExpense={edit ?? undefined} />);
}

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(useRequestBudgetSync).mockReturnValue(requestSync);
  await i18n.changeLanguage('pl');
});

describe('ExpenseTimeline (expenses step 9, D12)', () => {
  it('groups by day, newest day first, with the day total and currency in the header', async () => {
    await setup([
      expense({ spentOn: '2026-11-03', amount: { amountMinor: 1000, currency: 'PLN' } }),
      expense({ spentOn: '2026-11-05', amount: { amountMinor: 2000, currency: 'PLN' } }),
      expense({ spentOn: '2026-11-05', amount: { amountMinor: 3000, currency: 'PLN' } }),
    ]);
    const days = screen.getAllByTestId(/^expense-day-[0-9]/);
    expect(days.map((d) => d.props.testID)).toEqual(['expense-day-2026-11-05', 'expense-day-2026-11-03']);
    const header = within(days[0]).getByRole('header');
    expect(header).toHaveTextContent(/5/);
    expect(within(days[0]).getByTestId('expense-day-total')).toHaveTextContent(money(5000));
    expect(within(days[1]).getByTestId('expense-day-total')).toHaveTextContent(money(1000));
  });

  it('shows name, person, amount and an accessible summary with the category on the row', async () => {
    const e = expense({ memberId: OLA, name: 'Taxi', category: 'transport', amount: { amountMinor: 4550, currency: 'PLN' } });
    await setup([e]);
    const row = screen.getByTestId(`expense-row-${e.id}`);
    expect(within(row).getByText('Taxi')).toBeOnTheScreen();
    expect(within(row).getByText('Transport · Płatnik: Ola')).toBeOnTheScreen();
    expect(within(row).getByText(money(4550))).toBeOnTheScreen();
    expect(row).toHaveAccessibilityValue({ text: `Transport, Ola, ${money(4550)}` });
    expect(row.props.accessibilityLabel).toBe('Taxi');
  });

  it('names the organizer with the same name as the chart', async () => {
    const e = expense({ memberId: null });
    await setup([e]);
    expect(within(screen.getByTestId(`expense-row-${e.id}`)).getByText('Jedzenie · Płatnik: Ty')).toBeOnTheScreen();
  });

  it('keeps newest created first within a day and leaves out deleted rows', async () => {
    const a = expense({ name: 'Pierwszy', createdAt: '2026-11-03T08:00:00.000Z' });
    const b = expense({ name: 'Drugi', createdAt: '2026-11-03T09:00:00.000Z' });
    const gone = expense({ name: 'Usunięty', deletedAt: '2026-11-03T11:00:00.000Z' });
    await setup([a, b, gone]);
    expect(screen.getAllByTestId(/^expense-row-/).map((r) => r.props.testID)).toEqual([`expense-row-${b.id}`, `expense-row-${a.id}`]);
    expect(screen.queryByText('Usunięty')).toBeNull();
  });

  it('shows pending and failed status in words; synced shows none', async () => {
    const p = expense({ syncStatus: 'pending' });
    const f = expense({ syncStatus: 'failed' });
    const s = expense({ syncStatus: 'synced' });
    await setup([p, f, s]);
    expect(within(screen.getByTestId(`expense-item-${p.id}`)).getByText('Czeka na wysłanie')).toBeOnTheScreen();
    expect(within(screen.getByTestId(`expense-item-${f.id}`)).getByText('Nie udało się wysłać')).toBeOnTheScreen();
    expect(within(screen.getByTestId(`expense-item-${s.id}`)).queryByTestId('sync-indicator')).toBeNull();
  });

  it('retries a failed expense without opening it', async () => {
    const f = expense({ syncStatus: 'failed' });
    await setup([f]);
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(requestSync).toHaveBeenCalledTimes(1);
    expect(onEditExpense).not.toHaveBeenCalled();
  });

  it('owner: pressing any row calls onEditExpense with that expense', async () => {
    const mine = expense({ memberId: null, name: 'Moje' });
    const theirs = expense({ memberId: PIOTR, name: 'Cudze' });
    await setup([mine, theirs]);
    await fireEvent.press(screen.getByTestId(`expense-row-${theirs.id}`));
    expect(onEditExpense).toHaveBeenCalledWith(theirs);
    await fireEvent.press(screen.getByTestId(`expense-row-${mine.id}`));
    expect(onEditExpense).toHaveBeenCalledWith(mine);
  });

  it('linked friend: only their own rows are pressable buttons', async () => {
    const own = expense({ memberId: OLA, name: 'Moje' });
    const other = expense({ memberId: PIOTR, name: 'Cudze' });
    await setup([own, other], friendCan);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await fireEvent.press(screen.getByTestId(`expense-row-${other.id}`));
    expect(onEditExpense).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId(`expense-row-${own.id}`));
    expect(onEditExpense).toHaveBeenCalledWith(own);
  });

  it('is not pressable without onEditExpense', async () => {
    await setup([expense()], ownerCan, null);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('does not crash on an unknown member: the row shows no person', async () => {
    const e = expense({ memberId: GHOST, name: 'Tajemniczy' });
    await setup([e]);
    const row = screen.getByTestId(`expense-row-${e.id}`);
    expect(within(row).getByText('Tajemniczy')).toBeOnTheScreen();
    expect(within(row).getByText('Jedzenie')).toBeOnTheScreen();
    expect(row).toHaveAccessibilityValue({ text: `Jedzenie, ${money(5000)}` });
  });
  describe('Alpine 3A (step 16, O9, D14)', () => {
    it('heads today with "Dziś" and other days with a short date', async () => {
      await setup([expense({ spentOn: '2026-11-05' }), expense({ spentOn: '2026-11-04' })]);
      expect(within(screen.getByTestId('expense-day-2026-11-05')).getByRole('header')).toHaveTextContent('Dziś · czw., 5 lis');
      expect(within(screen.getByTestId('expense-day-2026-11-04')).getByRole('header')).toHaveTextContent('śr., 4 lis');
    });

    it('rows are 64 high with a 40 dp category circle in the interest colours', async () => {
      const e = expense({ category: 'transport' });
      await setup([e]);
      expect(screen.getByTestId(`expense-row-${e.id}`)).toHaveStyle({ minHeight: tokens.components.expenseRow.minHeight });
      expect(screen.getByTestId(`expense-icon-${e.id}`, { includeHiddenElements: true })).toHaveStyle({
        width: tokens.components.iconCircle.size,
        height: tokens.components.iconCircle.size,
        backgroundColor: tokens.interestColors.chill.light.background,
      });
    });

    it('separates row title and metadata with spacing[1]', async () => {
      const e = expense({ category: 'transport' });
      await setup([e]);
      expect(screen.getByTestId(`expense-text-${e.id}`)).toHaveStyle({ gap: tokens.spacing[1] });
    });
  });

  it('animates added and removed rows and day cards, but not on the first render (M6)', async () => {
    const layoutConfig = jest.spyOn(Reanimated, 'LayoutAnimationConfig');
    layoutConfig.mockClear(); // a spy from an earlier test is reused, with its calls
    const [first, second] = [expense(), expense()];
    await setup([first, second]);
    for (const id of [`expense-item-${first.id}`, `expense-item-${second.id}`, 'expense-day-2026-11-03']) {
      const row = screen.getByTestId(id);
      expect(row.props.entering).toEqual(expect.any(Function));
      expect(row.props.exiting).toEqual(expect.any(Function));
      expect(row.props.layout).toBeDefined();
    }
    const [[outer], [inner]] = layoutConfig.mock.calls;
    expect(outer.skipEntering).toBe(true);
    // A new day card brings its rows with it; its rows do not animate on their own. Exits are not skipped (one removed row animates out).
    expect(inner.skipEntering).toBe(true);
    expect(inner.skipExiting).toBeUndefined();
  });

  it('the only row of a day has no exit of its own: the day card carries it out (M6)', async () => {
    const only = expense();
    await setup([only]);
    expect(screen.getByTestId(`expense-item-${only.id}`).props.exiting).toBeUndefined();
    expect(screen.getByTestId('expense-day-2026-11-03').props.exiting).toEqual(expect.any(Function));
  });
});
