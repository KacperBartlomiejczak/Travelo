import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react-native';
import { KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type PanResponderGestureState, type PanResponderInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { IconButton } from '@/components/IconButton';
import { shouldClose } from '@/components/sheetGesture';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  visible: boolean;
  title: string;
  /** Optional caption under the title and an element before it (TripMenu.dc.html: cover · name/dates · X). */
  subtitle?: string;
  leading?: ReactNode;
  onClose: () => void;
  dismissible?: boolean;
  onDismissed?: () => void; // the Modal is gone, so the caller may present another one (iOS cannot present during a dismissal)
  /** Pinned under the content, above the keyboard and the home indicator; the content then scrolls on its own. */
  footer?: ReactNode;
  children: ReactNode;
};

const { bottomSheet } = tokens.components;
const { motion } = tokens;
const easeOutStrong = motion.easing.easeOutStrong;
const UPWARD_DAMPING = 0.15; // initial rubber-band resistance when dragging upward past rest
const MAX_UPWARD_OFFSET = 24; // asymptotic cap (dp) so the sheet never detaches from the bottom edge

// Mostly vertical drag: downward follows the finger 1:1; upward applies asymptotic rubber-band resistance.
const isVerticalDrag = (gesture: PanResponderGestureState) => Math.abs(gesture.dy) > Math.abs(gesture.dx);
const dragOffset = (gesture: PanResponderGestureState) => {
  if (!isVerticalDrag(gesture)) return 0;
  if (gesture.dy >= 0) return gesture.dy;
  const absDy = -gesture.dy;
  return -(MAX_UPWARD_OFFSET * UPWARD_DAMPING * absDy) / (MAX_UPWARD_OFFSET + UPWARD_DAMPING * absDy);
};

// Bottom sheet (DESIGN §8.10): 24dp top corners, at most 90 % of the screen, a handle, a title row with a close button,
// closed by that button, a swipe down, a backdrop tap or the system back button. Motion runs on Reanimated (UI thread): it
// slides in over `motion.sheet.open` and out over `motion.sheet.close`, both `easeOutStrong`; with reduce motion it fades
// over at most `motion.reducedMaxDuration`, without vertical travel. The sheet follows a finger dragged down from its
// header (trip-edit-menu D18) and springs back (`motion.spring.gentle`, with the finger's velocity) unless the release, projected with its momentum
// (P31-a, `sheetGesture.ts`), passes half the sheet; a swipe close then slides out on a spring carrying that velocity. With `dismissible={false}` (a delete
// is in flight) none of the three closes it: the backdrop and back button do nothing and a swipe always springs back.
export function BottomSheet({ visible, title, subtitle, leading, onClose, dismissible = true, onDismissed, footer, children }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // DESIGN §7.3: treat null (pending OS answer) as reduced motion so motion-sensitive users never see a slide flash.
  const reduceMotion = useReduceMotion() !== false;
  const offset = useSharedValue(0); // how far the sheet is dragged from rest
  const progress = useSharedValue(0); // 0 = off screen, 1 = at rest
  const sheetHeight = useSharedValue(0); // measured sheet height via onLayout; falls back to windowHeight before first layout
  // The Modal stays mounted after `visible` turns false until the slide-out has finished.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  const open = visible || mounted;
  const closeVelocity = useRef(0); // dp/s of the swipe that closed the sheet; 0 for the button, backdrop and back
  useEffect(() => {
    // Reduced motion (DESIGN §8.10, §7.3): the same progress drives an opacity fade instead of a slide, capped at reducedMaxDuration.
    const base = visible ? motion.sheet.open : motion.sheet.close;
    const duration = reduceMotion ? Math.min(base, motion.reducedMaxDuration) : base;
    const velocity = visible ? 0 : closeVelocity.current;
    closeVelocity.current = 0;
    const done = (finished?: boolean) => {
      if (finished && !visible) scheduleOnRN(setMounted, false);
    };
    // A new animation on the same value cancels the running one, which then reports finished = false (no unmount).
    if (velocity !== 0 && !reduceMotion) {
      const travel = sheetHeight.get() > 0 ? sheetHeight.get() : windowHeight;
      progress.set(withSpring(0, { ...motion.spring.gentle, velocity: -velocity / travel }, done));
    } else progress.set(withTiming(visible ? 1 : 0, { duration, easing: Easing.bezier(...easeOutStrong) }, done));
  }, [visible, reduceMotion, progress, sheetHeight, windowHeight]);
  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const sheetStyle = useAnimatedStyle(() => {
    const travel = sheetHeight.value > 0 ? sheetHeight.value : windowHeight;
    return {
      transform: [{ translateY: offset.value }, { translateY: reduceMotion ? 0 : (1 - progress.value) * travel }],
      opacity: reduceMotion ? progress.value : 1,
    };
  });
  // The gesture lives as long as the sheet: callers pass new inline lambdas, and a PanResponder rebuilt on every render
  // would lose its state in the middle of a drag. So it is created once, after the first render (the handlers read the
  // latest values from a ref when they run, which React only allows outside of render).
  const latest = useRef({ onClose, dismissible, reduceMotion, onDismissed, offset, sheetHeight, windowHeight });
  useEffect(() => {
    latest.current = { onClose, dismissible, reduceMotion, onDismissed, offset, sheetHeight, windowHeight };
  }, [onClose, dismissible, reduceMotion, onDismissed, offset, sheetHeight, windowHeight]);
  const dismiss = () => {
    closeVelocity.current = 0; // a swipe close the parent ignored must not carry its velocity into this one
    if (dismissible) onClose();
  };
  useEffect(() => {
    if (visible) offset.set(0); // a sheet that was swiped closed opens at its resting place
  }, [visible, offset]);
  // iOS reports the dismissal through Modal's onDismiss; Android's is unreliable, so there it fires when `visible` turns false.
  const wasVisible = useRef(visible);
  useEffect(() => {
    if (wasVisible.current && !visible && Platform.OS !== 'ios') latest.current.onDismissed?.();
    wasVisible.current = visible;
  }, [visible]);
  const [swipe, setSwipe] = useState<PanResponderInstance | null>(null);
  useEffect(() => {
    // The JS-thread responder writes the shared value; the UI thread draws it. Released early: a spring with no overshoot.
    const settle = (velocity = 0) => {
      latest.current.offset.set(latest.current.reduceMotion ? 0 : withSpring(0, { ...motion.spring.gentle, velocity }));
    };
    setSwipe(
      PanResponder.create({
        // The touch must be claimed at its start: RN's Modal host view claims every touch that nothing below it claims,
        // and once it is the responder, the responder system never asks its descendants about a move.
        onStartShouldSetPanResponder: (_, gesture) => gesture.numberActiveTouches <= 1,
        onPanResponderMove: (_, gesture) => {
          if (gesture.numberActiveTouches > 1) return;
          latest.current.offset.set(dragOffset(gesture));
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.numberActiveTouches > 1) {
            settle();
            return;
          }
          const { dismissible: canClose, sheetHeight: measured, windowHeight: height } = latest.current;
          const velocity = isVerticalDrag(gesture) ? gesture.vy * 1000 : 0; // PanResponder reports dp/ms
          const offsetNow = dragOffset(gesture);
          if (canClose && offsetNow > 0 && shouldClose(offsetNow, velocity, measured.get() > 0 ? measured.get() : height)) {
            closeVelocity.current = velocity;
            if (latest.current.reduceMotion) latest.current.offset.set(0); // the fade-out has no vertical travel
            latest.current.onClose();
          } else settle(velocity);
        },
        onPanResponderTerminate: () => settle(),
      }),
    );
  }, []);

  return (
    <Modal testID="bottom-sheet-modal" visible={open} transparent animationType="none" onRequestClose={dismiss} onDismiss={() => latest.current.onDismissed?.()} statusBarTranslucent>
      {/* wizard-keyboard D5: `padding` on both platforms. Android's window resize does not reach an edge-to-edge dialog, and
          the translucent modal starts at the top of the window like the keyboard's coordinates, so no offset is needed.
          The scrim is absolutely positioned, so it fills the whole window (keyboard padding included) and lies under the
          sheet, which is pushed to the bottom; dimming also covers the gaps beside the rounded top corners. */}
      <KeyboardAvoidingView testID="bottom-sheet-keyboard" behavior="padding" style={styles.frame}>
        <Animated.View style={[StyleSheet.absoluteFill, scrimStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            // With the close button in the header, the scrim is only a touch target: one "close" for screen readers.
            aria-hidden={dismissible}
            onPress={dismiss}
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.sheetScrim }]}
          />
        </Animated.View>
        <Animated.View
          testID="bottom-sheet"
          accessibilityViewIsModal
          onLayout={(event) => {
            const nextHeight = event.nativeEvent.layout.height;
            if (nextHeight > 0) sheetHeight.set(nextHeight);
          }}
          style={[
            sheetStyle,
            {
            maxHeight: `${Math.round(bottomSheet.maxHeightRatio * 100)}%`,
            width: '100%',
            maxWidth: tokens.layout.maxContentWidth,
            alignSelf: 'center',
            borderTopLeftRadius: bottomSheet.radius,
            borderTopRightRadius: bottomSheet.radius,
            backgroundColor: theme.surfaceElevated,
            paddingTop: bottomSheet.topPadding,
            paddingHorizontal: bottomSheet.contentPadding,
            paddingBottom: insets.bottom + tokens.spacing[4],
            gap: tokens.spacing[4],
            ...theme.elevation.level3, // mockup: the sheet floats at level 3 (a border in dark mode)
            },
          ]}
        >
          {/* The drag area is the whole header: a View with only layout styles is flattened away (ViewShadowNode.cpp), and then
              only its children that are native views, here the 36 × 4 handle, would receive touches. `collapsable={false}`
              (and the testID, which also makes it a native view) keeps the header one, so a touch anywhere on it reaches its
              handlers. It claims the touch at its start (`onStartShouldSetPanResponder`) because RN's Modal host claims every
              touch that nothing below it claims. The close button below claims its own touch first. */}
          <View testID="bottom-sheet-header" collapsable={false} {...swipe?.panHandlers} style={{ gap: tokens.spacing[4] }}>
            <View
              testID="bottom-sheet-handle"
              aria-hidden
              style={{
                alignSelf: 'center',
                width: bottomSheet.handleWidth,
                height: bottomSheet.handleHeight,
                borderRadius: tokens.radii.pill,
                backgroundColor: tokens.neutral[400],
              }}
            />
            <View testID="bottom-sheet-title-row" style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[3] }}>
              {leading}
              <View style={{ flex: 1, gap: tokens.spacing[1] / 2 }}>
                <Text accessibilityRole="header" style={[tokens.typography.scale.h4, { color: theme.textPrimary }]}>
                  {title}
                </Text>
                {subtitle !== undefined && <Text style={[tokens.typography.scale.caption, { color: theme.textSecondary }]}>{subtitle}</Text>}
              </View>
              {dismissible && <IconButton icon={X} label={t('common.close')} onPress={dismiss} />}
            </View>
          </View>
          {footer === undefined ? (
            children
          ) : (
            <>
              {/* `handled`: a tap on a chip or button works with the keyboard open, without closing it first. */}
              <ScrollView testID="bottom-sheet-scroll" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }}>
                {children}
              </ScrollView>
              <View
                style={{
                  marginHorizontal: -bottomSheet.contentPadding,
                  paddingHorizontal: bottomSheet.contentPadding,
                  paddingTop: tokens.spacing[3],
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: theme.border,
                }}
              >
                {footer}
              </View>
            </>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, justifyContent: 'flex-end' },
});
