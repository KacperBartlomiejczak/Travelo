import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import { drawsCircleAlert } from '@/test/alert-icon';
import { formatMoney } from '@/lib/money';
import type { GroupBudget, PersonBudget } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

import { BudgetHero } from '../BudgetHero';

// WCAG relative-luminance contrast, as in src/__tests__/app/home.test.tsx (D42).
const channel = (hex: string, start: number) => {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const money = (amountMinor: number) => formatMoney({ amountMinor, currency: 'PLN' }, 'pl');

const group: GroupBudget = { spentMinor: 10000, leftMinor: 40000, today: { allowedMinor: 5000, leftMinor: 3000, carryoverMinor: 1000 } };
const me: PersonBudget = {
  memberId: null,
  displayName: 'Ty',
  spentMinor: 4000,
  leftMinor: 20000,
  byCategory: { food: 0, transport: 0, stay: 0, activities: 0, other: 0 },
  today: { allowedMinor: 2000, leftMinor: 500, carryoverMinor: 0 },
};

const hero = (g: GroupBudget = group, p: PersonBudget | null = me) => <BudgetHero group={g} me={p ?? undefined} currency="PLN" day={3} days={10} />;

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

describe('BudgetHero (expenses D7, D9, D10)', () => {
  it('starts on the group and shows what is left', async () => {
    await render(hero());
    expect(screen.getByText(`Zostało ${money(40000)}`)).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Grupa' })).toBeChecked();
  });

  it('switches the number to the own budget on "Ja" and back', async () => {
    await render(hero());
    await fireEvent.press(screen.getByRole('radio', { name: 'Ja' }));
    expect(screen.getByText(`Zostało ${money(20000)}`)).toBeOnTheScreen();
    expect(screen.queryByText(`Zostało ${money(40000)}`)).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Grupa' }));
    expect(screen.getByText(`Zostało ${money(40000)}`)).toBeOnTheScreen();
  });

  it('shows today and the carryover only when it is above zero', async () => {
    await render(hero());
    expect(screen.getByText(`Zostało dziś ${money(3000)}`)).toBeOnTheScreen();
    expect(screen.getByText(`+${money(1000)} z poprzednich dni`)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Ja' }));
    expect(screen.getByText(`Zostało dziś ${money(500)}`)).toBeOnTheScreen();
    expect(screen.queryByText(/z poprzednich dni/)).toBeNull();
  });

  it('has no "today" line outside the trip (D10)', async () => {
    await render(hero({ ...group, today: undefined }, { ...me, today: undefined }));
    expect(screen.getByText(`Zostało ${money(40000)}`)).toBeOnTheScreen();
    expect(screen.queryByText(/dziś/)).toBeNull();
    expect(screen.queryByText(/z poprzednich dni/)).toBeNull();
  });

  it('says "ponad budżet" when the left amount is negative', async () => {
    await render(hero({ ...group, leftMinor: -2500, today: undefined }));
    expect(screen.getByText(`${money(2500)} ponad budżet`)).toBeOnTheScreen();
    expect(screen.queryByText(/^Zostało/)).toBeNull();
  });

  it('says today is over the plan, and that it is used up at zero', async () => {
    await render(hero({ ...group, today: { allowedMinor: 100, leftMinor: -700, carryoverMinor: 0 } }));
    expect(screen.getByText(`Dziś ${money(700)} ponad plan`)).toBeOnTheScreen();
    await screen.unmount();
    await render(hero({ ...group, today: { allowedMinor: 100, leftMinor: 0, carryoverMinor: 0 } }));
    expect(screen.getByText('Dzisiejszy plan budżetu jest wykorzystany')).toBeOnTheScreen();
  });

  it('has no toggle when there is no own row, and speaks English', async () => {
    await i18n.changeLanguage('en');
    await render(hero(group, null));
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText(`${formatMoney({ amountMinor: 3000, currency: 'PLN' }, 'en')} left today`)).toBeOnTheScreen();
  });

  it('solo trip: no toggle, and the card shows the own numbers', async () => {
    await render(<BudgetHero group={group} me={me} solo currency="PLN" day={3} days={10} />);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText(`Zostało ${money(20000)}`)).toBeOnTheScreen();
    expect(screen.getByText(`Zostało dziś ${money(500)}`)).toBeOnTheScreen();
    expect(screen.queryByText(/z poprzednich dni/)).toBeNull();
  });

  describe('budget states (design-context §2.7, §13.9)', () => {
    const withToday = (allowedMinor: number, leftMinor: number) => hero({ ...group, today: { allowedMinor, leftMinor, carryoverMinor: 0 } });
    const icons = () => ({
      near: screen.queryByTestId('budget-icon-near', { includeHiddenElements: true }),
      over: screen.queryByTestId('budget-icon-over', { includeHiddenElements: true }),
    });

    it('under (spent up to 80% of today): under color, no icon', async () => {
      await render(withToday(5000, 1000));
      expect(screen.getByText(`Zostało dziś ${money(1000)}`)).toHaveStyle({ color: tokens.semantic.success.light });
      expect(icons()).toEqual({ near: null, over: null });
    });

    it('near (above 80% up to 100%): near color and a triangle', async () => {
      await render(withToday(5000, 500));
      expect(screen.getByText(`Zostało dziś ${money(500)}`)).toHaveStyle({ color: tokens.semantic.warning.light });
      expect(icons().near).toBeTruthy();
      expect(icons().over).toBeNull();
    });

    it('exactly 80% is still under, 100% (nothing left) is near', async () => {
      await render(withToday(5000, 1000));
      expect(icons().near).toBeNull();
      await screen.unmount();
      await render(withToday(5000, 0));
      expect(screen.getByText('Dzisiejszy plan budżetu jest wykorzystany')).toHaveStyle({ color: tokens.semantic.warning.light });
      expect(icons().near).toBeTruthy();
    });

    it('over today: over color and a CircleAlert, with the exceeded amount', async () => {
      await render(withToday(5000, -700));
      expect(screen.getByText(`Dziś ${money(700)} ponad plan`)).toHaveStyle({ color: tokens.semantic.error.light });
      expect(drawsCircleAlert(icons().over as object)).toBe(true);
    });

    it('over the whole budget: the main line uses the over color and a CircleAlert', async () => {
      await render(hero({ ...group, leftMinor: -2500, today: undefined }));
      expect(screen.getByText(`${money(2500)} ponad budżet`)).toHaveStyle({ color: tokens.semantic.error.light });
      expect(drawsCircleAlert(icons().over as object)).toBe(true);
    });
  });
  describe('Alpine 3A (step 16, O9, D14, D28)', () => {
    it('labels the group budget and draws the left amount in numericDisplay', async () => {
      await render(hero());
      expect(screen.getByText('Budżet grupy')).toBeOnTheScreen();
      expect(screen.getByText(`Zostało ${money(40000)}`)).toHaveStyle({ fontSize: tokens.typography.scale.numericDisplay.fontSize });
    });

    it.each(['light', 'dark'] as const)('fills the bar with the remaining share in primary on surfaceTertiary, >= 3:1 (%s)', async (mode) => {
      await render(mode === 'dark' ? <DarkThemeScope>{hero()}</DarkThemeScope> : hero());
      const palette = tokens.colors[mode];
      expect(screen.getByTestId('budget-progress', { includeHiddenElements: true })).toHaveStyle({ backgroundColor: palette.surfaceTertiary });
      expect(screen.getByTestId('budget-progress-fill', { includeHiddenElements: true })).toHaveStyle({ width: '80%', backgroundColor: palette.primary });
      expect(contrast(palette.primary, palette.surfaceTertiary)).toBeGreaterThanOrEqual(3);
    });

    it('captions what was spent of the total and the trip day', async () => {
      await render(hero());
      expect(screen.getByText(`Wydano ${money(10000)} z ${money(50000)} · dzień 3 z 10`)).toBeOnTheScreen();
    });

    it('with nothing spent says so with the daily amount, and the bar is full', async () => {
      await render(hero({ spentMinor: 0, leftMinor: 50000 }, null));
      expect(screen.getByText(`Nic jeszcze nie wydano · ${money(5000)} dziennie na grupę`)).toBeOnTheScreen();
      expect(screen.getByTestId('budget-progress-fill', { includeHiddenElements: true })).toHaveStyle({ width: '100%' });
    });

    it.each([
      ['under 80%', { spentMinor: 39000, leftMinor: 11000 }, tokens.semantic.success.light],
      ['80% is near', { spentMinor: 40000, leftMinor: 10000 }, tokens.semantic.warning.light],
    ] as const)('colours the amount by state: %s', async (_name, g, color) => {
      await render(hero(g, null));
      expect(screen.getByText(`Zostało ${money(g.leftMinor)}`)).toHaveStyle({ color });
    });

    it('over the budget: an empty bar and the error colour', async () => {
      await render(hero({ spentMinor: 60000, leftMinor: -10000 }, null));
      expect(screen.getByText(`${money(10000)} ponad budżet`)).toHaveStyle({ color: tokens.semantic.error.light });
      expect(screen.getByTestId('budget-progress-fill', { includeHiddenElements: true })).toHaveStyle({ width: '0%' });
    });
  });
});

describe('BudgetHero with an invalid trip day count', () => {
  it.each([0, -3, NaN])('days=%s and something spent: spent of total, no day part', async (days) => {
    await render(<BudgetHero group={group} currency="PLN" day={1} days={days} />);
    expect(screen.getByText(`Wydano ${money(10000)} z ${money(50000)}`)).toBeOnTheScreen();
    expect(screen.queryByText(/dzień/)).toBeNull();
    expect(screen.queryByText(/NaN|Infinity/)).toBeNull();
  });

  it.each([0, -3, NaN])('days=%s and nothing spent: no caption line', async (days) => {
    await render(<BudgetHero group={{ ...group, spentMinor: 0, leftMinor: 50000 }} currency="PLN" day={1} days={days} />);
    expect(screen.queryByText(/dziennie/)).toBeNull();
    expect(screen.queryByText(/NaN|Infinity/)).toBeNull();
  });
});
