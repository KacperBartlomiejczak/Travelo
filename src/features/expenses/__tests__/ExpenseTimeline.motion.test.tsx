import { render, screen } from '@testing-library/react-native';

import type { LocalExpense, PersonBudget } from '@/schemas';

import { ExpenseTimeline } from '../ExpenseTimeline';

// M6: the Jest mock of LayoutAnimationConfig only renders its children. Here the real one runs (only its native call is
// stubbed), so a config that wraps or remounts rows, or turns their exit off, shows up.
jest.mock('react-native-reanimated/src/core', () => ({ setShouldAnimateExitingForTag: jest.fn() }));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  LayoutAnimationConfig: jest.requireActual('react-native-reanimated/src/component/LayoutAnimationConfig').LayoutAnimationConfig,
}));
jest.mock('@/providers/BudgetSync', () => ({ useRequestBudgetSync: () => jest.fn() }));

const { setShouldAnimateExitingForTag } = jest.requireMock<{ setShouldAnimateExitingForTag: jest.Mock }>('react-native-reanimated/src/core');

const none = { food: 0, transport: 0, stay: 0, activities: 0, other: 0 };
const people: PersonBudget[] = [{ memberId: null, displayName: 'Ty', spentMinor: 0, leftMinor: 0, byCategory: none }];
const expense = (n: number): LocalExpense => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  tripId: '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01',
  memberId: null,
  name: `Wydatek ${n}`,
  amount: { amountMinor: 1000 * n, currency: 'PLN' },
  category: 'food',
  spentOn: '2026-11-03',
  createdAt: `2026-11-03T1${n}:00:00.000Z`,
  updatedAt: `2026-11-03T1${n}:00:00.000Z`,
  deletedAt: null,
  syncStatus: 'synced',
  attempts: 0,
});
const timeline = (expenses: LocalExpense[]) => (
  <ExpenseTimeline expenses={expenses} people={people} today="2026-11-05" currency="PLN" canEdit={() => true} />
);
const item = (e: LocalExpense) => screen.getByTestId(`expense-item-${e.id}`);

describe('ExpenseTimeline row motion with the real LayoutAnimationConfig (M6)', () => {
  beforeEach(() => setShouldAnimateExitingForTag.mockClear());

  it('removing one row from a two-row day keeps its exit and does not remount the survivor', async () => {
    const [a, b] = [expense(1), expense(2)];
    const { rerender } = await render(timeline([a, b]));
    const survivor = item(b);
    await rerender(timeline([b]));
    expect(item(b)).toBe(survivor);
    expect(setShouldAnimateExitingForTag).not.toHaveBeenCalledWith(expect.anything(), false);
  });

  it('a row added to an existing day gets its entering', async () => {
    const [a, b] = [expense(1), expense(2)];
    const { rerender } = await render(timeline([a]));
    const day = screen.getByTestId('expense-day-2026-11-03');
    await rerender(timeline([a, b]));
    expect(screen.getByTestId('expense-day-2026-11-03')).toBe(day);
    expect(item(b).props.entering).toEqual(expect.any(Function));
  });
});
