import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { GROUP_CATEGORY } from '@/components/InterestChips';
import { INTEREST_GROUPS, InterestGroupSchema, type InterestTag } from '@/schemas';
import { components, interestColors, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const categoryOf = (interest: InterestTag) =>
  GROUP_CATEGORY[InterestGroupSchema.options.find((group) => INTEREST_GROUPS[group].includes(interest)) ?? 'fun'];

const { chip } = components;

// The profile's interests as read-only chips (5A): the chip look without the toggle; editing is on the edit-profile screen.
export function InterestTags({ interests }: { interests: readonly InterestTag[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] }}>
      {interests.map((interest) => {
        const palette = interestColors[categoryOf(interest)][theme.mode];
        return (
          <View
            key={interest}
            style={{
              minHeight: chip.visualHeight,
              justifyContent: 'center',
              paddingHorizontal: chip.horizontalPadding,
              borderRadius: chip.radius,
              borderWidth: chip.borderWidth,
              borderColor: palette.border,
              backgroundColor: palette.background,
            }}
          >
            <Text style={[typography.scale.label, { color: palette.foreground }]}>{t(`interests.${interest}`)}</Text>
          </View>
        );
      })}
    </View>
  );
}
