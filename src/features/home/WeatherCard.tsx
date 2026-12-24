import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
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
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Card } from '@/components/Card';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { TextButton } from '@/components/TextButton';
import { useWeather } from '@/hooks/useWeather';
import { destinationName, findAirport } from '@/lib/airport-search';
import type { WeatherCondition, WeatherHour } from '@/schemas';
import { partnerBrand, semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { formatShortDay } from './trip-overview';

const { spacing, typography, iconography, components, radii, layout, focusRing } = tokens;

// Google Maps Platform: the name must stay exactly this, in every language.
const ATTRIBUTION = 'Google Maps';
// Weathernews must be credited in Japan and Korea, in their own language, whatever the app's language is.
const WEATHERNEWS: Record<string, string> = { JP: '気象データ提供：株式会社ウェザーニューズ', KR: '날씨 정보 제공: 웨더뉴스' };

const STRIP_HEIGHT = 148;
// The curve rides in a band under the icon; labels sit just above their dot (Main.dc.html weather strip).
const CURVE_TOP = 57;
const CURVE_HEIGHT = 60;
const CURVE_MIN_Y = 26;
const CURVE_RANGE = 26;
const DOT_RADIUS = 3.5;
const RAIN_SHOWN_FROM = 30;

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

type Props = { trip: { destination: string; startDate: string; endDate: string } };

// Home weather card (home-weather): collapsed it shows the temperature, a tap opens the day in place.
export function WeatherCard({ trip }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const weather = useWeather(trip);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stripWidth, setStripWidth] = useState(0);
  const { status, card } = weather;
  if (status === 'none') return null;

  const conditionText = (hour: WeatherHour) => t(`weather.conditions.${hour.condition === 'clear' && !hour.isDaytime ? 'clearNight' : hour.condition}`);
  const summary =
    status === 'data' && card ? `${degrees(card.headline.temperatureC)}, ${ATTRIBUTION}` : status === 'loading' ? t('weather.loading') : status === 'early' ? t('weather.soon') : t('weather.noData');

  let right: ReactNode;
  if (status === 'data' && card) {
    right = <Text style={[typography.scale.numericLarge, { color: theme.textPrimary }]}>{degrees(card.headline.temperatureC)}</Text>;
  } else if (status === 'loading') {
    right = (
      <View testID="home-weather-loading" accessible accessibilityLabel={t('weather.loading')} accessibilityState={{ busy: true }}>
        <SkeletonBlock width={44} height={24} radius={radii.sm} />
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
  if (status === 'data' && card) {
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
            {t('weather.headline', { when: during ? t('weather.now') : headline.time.slice(11, 16), condition: conditionText(headline) })}
          </Text>
          <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>
            {t('weather.details', { feels: degrees(headline.feelsLikeC), max: degrees(maxC), min: degrees(minC) })}
          </Text>
        </View>
        <View
          testID="home-weather-strip"
          onLayout={(event: LayoutChangeEvent) => setStripWidth(event.nativeEvent.layout.width)}
          style={{ flexDirection: 'row', height: STRIP_HEIGHT }}
        >
          {stripWidth > 0 && (
            <Svg aria-hidden width={stripWidth} height={CURVE_HEIGHT} style={{ position: 'absolute', left: 0, top: CURVE_TOP }} pointerEvents="none">
              <Path d={curve.join(' ')} stroke={theme.primary} strokeWidth={2} strokeLinecap="round" fill="none" />
              {dots.map((dot, index) => (
                <Circle key={points[index]!.time} cx={dot.x} cy={dot.y} r={DOT_RADIUS} fill={theme.primary} stroke={theme.surface} strokeWidth={2} />
              ))}
            </Svg>
          )}
          {points.map((point, index) => {
            const Icon = ICONS[point.condition][point.isDaytime ? 'day' : 'night'];
            const selected = point.time === headline.time;
            const time = point.time.slice(11, 16);
            return (
              <View
                key={point.time}
                testID={`home-weather-hour-${time}`}
                accessible
                accessibilityLabel={t('weather.hour', { time, condition: conditionText(point), temp: degrees(point.temperatureC), chance: point.rainChance })}
                accessibilityState={{ selected }}
                style={{ flex: 1, minWidth: 0, height: STRIP_HEIGHT, alignItems: 'center', paddingVertical: spacing[2] }}
              >
                {selected && (
                  <View
                    aria-hidden
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: 0,
                      right: 0,
                      borderRadius: radii.md,
                      borderWidth: components.card.borderWidth,
                      borderColor: theme.primary,
                      backgroundColor: theme.primarySoft,
                    }}
                  />
                )}
                <Text style={[typography.scale.caption, { color: selected ? theme.textPrimary : theme.textSecondary, fontVariant: ['tabular-nums'] }]}>{time}</Text>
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
                    { position: 'absolute', top: CURVE_TOP + yOf(point.temperatureC) - CURVE_MIN_Y, left: 0, right: 0, textAlign: 'center', color: theme.textPrimary },
                  ]}
                >
                  {degrees(point.temperatureC)}
                </Text>
                {point.rainChance >= RAIN_SHOWN_FROM && (
                  <View style={{ position: 'absolute', bottom: spacing[2], flexDirection: 'row', alignItems: 'center', gap: layout.tightGap }}>
                    <Droplet aria-hidden size={iconography.size.xxs} strokeWidth={iconography.strokeWidth} color={semantic.info[theme.mode]} />
                    <Text style={[typography.scale.caption, { color: semantic.info[theme.mode], fontVariant: ['tabular-nums'] }]}>{point.rainChance}%</Text>
                  </View>
                )}
              </View>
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
        <TextButton variant="secondary" label={t('weather.retry')} onPress={weather.retry} />
      </View>
    );
  } else {
    body = (
      <View style={{ gap: spacing[3], alignItems: 'flex-start' }}>
        {message(t('weather.error'), t('weather.errorHint'))}
        <TextButton variant="secondary" label={t('weather.retry')} onPress={weather.retry} />
      </View>
    );
  }

  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <Card testID="home-weather">
      {/* The whole header is the button: negative margins cancel the card's padding, equal padding gives it back inside. */}
      <Pressable
        testID="home-weather-header"
        accessibilityRole="button"
        accessibilityLabel={t(open ? 'weather.collapse' : 'weather.expand', { state: summary })}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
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
          focused && {
            outlineStyle: 'solid',
            outlineWidth: focusRing.width,
            outlineOffset: -focusRing.width,
            outlineColor: semantic.info[theme.mode],
          },
        ]}
      >
        <CloudSun aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.icon} />
        <View style={{ flex: 1, flexShrink: 1 }}>
          <Text style={[typography.scale.h4, { color: theme.textPrimary }]}>{t('weather.title')}</Text>
          {/* Same line without data (a no-break space), so the header never changes height. */}
          <Text numberOfLines={1} aria-hidden={status !== 'data'} style={[typography.scale.label, { color: partnerBrand.google.attribution[theme.mode] }]}>
            {status === 'data' ? ATTRIBUTION : '\u00A0'}
          </Text>
        </View>
        <View style={{ minHeight: typography.scale.numericLarge.lineHeight, justifyContent: 'center' }}>{right}</View>
        <Chevron aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.iconMuted} />
      </Pressable>
      {open && body}
    </Card>
  );
}
