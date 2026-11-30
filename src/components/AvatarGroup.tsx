import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Person = {
  key: string;
  name: string;
  initial: string;
  // shortcut: ignored since D15, removed with PlanResult in step 17
  colorIndex?: number;
  photoUri?: string;
};

type Props = {
  people: Person[];
  testID?: string;
};

const { avatar } = tokens.components;
const dimension = avatar.sm;

// AvatarStack (DESIGN §8.7, alpine.css `.av-24`): the first 4 sm avatars overlap with a surface ring, the rest collapse
// into one `+N` chip. The group is a single accessibility element naming everyone, so the children are hidden.
export function AvatarGroup({ people, testID }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  if (people.length === 0) return null;

  const visible = people.slice(0, avatar.stackMaxVisible);
  const extra = people.length - visible.length;
  const ring = {
    borderWidth: avatar.borderWidth,
    borderColor: theme.surface,
    borderRadius: dimension / 2 + avatar.borderWidth,
  };

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={t('a11y.avatarGroup', { names: people.map((person) => person.name).join(', ') })}
      style={{ flexDirection: 'row', alignItems: 'center' }}
    >
      {visible.map((person, index) => (
        <View
          key={person.key}
          testID={`avatar-group-item-${index}`}
          aria-hidden
          style={[ring, index > 0 && { marginLeft: -avatar.stackOverlap }]}
        >
          <Avatar name={person.name} initial={person.initial} photoUri={person.photoUri} size="sm" />
        </View>
      ))}
      {extra > 0 && (
        <View
          testID="avatar-group-more"
          aria-hidden
          style={[
            ring,
            {
              marginLeft: -avatar.stackOverlap,
              width: dimension + 2 * avatar.borderWidth,
              height: dimension + 2 * avatar.borderWidth,
              backgroundColor: theme.surfaceTertiary,
              alignItems: 'center',
              justifyContent: 'center',
            },
          ]}
        >
          <Text style={[tokens.typography.scale.label, { color: theme.textSecondary }]}>{`+${extra}`}</Text>
        </View>
      )}
    </View>
  );
}
