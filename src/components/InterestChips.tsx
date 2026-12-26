import { useTranslation } from 'react-i18next';
import { Keyboard, Text, View } from 'react-native';

import { INTEREST_GROUPS, InterestGroupSchema, type InterestGroup, type InterestTag } from '@/schemas';
import { components, spacing, typography, type InterestCategory } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Chip } from './Chip';
import { INTEREST_ICONS } from './interest-icons';

type Props = {
  selected: readonly InterestTag[];
  onChange: (selected: InterestTag[]) => void;
  disabled?: boolean;
  /** An icon in front of each unselected interest (the friend sheets); the check mark takes its place when selected. */
  icons?: boolean;
};

const { chip } = components;

// D6 / D18: our interest groups wear the Alpine interest colours; the labels stay ours.
export const GROUP_CATEGORY: Record<InterestGroup, InterestCategory> = {
  food: 'food',
  culture: 'culture',
  nature: 'nature',
  fun: 'nightlife',
  relax: 'chill',
  active: 'adventure',
};

// The 17 interests as toggle chips in 6 groups (D11, D32), shared by the friends step and the profile setup.
export function InterestChips({ selected, onChange, disabled = false, icons = false }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();

  function toggle(interest: InterestTag) {
    // theme-split D11: the scroll view lets the first tap through, so the keyboard is closed here, along the way.
    Keyboard.dismiss();
    onChange(selected.includes(interest) ? selected.filter((current) => current !== interest) : [...selected, interest]);
  }

  return (
    <View style={{ gap: spacing[3] }}>
      {InterestGroupSchema.options.map((group) => (
        <View key={group} style={{ gap: spacing[2] }}>
          <Text style={[typography.scale.label, { color: theme.textSecondary }]}>{t(`interestGroups.${group}`)}</Text>
          {/* rowGap = touch target (48) - chip height (36): the 48dp touch areas of two wrapped rows touch, never overlap. */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: chip.hitHeight - chip.visualHeight, columnGap: spacing[2] }}>
            {INTEREST_GROUPS[group].map((interest) => (
              <Chip
                key={interest}
                label={t(`interests.${interest}`)}
                selected={selected.includes(interest)}
                category={GROUP_CATEGORY[group]}
                disabled={disabled}
                icon={icons ? INTEREST_ICONS[interest] : undefined}
                onToggle={() => toggle(interest)}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
