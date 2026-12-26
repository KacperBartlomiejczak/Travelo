import { fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, StyleSheet } from 'react-native';

import { InterestChips } from '@/components/InterestChips';
import i18n from '@/i18n';
import { INTEREST_GROUPS, InterestGroupSchema, InterestTagSchema, type InterestTag } from '@/schemas';
import { darkTheme, lightTheme } from '@/theme/theme';
import { components, interestColors, spacing, typography } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

const GROUP_LABELS = ['Zabawa', 'Natura', 'Kultura', 'Jedzenie', 'Aktywnie', 'Relaks i inne'];

describe('InterestChips (extracted from FriendCard, auth-onboarding step 8)', () => {
  it('shows the 6 groups, in order, each with its label', async () => {
    await render(<InterestChips selected={[]} onChange={() => {}} />);
    expect(InterestGroupSchema.options).toHaveLength(6);
    for (const label of GROUP_LABELS) expect(screen.getByText(label)).toBeTruthy();
    const shown = screen.getAllByText(new RegExp(`^(${GROUP_LABELS.join('|')})$`)).map((node) => node.props.children);
    expect(shown).toEqual(GROUP_LABELS);
  });

  it('shows the 17 interests as chips, none selected when nothing is', async () => {
    await render(<InterestChips selected={[]} onChange={() => {}} />);
    expect(InterestTagSchema.options).toHaveLength(17);
    expect(Object.values(INTEREST_GROUPS).flat()).toHaveLength(17);
    expect(screen.getAllByRole('checkbox')).toHaveLength(17);
    expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0);
    expect(screen.getByRole('checkbox', { name: 'Muzea' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Aquaparki i parki rozrywki' })).toBeTruthy();
  });

  it('marks the selected interests as checked', async () => {
    await render(<InterestChips selected={['museums', 'beaches']} onChange={() => {}} />);
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(2);
    expect(screen.getByRole('checkbox', { name: 'Muzea', checked: true })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Plaże', checked: true })).toBeTruthy();
  });

  it('adds an interest to the end of the selection when it is pressed', async () => {
    const onChange = jest.fn<void, [InterestTag[]]>();
    await render(<InterestChips selected={['museums']} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Plaże' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(['museums', 'beaches']);
  });

  it('removes a selected interest when it is pressed again', async () => {
    const onChange = jest.fn<void, [InterestTag[]]>();
    await render(<InterestChips selected={['museums', 'beaches']} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Muzea' }));
    expect(onChange).toHaveBeenCalledWith(['beaches']);
  });

  // theme-split D11: the first tap toggles the chip (the scroll view lets it through) and the keyboard closes along the way.
  it('closes the keyboard when a chip is pressed, and still toggles the chip', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    const onChange = jest.fn<void, [InterestTag[]]>();
    await render(<InterestChips selected={['museums']} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Plaże' }));
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(['museums', 'beaches']);
    dismiss.mockRestore();
  });

  it('can be disabled: no chip reacts', async () => {
    const onChange = jest.fn();
    await render(<InterestChips selected={['museums']} onChange={onChange} disabled />);
    for (const chip of screen.getAllByRole('checkbox')) expect(chip).toBeDisabled();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Plaże' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  // coderabbit-pr21-fixes A3: a chip has a 48dp touch target around its visual height (4dp slop above and below), so the rows
  // must be touchHeight - visualHeight apart, otherwise the touch areas of two wrapped rows overlap.
  it('keeps wrapped chip rows far enough apart that their 48dp touch areas do not overlap', async () => {
    const { chip } = components;
    await render(<InterestChips selected={[]} onChange={() => {}} />);
    const target = screen.getByRole('checkbox', { name: 'Muzea' });
    const row = target.parent;
    const style = StyleSheet.flatten(row?.props.style);
    expect(style.flexWrap).toBe('wrap');
    expect(style.rowGap).toBe(chip.hitHeight - chip.visualHeight);
    expect(style.rowGap).toBe(chip.hitHeight - chip.visualHeight);
    expect(style.columnGap).toBe(spacing[2]);
    expect(style.gap).toBeUndefined();
  });

  it('labels each group in label textSecondary', async () => {
    await render(<InterestChips selected={[]} onChange={() => {}} />);
    expect(screen.getByText('Zabawa')).toHaveStyle({ ...typography.scale.label, color: lightTheme.textSecondary });
  });

  it('uses the dark colors in dark mode', async () => {
    await render(<InterestChips selected={['museums']} onChange={() => {}} />, { wrapper: DarkThemeScope });
    expect(screen.getByText('Zabawa')).toHaveStyle({ color: darkTheme.textSecondary });
    expect(screen.getByRole('checkbox', { name: 'Muzea' })).toHaveStyle({ backgroundColor: interestColors.culture.dark.background });
  });

  // D6: fun -> nightlife, relax -> chill, active -> adventure; the others keep their name.
  it.each([
    ['museums', 'Muzea', 'culture'],
    ['beaches', 'Plaże', 'nature'],
    ['local_cuisine', 'Lokalna kuchnia', 'food'],
    ['nightlife', 'Imprezy i nocne życie', 'nightlife'],
    ['spa_wellness', 'Spa i wellness', 'chill'],
    ['water_sports', 'Sporty wodne', 'adventure'],
  ] as const)('colours the selected %s chip as %s', async (tag, name, category) => {
    await render(<InterestChips selected={[tag]} onChange={() => {}} />);
    expect(screen.getByRole('checkbox', { name })).toHaveStyle({ backgroundColor: interestColors[category].light.background });
  });

  it('speaks English on an English phone', async () => {
    await i18n.changeLanguage('en');
    await render(<InterestChips selected={[]} onChange={() => {}} />);
    expect(screen.getByText('Fun')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Museums' })).toBeTruthy();
  });
});

describe('InterestChips icons (friends-edit step 5)', () => {
  const icons = () => screen.queryAllByTestId('chip-icon', { includeHiddenElements: true });

  it('shows no icons by default (profile and other users are unchanged)', async () => {
    await render(<InterestChips selected={[]} onChange={() => {}} />);
    expect(icons()).toHaveLength(0);
  });

  it('with icons: every unselected chip has its icon and a selected one has the check mark instead', async () => {
    await render(<InterestChips icons selected={['museums', 'beaches']} onChange={() => {}} />);
    expect(icons()).toHaveLength(15);
    expect(screen.getAllByTestId('chip-check', { includeHiddenElements: true })).toHaveLength(2);
  });

  it('with icons: all 17 chips carry an icon when nothing is selected', async () => {
    await render(<InterestChips icons selected={[]} onChange={() => {}} />);
    expect(icons()).toHaveLength(17);
  });

  it('with icons: names, state and toggling are the same as without', async () => {
    const onChange = jest.fn();
    await render(<InterestChips icons selected={['museums']} onChange={onChange} />);
    expect(screen.getByRole('checkbox', { name: 'Muzea', checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Plaże' }));
    expect(onChange).toHaveBeenCalledWith(['museums', 'beaches']);
  });
});
