import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';
import { components, radii, spacing, typography } from '@/theme/tokens';

const { timeline } = components;

// "Krok 2 z 4" + the route-style progress of the new-trip mockups (NewTrip1.dc.html): one node per step joined by dashed
// lines; finished steps and passed lines are primary (D42), the current one is larger with a soft ring, later ones are outlined.
// Optional `labels` name the steps under the track (one per step), as in the mockup.
export function StepIndicator({ current, total, labels }: { current: number; total: number; labels?: string[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const label = t('newTrip.step', { current, total });

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 1, max: total, now: current }}
      style={{ gap: spacing[2] }}
    >
      {/* Hidden from screen readers: the progressbar announces the same label once. */}
      <Text aria-hidden style={[typography.scale.label, { color: theme.textSecondary }]}>
        {label}
      </Text>
      <View aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1], paddingHorizontal: spacing[1] }}>
        {Array.from({ length: total }, (_, index) => {
          const step = index + 1;
          const isCurrent = step === current;
          const done = step < current;
          const size = isCurrent ? timeline.currentNodeSize : timeline.confirmedNodeSize;
          const dot = (
            <View
              testID={isCurrent ? 'step-indicator-current' : done ? 'step-indicator-done' : 'step-indicator-todo'}
              style={{
                width: size,
                height: size,
                borderRadius: size / 2,
                borderWidth: isCurrent ? 0 : timeline.confirmedNodeOutline,
                borderColor: done ? theme.primary : theme.border,
                backgroundColor: isCurrent ? theme.primary : done ? theme.primary : theme.surface,
              }}
            />
          );
          return (
            <Fragment key={step}>
              {index > 0 && (
                <View
                  testID="step-indicator-line"
                  style={{
                    flex: 1,
                    borderTopWidth: timeline.railWidth,
                    // Passed segments are solid primary, upcoming ones dashed (NewTrip2/3 mockups).
                    ...(step <= current ? { borderStyle: 'solid', borderColor: theme.primary } : { borderStyle: 'dashed', borderColor: theme.border }),
                  }}
                />
              )}
              {isCurrent ? (
                // The soft ring of the current step, drawn outside the dot like the mockup's box-shadow.
                <View
                  testID="step-indicator-ring"
                  style={{ padding: timeline.currentNodeRing, borderRadius: radii.pill, backgroundColor: theme.primarySoft, margin: -timeline.currentNodeRing }}
                >
                  {dot}
                </View>
              ) : (
                dot
              )}
            </Fragment>
          );
        })}
      </View>
      {labels && (
        <View testID="step-indicator-labels" aria-hidden style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {labels.map((name, index) => (
            <Text
              key={name}
              style={[
                typography.scale.caption,
                index + 1 === current
                  ? { fontFamily: typography.family.inter600, fontWeight: '600', color: theme.textPrimary }
                  : { color: theme.textSecondary },
              ]}
            >
              {name}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}
