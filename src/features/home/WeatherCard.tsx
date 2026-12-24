import {
  CalendarClock,
  ChevronDown,
  Clock,
  Cloud,
  CloudLightning,
  CloudMoon,
  CloudOff,
  CloudRain,
  CloudSun,
  Droplet,
  Moon,
  Snowflake,
  Sun,
  Umbrella,
  Wind,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { Card } from '@/components/Card';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { TextButton } from '@/components/TextButton';
import { usePressScale } from '@/components/usePressScale';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useWeather } from '@/hooks/useWeather';
import { destinationName, findAirport } from '@/lib/airport-search';
import type { WeatherCondition, WeatherHour } from '@/schemas';
import { partnerBrand, semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { formatShortDay } from './trip-overview';

const { spacing, typography, iconography, components, radii, layout, focusRing, motion } = tokens;

// Google Maps Platform: the name must stay exactly this, in every language.
const ATTRIBUTION = 'Google Maps';
// Weathernews must be credited in Japan and Korea, in their own language, whatever the app's language is.
const WEATHERNEWS: Record<string, string> = { JP: '気象データ提供：株式会社ウェザーニューズ', KR: '날씨 정보 제공: 웨더뉴스' };

const STRIP_HEIGHT = 148;
const SKELETON_WIDTH = 44;
// The curve rides in a band under the icon; labels sit just above their dot (Main.dc.html weather strip).
const CURVE_TOP = 57;
const CURVE_HEIGHT = 60;
const CURVE_MIN_Y = 26;
const CURVE_RANGE = 26;
const DOT_RADIUS = 3.5;
const RAIN_SHOWN_FROM = 30;
// Above this system font scale the drop beside the rain chance would run into the next hour; the percent alone stays.
const LARGE_TEXT_FROM = 1.15;

const ICONS: Record<WeatherCondition, { day: LucideIcon; night: LucideIcon }> = {
  clear: { day: Sun, night: Moon },
  partly_cloudy: { day: CloudSun, night: CloudMoon },
  cloudy: { day: Cloud, night: Cloud },
  wind: { day: Wind, night: Wind },
  rain: { day: CloudRain, night: CloudRain },
  thunderstorm: { day: CloudLightning, night: CloudLightning },
  snow: { day: Snowflake, night: Snowflake },
};

/** Whole degrees; string conversion prints Math.round(-0.4) = -0 as "0", so the card never says "-0°". */
const degrees = (value: number) => `${Math.round(value)}°`;

// The phone's own wall clock, "08:10".
const clock = (ms: number) => {
  const date = new Date(ms);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

const [x1, y1, x2, y2] = motion.easing.emphasis;
const focusOutline = (color: string) => ({
  outlineStyle: 'solid' as const,
  outlineWidth: focusRing.width,
  outlineOffset: -focusRing.width,
  outlineColor: color,
});

// One hour of the strip: a button with the chip press feedback and the same focus ring as the header.
function HourSlot({ testID, label, selected, height, onPress, children }: { testID: string; label: string; selected: boolean; height: number; onPress: () => void; children: ReactNode }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const press = usePressScale(motion.press.chip);
  return (
    <Animated.View style={[{ flex: 1, minWidth: 0, height }, press.style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[{ height, alignItems: 'center', paddingVertical: spacing[2], borderRadius: radii.md }, focused && focusOutline(semantic.info[theme.mode])]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

// The highlight behind the chosen hour; it slides (transform only) instead of jumping, and jumps under reduced motion.
function SelectionPill({ index, width, height, reduceMotion }: { index: number; width: number; height: number; reduceMotion: boolean }) {
  const theme = useTheme();
  const slot = useSharedValue(index);
  useEffect(() => {
    if (slot.get() === index) return;
    slot.set(reduceMotion ? index : withTiming(index, { duration: motion.duration.standard, easing: Easing.bezier(x1, y1, x2, y2) }));
  }, [index, reduceMotion, slot]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: slot.value * width }] }));
  return (
    <Animated.View
      testID="home-weather-pill"
      aria-hidden
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height,
          borderRadius: radii.md,
          borderWidth: components.card.borderWidth,
          borderColor: theme.primary,
          backgroundColor: theme.primarySoft,
        },
        style,
      ]}
    />
  );
}

type Props = {
  trip: { destination: string; startDate: string; endDate: string };
  /**
   * Asks the owner to keep the opened card in view: at the first measurement, again when loading has ended (or the retry's data
   * arrives) and once more when the opening has finished. Gets the card, its final height and when the tap was.
   */
  onReveal?: (card: ComponentRef<typeof View> | null, cardHeight: number, pressedAt: number) => void;
};

// Home weather card (home-weather): collapsed it shows the temperature, a tap opens the day in place.
export function WeatherCard({ trip, onReveal }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const weather = useWeather(trip);
  const reduceMotion = useReduceMotion() !== false;
  // The strip's text lines grow with the system font scale: the curve band moves down by the time and temperature lines' growth,
  // the temperature label moves up by its own, and the strip gets the missing height, so nothing touches at large text.
  const { fontScale } = useWindowDimensions();
  const growth = Math.max(0, fontScale - 1);
  const curveTop = CURVE_TOP + (typography.scale.caption.lineHeight + typography.scale.scheduleTime.lineHeight) * growth;
  const stripHeight = STRIP_HEIGHT + (2 * typography.scale.caption.lineHeight + typography.scale.scheduleTime.lineHeight) * growth;
  const labelLift = typography.scale.scheduleTime.lineHeight * growth;
  const [open, setOpen] = useState(false);
  // The body stays mounted while it closes; `open` is what the user asked for, `mounted` what is on screen.
  const [mounted, setMounted] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [stripWidth, setStripWidth] = useState(0);
  const tripKey = `${trip.destination}|${trip.startDate}|${trip.endDate}`;
  const [seenTrip, setSeenTrip] = useState(tripKey);
  // A card that is gone (the trip is over) comes back collapsed, like a new trip's.
  const gone = weather.status === 'none';
  if (seenTrip !== tripKey || (gone && (open || mounted || selected !== null))) {
    setSeenTrip(tripKey);
    setOpen(false);
    setMounted(false);
    setSelected(null);
  }
  const grow = useSharedValue(0); // 0..1 of the measured content height
  const fade = useSharedValue(0);
  const turn = useSharedValue(0); // 0..1 of half a turn
  const contentHeight = useSharedValue(0);
  const openRef = useRef(false);
  const headerHeight = useRef(0);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const openedAt = useRef<number | null>(null); // the tap that opened the card, while it is open
  const revealPending = useRef(false); // the owner has not yet been told the final height
  const onRevealRef = useRef(onReveal);
  useEffect(() => {
    onRevealRef.current = onReveal;
  }, [onReveal]);
  // An interrupted closing reports finished = false and never gets here; a late one while open is ignored.
  const settle = useCallback(() => {
    if (openRef.current) return;
    grow.set(0);
    contentHeight.set(0);
    setMounted(false);
  }, [grow, contentHeight]);
  // The platform may have clamped the first scroll while the body was still short: ask once more with the full height.
  const recheck = useCallback(() => {
    const height = contentHeight.get();
    if (!openRef.current || openedAt.current === null || height === 0) return;
    onRevealRef.current?.(cardRef.current, headerHeight.current + height, openedAt.current);
  }, [contentHeight]);
  useEffect(() => {
    openRef.current = open;
    const ease = Easing.bezier(x1, y1, x2, y2);
    const { standard } = motion.duration;
    const done = (finished?: boolean) => {
      if (finished) scheduleOnRN(open ? recheck : settle);
    };
    if (reduceMotion) {
      // No height or rotation motion: only the fade, never longer than the reduced limit; the height goes when it has faded.
      turn.set(open ? 1 : 0);
      if (open) grow.set(1);
      fade.set(withTiming(open ? 1 : 0, { duration: Math.min(open ? standard : motion.sheet.close, motion.reducedMaxDuration) }, done));
    } else if (open) {
      grow.set(withTiming(1, { duration: standard, easing: ease }, done));
      turn.set(withTiming(1, { duration: standard, easing: ease }));
      fade.set(withTiming(1, { duration: standard }));
    } else {
      grow.set(withTiming(0, { duration: motion.sheet.close, easing: ease }, done));
      turn.set(withTiming(0, { duration: motion.sheet.close, easing: ease }));
      fade.set(withTiming(0, { duration: motion.reducedMaxDuration }));
    }
  }, [open, reduceMotion, grow, fade, turn, settle, recheck]);
  const bodyStyle = useAnimatedStyle(() => ({ height: grow.value * contentHeight.value, opacity: fade.value }));
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  const { status, card } = weather;
  if (status === 'none') return null;

  // The hour on show: the chosen one while it still exists, else the headline hour (a refresh may have dropped it).
  const shown = status === 'data' && card ? (card.points.find((point) => point.time === selected) ?? card.headline) : null;

  // A retry brings a new height: the owner is told again when the data arrives.
  const retry = () => {
    if (open) revealPending.current = true;
    weather.retry();
  };

  const conditionText = (hour: WeatherHour) => t(`weather.conditions.${hour.condition === 'clear' && !hour.isDaytime ? 'clearNight' : hour.condition}`);
  const summary =
    shown ? `${degrees(shown.temperatureC)}, ${ATTRIBUTION}` : status === 'loading' ? t('weather.loading') : status === 'early' ? t('weather.soon') : t('weather.noData');

  let right: ReactNode;
  if (shown) {
    right = <Text style={[typography.scale.numericLarge, { color: theme.textPrimary }]}>{degrees(shown.temperatureC)}</Text>;
  } else if (status === 'loading') {
    right = (
      <View testID="home-weather-loading" aria-hidden>
        <SkeletonBlock width={SKELETON_WIDTH} height={24} radius={radii.sm} />
      </View>
    );
  } else {
    const Icon = status === 'early' ? CalendarClock : CloudOff;
    right = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
        <Icon aria-hidden size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={theme.textSecondary} />
        <Text style={[typography.scale.label, { color: theme.textSecondary }]}>{status === 'early' ? t('weather.soon') : t('weather.noData')}</Text>
      </View>
    );
  }

  const message = (title: string, hint?: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
      <View
        aria-hidden
        style={{ width: components.avatar.md, height: components.avatar.md, borderRadius: radii.pill, backgroundColor: theme.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}
      >
        {status === 'early' ? (
          <CalendarClock size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.icon} />
        ) : (
          <CloudOff size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.icon} />
        )}
      </View>
      <Text style={[typography.scale.body, { color: theme.textSecondary, flex: 1 }]}>
        <Text style={{ color: theme.textPrimary, fontFamily: typography.scale.bodyMedium.fontFamily }}>{title}</Text>
        {hint ? `\n${hint}` : ''}
      </Text>
    </View>
  );

  let body: ReactNode;
  if (shown && card) {
    const { headline, points, maxC, minC, rain } = card;
    const city = destinationName(trip.destination);
    const date = formatShortDay(headline.time, i18n.language);
    const during = weather.period.kind === 'during';
    const temps = points.map((point) => point.temperatureC);
    const hi = Math.max(...temps);
    const lo = Math.min(...temps);
    const yOf = (value: number) => CURVE_MIN_Y + (hi === lo ? CURVE_RANGE / 2 : ((hi - value) / (hi - lo)) * CURVE_RANGE);
    const step = stripWidth / points.length;
    const dots = points.map((point, index) => ({ x: step * (index + 0.5), y: yOf(point.temperatureC) }));
    const curve = dots.map((dot, index) => {
      if (index === 0) return `M${dot.x} ${dot.y}`;
      const mid = (dots[index - 1]!.x + dot.x) / 2;
      return `C${mid} ${dots[index - 1]!.y} ${mid} ${dot.y} ${dot.x} ${dot.y}`;
    });
    const weathernews = WEATHERNEWS[findAirport(trip.destination)?.countryCode ?? ''];
    body = (
      <View style={{ gap: spacing[3] }}>
        <View accessibilityLiveRegion="polite" style={{ gap: layout.tightGap }}>
          <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>
            {t(during ? 'weather.dayLine' : 'weather.firstDayLine', { city, date })}
          </Text>
          <Text style={[typography.scale.bodyMedium, { color: theme.textPrimary }]}>
            {t('weather.headline', { when: during && shown.time === headline.time ? t('weather.now') : shown.time.slice(11, 16), condition: conditionText(shown) })}
          </Text>
          <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>
            {t('weather.details', { feels: degrees(shown.feelsLikeC), max: degrees(maxC), min: degrees(minC) })}
          </Text>
        </View>
        <View
          testID="home-weather-strip"
          onLayout={(event: LayoutChangeEvent) => setStripWidth(event.nativeEvent.layout.width)}
          style={{ flexDirection: 'row', height: stripHeight }}
        >
          {stripWidth > 0 && points.some((point) => point.time === shown.time) && (
            <SelectionPill index={points.findIndex((point) => point.time === shown.time)} width={step} height={stripHeight} reduceMotion={reduceMotion} />
          )}
          {stripWidth > 0 && (
            <Svg testID="home-weather-curve" aria-hidden width={stripWidth} height={CURVE_HEIGHT} style={{ position: 'absolute', left: 0, top: curveTop }} pointerEvents="none">
              <Path d={curve.join(' ')} stroke={theme.primary} strokeWidth={iconography.strokeWidth} strokeLinecap="round" fill="none" />
              {dots.map((dot, index) => (
                <Circle key={points[index]!.time} cx={dot.x} cy={dot.y} r={DOT_RADIUS} fill={theme.primary} stroke={theme.surface} strokeWidth={iconography.strokeWidth} />
              ))}
            </Svg>
          )}
          {points.map((point, index) => {
            const Icon = ICONS[point.condition][point.isDaytime ? 'day' : 'night'];
            const chosen = point.time === shown.time;
            const time = point.time.slice(11, 16);
            return (
              <HourSlot
                key={point.time}
                testID={`home-weather-hour-${time}`}
                label={t('weather.hour', { time, condition: conditionText(point), temp: degrees(point.temperatureC), chance: point.rainChance })}
                selected={chosen}
                height={stripHeight}
                onPress={() => setSelected(point.time)}
              >
                <Text style={[typography.scale.caption, { color: chosen ? theme.textPrimary : theme.textSecondary, fontVariant: ['tabular-nums'] }]}>{time}</Text>
                <View style={{ marginTop: spacing[1] }}>
                  <Icon
                    testID={`home-weather-icon-${point.condition}-${point.isDaytime ? 'day' : 'night'}`}
                    aria-hidden
                    size={iconography.size.sm}
                    strokeWidth={iconography.strokeWidth}
                    color={theme.icon}
                  />
                </View>
                <Text
                  style={[
                    typography.scale.scheduleTime,
                    {
                      position: 'absolute',
                      top: curveTop + yOf(point.temperatureC) - CURVE_MIN_Y - labelLift,
                      left: 0,
                      right: 0,
                      paddingLeft: spacing[1], // balances the degree sign, so the number sits over its dot
                      textAlign: 'center',
                      color: theme.textPrimary,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {degrees(point.temperatureC)}
                </Text>
                {point.rainChance >= RAIN_SHOWN_FROM && (
                  <View style={{ position: 'absolute', bottom: spacing[2], flexDirection: 'row', alignItems: 'center', gap: layout.tightGap }}>
                    {fontScale <= LARGE_TEXT_FROM && (
                      <Droplet testID="home-weather-drop" aria-hidden size={iconography.size.xxs} strokeWidth={iconography.strokeWidth} color={semantic.info[theme.mode]} />
                    )}
                    <Text style={[typography.scale.caption, { color: semantic.info[theme.mode], fontVariant: ['tabular-nums'] }]}>{point.rainChance}%</Text>
                  </View>
                )}
              </HourSlot>
            );
          })}
        </View>
        {(rain || weather.offline) && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing[2] }}>
            {rain && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1], flexShrink: 1 }}>
                <Umbrella aria-hidden size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={semantic.info[theme.mode]} />
                <Text testID="home-weather-rain" style={[typography.scale.label, { color: semantic.info[theme.mode], flexShrink: 1 }]}>
                  {t('weather.rain', { start: rain.start, end: rain.end })}
                </Text>
              </View>
            )}
            {weather.offline && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
                <Clock aria-hidden size={iconography.size.xxs} strokeWidth={iconography.strokeWidth} color={theme.textSecondary} />
                <Text testID="home-weather-saved" style={[typography.scale.caption, { color: theme.textSecondary }]}>
                  {t('weather.saved', { time: clock(weather.savedAt) })}
                </Text>
              </View>
            )}
          </View>
        )}
        {weathernews && <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{weathernews}</Text>}
      </View>
    );
  } else if (status === 'loading') {
    body = <SkeletonBlock width="100%" height={STRIP_HEIGHT} radius={radii.md} />;
  } else if (status === 'offline') {
    body = message(t('weather.offline'));
  } else if (status === 'early') {
    body = message(t('weather.early'), t('weather.earlyHint'));
  } else if (status === 'unreachable') {
    // The phone says online but the call found no network: nothing refetches by itself, so the button stays.
    body = (
      <View style={{ gap: spacing[3], alignItems: 'flex-start' }}>
        {message(t('weather.offline'))}
        <TextButton variant="secondary" label={t('weather.retry')} onPress={retry} />
      </View>
    );
  } else {
    body = (
      <View style={{ gap: spacing[3], alignItems: 'flex-start' }}>
        {message(t('weather.error'), t('weather.errorHint'))}
        <TextButton variant="secondary" label={t('weather.retry')} onPress={retry} />
      </View>
    );
  }

  const toggle = () => {
    if (open) {
      setSelected(null); // closing goes back to the headline hour
      openedAt.current = null;
      revealPending.current = false;
    } else {
      setMounted(true);
      openedAt.current = Date.now();
      revealPending.current = true;
    }
    setOpen(!open);
  };
  const measured = (event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    contentHeight.set(height);
    if (!revealPending.current || openedAt.current === null) return;
    onReveal?.(cardRef.current, headerHeight.current + height, openedAt.current);
    // The skeleton's height is not the card's: stay pending until something else has been shown.
    if (status !== 'loading') revealPending.current = false;
  };

  return (
    <View ref={cardRef} testID="home-weather-reveal" collapsable={false}>
      <Card testID="home-weather">
        {/* The whole header is the button: negative margins cancel the card's padding, equal padding gives it back inside. */}
        <Pressable
          testID="home-weather-header"
          accessibilityRole="button"
          // Title and summary only: the screen reader says "button" and expanded or collapsed by itself.
        accessibilityLabel={status === 'loading' ? summary : `${t('weather.title')}, ${summary}`}
          accessibilityState={{ expanded: open, busy: status === 'loading' }}
          onPress={toggle}
          onLayout={(event: LayoutChangeEvent) => {
            headerHeight.current = event.nativeEvent.layout.height;
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={({ pressed }) => [
            {
              margin: -components.card.padding,
              padding: components.card.padding,
              minHeight: layout.touchTarget,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing[2],
              borderRadius: components.card.radius,
              backgroundColor: pressed ? theme.surfaceSecondary : 'transparent',
            },
            focused && focusOutline(semantic.info[theme.mode]),
          ]}
        >
          <CloudSun aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.icon} />
          <View style={{ flex: 1, flexShrink: 1 }}>
            {/* Without data the second line is empty: the title drops half of it to sit level with the icon, label and chevron. */}
            <Text
              style={[
                typography.scale.h4,
                { color: theme.textPrimary },
                status !== 'data' && status !== 'loading' && { transform: [{ translateY: (typography.scale.label.lineHeight * fontScale) / 2 }] },
              ]}
            >
              {t('weather.title')}
            </Text>
            {/* Same line without data (a no-break space), so the header never changes height. */}
            <Text numberOfLines={1} aria-hidden={status !== 'data'} style={[typography.scale.label, { color: partnerBrand.google.attribution[theme.mode] }]}>
              {status === 'data' ? ATTRIBUTION : '\u00A0'}
            </Text>
          </View>
          <View style={{ minHeight: typography.scale.numericLarge.lineHeight, justifyContent: 'center' }}>{right}</View>
          <Animated.View testID="home-weather-chevron" aria-hidden style={chevronStyle}>
            <ChevronDown size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.iconMuted} />
          </Animated.View>
        </Pressable>
        {mounted && (
          // The card's own gap would pop in with the body, so the body takes it back and pads itself with it.
          <Animated.View
            testID="home-weather-body"
            accessibilityElementsHidden={!open}
            importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
            pointerEvents={open ? 'auto' : 'none'}
            style={[{ overflow: 'hidden', marginTop: -spacing[3] }, bodyStyle]}
          >
            <View testID="home-weather-content" onLayout={measured} style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: spacing[3] }}>
              {body}
            </View>
          </Animated.View>
        )}
      </Card>
    </View>
  );
}
