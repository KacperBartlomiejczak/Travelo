import { Fragment, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useTheme } from '@/theme/useTheme';
import { components, motion, radii, spacing, typography } from '@/theme/tokens';

const { timeline } = components;

// "Krok 2 z 4" + the route-style progress of the new-trip mockups (NewTrip1.dc.html): one node per step joined by dashed
// lines; finished steps and passed lines are primary (D42), the current one is larger with a soft ring, later ones are outlined.
// Optional `labels` name the steps under the track (one per step), as in the mockup.
export function StepIndicator({ current, total, labels }: { current: number; total: number; labels?: string[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const label = t('newTrip.step', { current, total });
  const reduceMotion = useReduceMotion();
  const previous = useRef(current);
  // True after a forward step: the line to the current step is drawn dashed with a solid overlay filling it from the left.
  const [filling, setFilling] = useState(false);
  const fill = useSharedValue(1);
  const nodeScale = useSharedValue(1);
  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  const nodeStyle = useAnimatedStyle(() => ({ transform: [{ scale: nodeScale.value }] }));

  useEffect(() => {
    const prev = previous.current;
    previous.current = current;
    // First render (initial values are the final state) or a re-run without a step change: leave a running fill alone.
    if (current === prev) return;
    // Backward, an unanswered or reduced-motion system: final state instantly (design-context §7.3).
    if (current < prev || reduceMotion !== false) {
      setFilling(false);
      fill.set(1);
      nodeScale.set(1);
      return;
    }
    const config = { duration: motion.duration.standard, easing: Easing.bezier(...motion.easing.easeOutStrong) };
    setFilling(true);
    fill.set(0);
    fill.set(withTiming(1, config));
    nodeScale.set(motion.enterScale);
    nodeScale.set(withTiming(1, config));
  }, [current, reduceMotion, fill, nodeScale]);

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
                    ...(step <= current && !(filling && isCurrent)
                      ? { borderStyle: 'solid', borderColor: theme.primary }
                      : { borderStyle: 'dashed', borderColor: theme.border }),
                  }}
                >
                  {filling && isCurrent && (
                    // Sits on the border (outside the padding box), grows from the left edge.
                    <Animated.View
                      testID="step-indicator-fill"
                      style={[
                        { position: 'absolute', left: 0, right: 0, top: -timeline.railWidth, height: timeline.railWidth, backgroundColor: theme.primary, transformOrigin: 'left' },
                        fillStyle,
                      ]}
                    />
                  )}
                </View>
              )}
              {isCurrent ? (
                // The soft ring of the current step, drawn outside the dot like the mockup's box-shadow.
                <Animated.View
                  testID="step-indicator-ring"
                  style={[{ padding: timeline.currentNodeRing, borderRadius: radii.pill, backgroundColor: theme.primarySoft, margin: -timeline.currentNodeRing }, nodeStyle]}
                >
                  {dot}
                </Animated.View>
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
