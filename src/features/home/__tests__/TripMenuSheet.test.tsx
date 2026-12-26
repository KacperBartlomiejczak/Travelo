import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/i18n';
import { formatMoney } from '@/lib/money';
import type { TripMember, TripSummary } from '@/schemas';
import { darkTheme, lightTheme } from '@/theme/theme';
import { focusRing, semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

import { TripMenuSheet } from '../TripMenuSheet';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const TRIP_ID = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';
const trip: TripSummary = {
  id: TRIP_ID,
  ownerId: 'local-user',
  name: 'Warsaw → Bangkok',
  coverImageUri: 'preset:auckland',
  destination: 'BKK',
  startDate: '2026-11-03',
  endDate: '2026-11-15',
  baseCurrency: 'THB',
  dailyBudget: { amountMinor: 300000, currency: 'THB' },
  createdAt: '2026-10-04T12:00:00.000Z',
  budgetUpdatedAt: '2026-10-04T12:00:00.000Z',
  travellerCount: 3,
};
const member = (id: string, dailyBudgetMinor: number): TripMember => ({
  id,
  tripId: TRIP_ID,
  userId: null,
  displayName: 'Kasia',
  role: 'viewer',
  interests: [],
  dailyBudgetMinor,
});
const KASIA = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a02';
const OLA = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a03';
const equalMembers = [member(KASIA, 300000), member(OLA, 300000)];
const unequalMembers = [member(KASIA, 300000), member(OLA, 150000)];

async function setup(offline: boolean, members: TripMember[] = equalMembers, wrapper?: typeof DarkThemeScope, visible = true) {
  const handlers = { onEditDetails: jest.fn(), onEditPeople: jest.fn(), onChangeBudget: jest.fn(), onDelete: jest.fn(), onClose: jest.fn() };
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <TripMenuSheet visible={visible} trip={trip} members={members} offline={offline} {...handlers} />
    </SafeAreaProvider>,
    wrapper ? { wrapper } : undefined,
  );
  return handlers;
}

const { iconCircle, tripMenu } = tokens.components;
const { scale } = tokens.typography;
const EDIT = 'Nazwa i zdjęcie';
const BUDGET = 'Zmień budżet';
const DELETE = 'Usuń podróż';
const OFFLINE_HINT = 'Bez internetu nie zmienisz nazwy ani nie usuniesz podróży.';
const sharedCaption = (amountMinor: number) => `Teraz ${formatMoney({ amountMinor, currency: 'THB' }, 'pl')} dziennie na osobę`;

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

describe('TripMenuSheet (trip-edit-menu D3, D15, alpine-redesign step 11, TripMenu.dc.html)', () => {
  it('is a sheet headed by the trip name (no separate "Podróż" title) with three rows: name and photo, budget, delete', async () => {
    await setup(false);
    expect(screen.getByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    expect(screen.queryByText('Podróż')).toBeNull();
    const rows = screen.getAllByRole('button').map((row) => row.props.accessibilityLabel);
    expect(rows).toEqual(expect.arrayContaining([EDIT, BUDGET, DELETE]));
    expect(screen.queryByText(/zdjęcia podróży/i)).toBeNull();
  });

  it('shows a header with the cover thumbnail, the trip name and the date line', async () => {
    await setup(false);
    expect(screen.getByTestId('trip-menu-cover', { includeHiddenElements: true })).toHaveStyle({
      width: tripMenu.coverSize,
      height: tripMenu.coverSize,
      borderRadius: tokens.radii.sm,
    });
    expect([tripMenu.coverSize, tokens.radii.sm]).toEqual([48, 12]); // TripMenu.dc.html:24
    expect(screen.getByText('Warsaw → Bangkok')).toHaveStyle({ ...scale.h4, color: lightTheme.textPrimary });
    expect(screen.getByText(/13 dni/)).toHaveStyle({ ...scale.caption, color: lightTheme.textSecondary });
    const titleRow = screen.getByTestId('bottom-sheet-title-row');
    expect(within(titleRow).getByTestId('trip-menu-cover', { includeHiddenElements: true })).toBeTruthy();
    expect(within(titleRow).getByRole('button', { name: 'Zamknij' })).toBeTruthy();
  });

  it('ends the name and budget rows with a 20dp textTertiary chevron; the delete row has none (mockup)', async () => {
    await setup(false);
    for (const name of [EDIT, BUDGET]) {
      expect(within(screen.getByRole('button', { name })).getByTestId('trip-menu-chevron', { includeHiddenElements: true }).props).toMatchObject({
        width: iconCircle.iconSize,
        stroke: lightTheme.textTertiary,
      });
    }
    expect(within(screen.getByRole('button', { name: DELETE })).queryByTestId('trip-menu-chevron', { includeHiddenElements: true })).toBeNull();
  });

  it('makes every row a list row with a 40dp icon circle, a Body Large title and a caption', async () => {
    await setup(false);
    for (const name of [EDIT, BUDGET, DELETE]) {
      const row = screen.getByRole('button', { name });
      expect(row).toHaveStyle({ minHeight: tripMenu.rowMinHeight, gap: tripMenu.rowGap });
      expect(within(row).getByText(name)).toHaveStyle({ fontSize: scale.bodyLarge.fontSize, lineHeight: scale.bodyLarge.lineHeight });
      expect(within(row).getByTestId('trip-menu-icon-circle', { includeHiddenElements: true })).toHaveStyle({
        width: iconCircle.size,
        height: iconCircle.size,
        borderRadius: iconCircle.radius,
      });
      expect(within(row).getByTestId('trip-menu-icon', { includeHiddenElements: true }).props).toMatchObject({
        width: iconCircle.iconSize,
        strokeWidth: tokens.iconography.strokeWidth,
      });
    }
    expect([tripMenu.rowMinHeight, tripMenu.rowGap]).toEqual([64, 14]); // TripMenu.dc.html:30
  });

  it('shows the row captions; a shared budget shows the per-person daily amount', async () => {
    await setup(false);
    for (const caption of [
      'Zmień nazwę albo wybierz nową okładkę',
      sharedCaption(300000),
      'Usuwa loty, osoby, budżet, plan, wydatki i zdjęcia. Najpierw potwierdzisz.',
    ]) {
      expect(screen.getByText(caption)).toHaveStyle({ ...scale.caption, color: lightTheme.textSecondary });
    }
  });

  it('separate budgets show the separate-amount caption', async () => {
    await setup(false, unequalMembers);
    expect(screen.getByText('Osobna kwota dla każdego')).toBeTruthy();
  });

  it('a solo trip shows the organizer amount', async () => {
    await setup(false, []);
    expect(screen.getByText(sharedCaption(300000))).toBeTruthy();
  });

  it('shows a normal row in textPrimary with the icon on a surfaceSecondary circle', async () => {
    await setup(false);
    const row = screen.getByRole('button', { name: BUDGET });
    expect(within(row).getByText(BUDGET)).toHaveStyle({ ...scale.bodyLarge, color: lightTheme.textPrimary });
    expect(within(row).getByTestId('trip-menu-icon-circle', { includeHiddenElements: true })).toHaveStyle({ backgroundColor: lightTheme.surfaceSecondary });
    expect(within(row).getByTestId('trip-menu-icon', { includeHiddenElements: true }).props.stroke).toBe(lightTheme.icon);
  });

  it('shows the delete row in error 600 on an errorContainer circle (D15)', async () => {
    await setup(false);
    const row = screen.getByRole('button', { name: DELETE });
    expect(within(row).getByText(DELETE)).toHaveStyle({ color: semantic.error.light, fontWeight: '600' });
    expect(within(row).getByTestId('trip-menu-icon-circle', { includeHiddenElements: true })).toHaveStyle({ backgroundColor: semantic.error.lightContainer });
    expect(within(row).getByTestId('trip-menu-icon', { includeHiddenElements: true }).props.stroke).toBe(semantic.error.light);
  });

  it('uses the dark colours on a dark device', async () => {
    await setup(false, equalMembers, DarkThemeScope);
    const row = screen.getByRole('button', { name: BUDGET });
    expect(within(row).getByText(BUDGET)).toHaveStyle({ color: darkTheme.textPrimary });
    expect(within(row).getByTestId('trip-menu-icon-circle', { includeHiddenElements: true })).toHaveStyle({ backgroundColor: darkTheme.surfaceSecondary });
    const del = screen.getByRole('button', { name: DELETE });
    expect(within(del).getByText(DELETE)).toHaveStyle({ color: semantic.error.dark });
    expect(within(del).getByTestId('trip-menu-icon-circle', { includeHiddenElements: true })).toHaveStyle({ backgroundColor: semantic.error.darkContainer });
  });

  it('presses to surfaceSecondary and, when focused, shows the 2dp info focus ring', async () => {
    await setup(false);
    const row = screen.getByRole('button', { name: BUDGET });
    expect(StyleSheet.flatten(row.props.style).outlineWidth).toBeUndefined();
    await fireEvent(row, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
    expect(row).toHaveStyle({ backgroundColor: lightTheme.surfaceSecondary });
    await fireEvent(row, 'responderTerminate', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
    await fireEvent(row, 'focus');
    expect(row).toHaveStyle({ outlineWidth: focusRing.width, outlineColor: semantic.info.light });
    await fireEvent(row, 'blur');
    expect(StyleSheet.flatten(row.props.style).outlineWidth).toBeUndefined();
  });

  it('calls the matching handler for each row', async () => {
    const { onEditDetails, onChangeBudget, onDelete } = await setup(false);
    await fireEvent.press(screen.getByRole('button', { name: EDIT }));
    await fireEvent.press(screen.getByRole('button', { name: BUDGET }));
    await fireEvent.press(screen.getByRole('button', { name: DELETE }));
    expect(onEditDetails).toHaveBeenCalledTimes(1);
    expect(onChangeBudget).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('separates the header from the rows with a 1dp divider, 16 above and 8 below (TripMenu.dc.html:28)', async () => {
    await setup(false);
    const divider = screen.getByTestId('trip-menu-header-divider');
    expect(divider).toHaveStyle({ height: 1, backgroundColor: lightTheme.divider, marginBottom: tokens.spacing[2] });
    // The 16 above is the sheet's own gap: the divider opens the content right after the header, with no margin of its own.
    expect(StyleSheet.flatten(divider.props.style).marginTop).toBeUndefined();
    const wrapper = divider.parent!;
    expect(wrapper.children[0]).toBe(divider);
    const sheetBody = screen.getByTestId('bottom-sheet');
    const kids = sheetBody.children.filter((child) => typeof child !== 'string');
    const header = screen.getByTestId('bottom-sheet-header');
    expect(kids.indexOf(wrapper)).toBe(kids.indexOf(header) + 1);
    expect(sheetBody).toHaveStyle({ gap: tokens.spacing[4] });
    expect([tokens.spacing[4], tokens.spacing[2]]).toEqual([16, 8]);
  });

  it('separates the delete row with a 1dp divider', async () => {
    await setup(false);
    expect(screen.getByTestId('trip-menu-divider')).toHaveStyle({ height: 1, backgroundColor: lightTheme.divider });
  });

  it('online: rows are enabled, no hint', async () => {
    await setup(false);
    for (const name of [EDIT, BUDGET, DELETE]) {
      expect(screen.getByRole('button', { name }).props.accessibilityState?.disabled).toBeFalsy();
    }
    expect(screen.queryByText(OFFLINE_HINT)).toBeNull();
  });

  it('offline: name and delete are disabled in textTertiary, budget stays enabled, the hint is shown', async () => {
    const { onEditDetails, onDelete, onChangeBudget } = await setup(true);
    for (const name of [EDIT, DELETE]) {
      const row = screen.getByRole('button', { name });
      expect(row).toBeDisabled();
      expect(within(row).getByText(name)).toHaveStyle({ color: lightTheme.textTertiary });
      expect(within(row).getByTestId('trip-menu-icon', { includeHiddenElements: true }).props.stroke).toBe(lightTheme.textTertiary);
      expect(StyleSheet.flatten(row.props.style).opacity).toBeUndefined();
    }
    expect(screen.getByText(OFFLINE_HINT)).toHaveStyle({ ...scale.caption, color: lightTheme.textSecondary });
    expect(screen.getByRole('button', { name: BUDGET })).toBeEnabled();

    await fireEvent.press(screen.getByRole('button', { name: EDIT }));
    await fireEvent.press(screen.getByRole('button', { name: DELETE }));
    expect(onEditDetails).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: BUDGET }));
    expect(onChangeBudget).toHaveBeenCalledTimes(1);
  });

  it('closes from the backdrop', async () => {
    const { onClose } = await setup(false);
    await fireEvent.press(within(screen.getByTestId('bottom-sheet-modal')).getByRole('button', { name: 'Zamknij' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('adds spacing[1] gap between the title and caption in each menu row', async () => {
    await setup(false);
    for (const title of [EDIT, BUDGET, DELETE]) {
      const column = screen.getByText(title).parent;
      expect(StyleSheet.flatten(column?.props.style)).toMatchObject({ flex: 1, gap: tokens.spacing[1] });
    }
  });

  it('forwards visible={false} to BottomSheet so it renders hidden when closed', async () => {
    await setup(false, equalMembers, undefined, false);
    expect(screen.queryByTestId('bottom-sheet')).toBeNull();
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    await setup(true, unequalMembers);
    expect(screen.queryByText('Trip')).toBeNull();
    expect(screen.getByRole('button', { name: 'Name and photo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Change budget' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Delete trip' })).toBeDisabled();
    expect(screen.getByText('A separate amount for each person')).toBeTruthy();
    expect(screen.getByText('You need internet to rename or delete the trip.')).toBeTruthy();
  });
});

// friends-edit step 7 (G): the entry to the screen of the trip's people, between the details and the budget.
describe('TripMenuSheet: people row (friends-edit step 7)', () => {
  const PEOPLE = 'Osoby w podróży';

  it('has the row between "Nazwa i zdjęcie" and "Zmień budżet", with its caption and an icon', async () => {
    await setup(false);
    const labels = screen.getAllByRole('button').map((row) => row.props.accessibilityLabel);
    expect(labels.filter((label) => [EDIT, PEOPLE, BUDGET].includes(label))).toEqual([EDIT, PEOPLE, BUDGET]);
    const row = screen.getByRole('button', { name: PEOPLE });
    expect(within(row).getByText('Dodaj, usuń albo zmień zainteresowania')).toBeTruthy();
    expect(row.props.accessibilityHint).toBe('Dodaj, usuń albo zmień zainteresowania');
    expect(within(row).getByTestId('trip-menu-icon', { includeHiddenElements: true })).toBeTruthy();
  });

  it('asks the screen to open the people on press', async () => {
    const { onEditPeople } = await setup(false);
    await fireEvent.press(screen.getByRole('button', { name: PEOPLE }));
    expect(onEditPeople).toHaveBeenCalledTimes(1);
  });

  it('stays enabled offline: the list is still shown there, and the screen explains what it cannot do', async () => {
    const { onEditPeople } = await setup(true);
    const row = screen.getByRole('button', { name: PEOPLE });
    expect(row.props.accessibilityState?.disabled).toBeFalsy();
    await fireEvent.press(row);
    expect(onEditPeople).toHaveBeenCalledTimes(1);
  });
});
