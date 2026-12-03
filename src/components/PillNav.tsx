import type { LucideIcon } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { useReduceMotion } from "@/hooks/useReduceMotion";
import { usePillBottomOffset } from "@/features/nav/usePillClearance";
import { components, focusRing, iconography, layout, motion, radii, semantic, spacing, typography } from "@/theme/tokens";
import { useTheme } from "@/theme/useTheme";

import { usePressScale } from "./usePressScale";

export type PillNavItem = { key: string; label: string; Icon: LucideIcon };

type Props = {
  items: PillNavItem[];
  activeKey: string;
  onSelect: (key: string) => void;
};

const [x1, y1, x2, y2] = motion.easing.easeOutStrong;

const { pillHeight, inset, borderWidth, iconSize, elevationLevel, iconAreaWidth, iconAreaHeight, labelGap } = components.tabBar;

// Floating tab pill (DESIGN §8.11, handoff README decision 2, D13): 64 dp high, 16 dp from the sides and the bottom,
// surfaceElevated with a 1 px border and elevation 2. Four equal tabs, each a 56x30 icon area over an always visible
// label; the active tab has a primarySoft icon area and primary colors.
export function PillNav({ items, activeKey, onSelect }: Props) {
  const bottom = usePillBottomOffset();
  const theme = useTheme();
  return (
    <View
      testID="pill-nav-container"
      pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, bottom, paddingHorizontal: inset, alignItems: "center" }}
    >
      <View
        testID="pill-nav"
        // Remount on a theme change: Android keeps a stale square shadow outline when elevation/border change in place.
        key={theme.mode}
        style={{
          flexDirection: "row",
          alignItems: "center",
          width: "100%",
          maxWidth: layout.maxContentWidth,
          minHeight: pillHeight,
          padding: spacing[1],
          borderRadius: radii.pill,
          backgroundColor: theme.surfaceElevated,
          borderWidth,
          borderColor: theme.border,
          ...theme.elevation[elevationLevel],
        }}
      >
        {items.map((item) => (
          <PillNavTab key={item.key} item={item} selected={item.key === activeKey} onPress={() => onSelect(item.key)} />
        ))}
      </View>
    </View>
  );
}

type TabProps = { item: PillNavItem; selected: boolean; onPress: () => void };

function PillNavTab({ item, selected, onPress }: TabProps) {
  const { Icon, label, key } = item;
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.chip);
  const color = selected ? theme.primary : theme.textTertiary;
  // M3 (decision 71): the tab that becomes active grows its icon area and label from enterScale to 1; the one left switches
  // instantly. Rest state is always 1, so the first render and reduced motion (or not yet known) show no motion.
  const reduceMotion = useReduceMotion() !== false;
  const grow = useSharedValue(1);
  const wasSelected = useRef(selected);
  useEffect(() => {
    if (wasSelected.current === selected) return;
    wasSelected.current = selected;
    if (!selected || reduceMotion) return;
    grow.value = motion.enterScale;
    grow.value = withTiming(1, { duration: motion.duration.standard, easing: Easing.bezier(x1, y1, x2, y2) });
  }, [selected, reduceMotion, grow]);
  const growStyle = useAnimatedStyle(() => ({ transform: [{ scale: grow.value }] }));
  return (
    <Animated.View style={[{ flex: 1, alignSelf: "stretch" }, motionStyle]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...pressHandlers}
        style={{
          flex: 1,
          // The pill's height minus its padding and border: the tab fills it, so the hit area is far above 48 dp.
          minHeight: layout.touchTarget,
          alignSelf: "stretch",
          alignItems: "center",
          justifyContent: "center",
          gap: labelGap,
          borderRadius: radii.pill,
          ...(focused && {
            outlineStyle: "solid",
            outlineWidth: focusRing.width,
            outlineColor: semantic[focusRing.color][theme.mode],
            outlineOffset: -focusRing.width,
          }),
        }}
      >
        {({ pressed }) => (
          <>
            <Animated.View
              testID={`pill-nav-area-${key}`}
              style={[{
                width: iconAreaWidth,
                height: iconAreaHeight,
                borderRadius: radii.pill,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: selected ? theme.primarySoft : pressed ? theme.surfaceSecondary : "transparent",
              }, growStyle]}
            >
              <Icon
                testID={`pill-nav-icon-${key}`}
                size={iconSize}
                strokeWidth={iconography.strokeWidth}
                color={color}
              />
            </Animated.View>
            <Animated.Text numberOfLines={1} style={[typography.component.tabLabel, { color }, growStyle]}>
              {label}
            </Animated.Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}
