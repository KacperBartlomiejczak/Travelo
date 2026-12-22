import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { PickedFor } from '@/features/plan/PickedFor';
import i18n from '@/i18n';
import { colors, tokens } from '@/theme/tokens';

const people = [{ key: 'owner', name: 'Kacper', initial: 'K' }];

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

describe('PickedFor', () => {
  it('shows a caption left of the avatars, the pair aligned to the end', async () => {
    await render(<PickedFor people={people} />);
    const label = screen.getByText('Wybrane dla', { includeHiddenElements: true });
    expect(label).toHaveStyle({ ...tokens.typography.scale.caption, color: colors.light.textSecondary, flexShrink: 1 });
    expect(label.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByTestId('picked-for').props.style)).toEqual({
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-end',
      gap: tokens.spacing[2],
    });
    const order = JSON.stringify(screen.toJSON());
    expect(order.indexOf('Wybrane dla')).toBeLessThan(order.indexOf('avatar-group-item-0'));
  });

  it('is read once: the visible label is hidden, the avatar group says it', async () => {
    await render(<PickedFor people={people} />);
    expect(screen.queryByText('Wybrane dla')).toBeNull();
    expect(screen.getAllByLabelText('Wybrane dla: Kacper')).toHaveLength(1);
  });

  it('renders nothing without people', async () => {
    await render(<PickedFor people={[]} />);
    expect(screen.toJSON()).toBeNull();
  });
});
