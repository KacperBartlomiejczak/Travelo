import { Award, Compass, CloudRain, Crown, Heart, MapPin, Plane, Settings, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { IconButton } from '@/components/IconButton';
import { usePressScale } from '@/components/usePressScale';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { TextButton } from '@/components/TextButton';
import { restorePro, type ProPackages } from '@/data/purchases';
import { ErrorLine } from '@/features/plan/ErrorLine';
import { useOpenUrl } from '@/hooks/useOpenUrl';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useBuyTripPro, useProPackages, useSubscribe, useTripPro, type SubscribeOutcome, type TripProOutcome } from '@/hooks/useTripPro';
import { toLocale } from '@/lib/app-locale';
import { useIsOffline } from '@/providers/BudgetSync';
import { useIsProIdentityConfirmed } from '@/providers/Purchases';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Appear } from './Appear';
import { easeFast } from './ease';
import { ProWelcome } from './ProWelcome';
import { SpinningBorder } from './SpinningBorder';

const { spacing, typography, iconography, layout, radii, motion, focusRing, components } = tokens;
const { paywall } = components;
const [x1, y1, x2, y2] = motion.easing.easeOutStrong;
// Past this share of the window the footer is too tall to stay pinned (very large text): it then scrolls with the page.
const FOOTER_MAX_SHARE = 0.6;
const MIN_FONT_SCALE = 0.5;
// Past this text scale (design-context "Dynamic type") the plan cards stack and grow instead of shrinking their text.
const MAX_FONT_SCALE_SIDE_BY_SIDE = 1.3;
const MIN_BADGE_FONT_SCALE = 0.8;
const BENEFITS: { key: 'towns' | 'adjust' | 'places' | 'replan' | 'badge' | 'support'; icon: LucideIcon }[] = [
  { key: 'towns', icon: MapPin },
  { key: 'adjust', icon: Settings },
  { key: 'places', icon: Compass },
  { key: 'replan', icon: CloudRain },
  { key: 'badge', icon: Award },
  { key: 'support', icon: Heart },
];

type Props = { visible: boolean; tripId?: string; onClose: () => void };
type PlanKey = 'once' | 'monthly' | 'yearly';
// A new object per message, so the same text said twice is announced twice.
type Note = { text: string; calm: boolean };

/**
 * The PRO paywall: the app's own screen (trip-pro D4/D5), opened from a lock in a trip (`tripId`: one-time, monthly, yearly) or from
 * Settings (monthly, yearly). A Modal of its own, so it also works inside our open sheets. Its content and hooks mount on the first
 * opening and every opening starts clean.
 */
export function ProPaywall({ visible, tripId, onClose }: Props) {
  const [opens, setOpens] = useState({ count: visible ? 1 : 0, was: visible });
  if (visible !== opens.was) setOpens({ count: visible ? opens.count + 1 : opens.count, was: visible });
  if (opens.count === 0) return null;
  return <PaywallContent key={opens.count} visible={visible} tripId={tripId} onClose={onClose} />;
}

function PaywallContent({ visible, tripId, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height: windowHeight, fontScale } = useWindowDimensions();
  const stacked = fontScale > MAX_FONT_SCALE_SIDE_BY_SIDE;
  const offline = useIsOffline();
  const confirmed = useIsProIdentityConfirmed();
  const reduceMotion = useReduceMotion() !== false;
  const status = useTripPro(tripId);
  const packages = useProPackages(tripId ? 'trip' : 'settings', visible);
  const { buy, buying, paymentWaiting } = useBuyTripPro(tripId);
  const { subscribe, subscribing } = useSubscribe();
  const link = useOpenUrl();
  const [selected, setSelected] = useState<PlanKey | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [welcome, setWelcome] = useState<'trip' | 'subscription' | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [footerTall, setFooterTall] = useState(false);
  const [benefitsSize, setBenefitsSize] = useState({ viewport: 0, content: 0 });
  // Set by the press that starts a purchase or a restore, before anything is awaited: our own unlock must not close the paywall.
  const bought = useRef(false);
  const openedPro = useRef(status === 'pro');

  // The panel: `progress` 0 = below the window, 1 = in place. The Modal stays until the slide-out has finished.
  const progress = useSharedValue(0);
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  const open = visible || mounted;
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    const base = visible ? motion.paywall.enter : motion.paywall.exit;
    const duration = reduceMotion ? Math.min(base, motion.reducedMaxDuration) : base;
    const done = (finished?: boolean) => {
      if (!finished) return;
      if (visible) scheduleOnRN(setArrived, true);
      else scheduleOnRN(setMounted, false);
    };
    progress.set(withTiming(visible ? 1 : 0, { duration, easing: Easing.bezier(x1, y1, x2, y2) }, done));
  }, [visible, reduceMotion, progress]);
  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: reduceMotion ? 0 : (1 - progress.value) * windowHeight }],
    opacity: reduceMotion ? progress.value : 1,
  }));

  // The offer leaves over `fast` (reduced: a short fade) on the same background the welcome sits on, then is unmounted: no hard cut.
  const offer = useSharedValue(1);
  const [offerGone, setOfferGone] = useState(false);
  useEffect(() => {
    if (!welcome) return;
    const duration = reduceMotion ? motion.reducedMaxDuration : motion.duration.fast;
    offer.set(withTiming(0, { duration, easing: Easing.bezier(x1, y1, x2, y2) }, (finished) => finished && scheduleOnRN(setOfferGone, true)));
  }, [welcome, reduceMotion, offer]);
  const offerStyle = useAnimatedStyle(() => ({ opacity: offer.value }));

  // Said by the screen reader on iOS; Android reads the live regions.
  useEffect(() => {
    if (note && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(note.text);
  }, [note]);
  useEffect(() => {
    if (link.failed && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t('plan.result.openFailed'));
  }, [link.failed, t]);
  useEffect(() => {
    if (welcome && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t(welcome === 'trip' ? 'tripPro.successTitle' : 'proWelcome.title'));
  }, [welcome, t]);

  // PRO from something else while it is open (a subscription bought elsewhere): nothing left to offer.
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (visible && status === 'pro' && !openedPro.current && !bought.current) close();
  }, [visible, status]);

  const data: ProPackages | null = packages.data ?? null;
  const plans = (
    data
      ? [
          { key: 'once' as const, pkg: data.oneTrip, name: t('paywall.plan.once'), note: t('paywall.plan.onceNote'), badge: '' },
          { key: 'monthly' as const, pkg: data.monthly, name: t('paywall.plan.monthly'), note: t('paywall.plan.monthlyNote'), badge: '' },
          {
            key: 'yearly' as const,
            pkg: data.yearly,
            name: t('paywall.plan.yearly'),
            note: data.yearly?.product.pricePerMonthString ? t('paywall.plan.yearlyNote', { price: data.yearly.product.pricePerMonthString }) : '',
            badge: t('paywall.plan.best'),
          },
        ]
      : []
  ).flatMap(({ pkg, ...plan }) => (pkg ? [{ ...plan, pkg, price: pkg.product.priceString }] : []));
  // A waiting payment belongs to the one-time card, so that is the one selected at first; else yearly, else the first card left.
  const choice: PlanKey = selected ?? (tripId && paymentWaiting ? 'once' : (plans.find((plan) => plan.key === 'yearly') ?? plans[0])?.key ?? 'yearly');
  const chosen = plans.find((plan) => plan.key === choice)?.pkg ?? null;
  const finishing = !!tripId && paymentWaiting && choice === 'once';

  const loadingPackages = packages.isPending || (packages.isError && packages.isFetching);
  const failedPackages = packages.isError && !packages.isFetching;
  const busy = buying || subscribing || restoring;
  const stateText = offline
    ? t('tripPro.error.offline')
    : finishing
      ? t('tripPro.error.unrecorded')
      : failedPackages
        ? t('paywall.priceError')
        : packages.isSuccess && plans.length === 0
          ? t('paywall.unavailable')
          : null;
  const message: Note | null = note ?? (link.failed ? { text: t('plan.result.openFailed'), calm: false } : stateText ? { text: stateText, calm: false } : null);

  const sayTrip = (outcome: TripProOutcome): Note | null => {
    if (outcome === 'pending') return { text: t('tripPro.pending'), calm: true };
    if (outcome === 'cancelled' || outcome === 'unlocked') return null;
    if (outcome === 'unavailable') return { text: t('paywall.unavailable'), calm: false };
    return { text: t(`tripPro.error.${outcome}`), calm: false };
  };
  const saySubscription = (outcome: SubscribeOutcome): Note | null => {
    if (outcome === 'pending') return { text: t('paywall.pending'), calm: true };
    if (outcome === 'cancelled' || outcome === 'subscribed') return null;
    if (outcome === 'failed') return { text: t('paywall.failed'), calm: false };
    if (outcome === 'inactive') return { text: t('paywall.inactive'), calm: false };
    return { text: t(`tripPro.error.${outcome}`), calm: false };
  };
  const onProceed = async () => {
    bought.current = true;
    setNote(null);
    link.clear();
    let next: Note | null;
    if (choice === 'once') {
      // A waiting payment needs no package: only the server is asked.
      const outcome = await buy(data?.oneTrip ?? null);
      if (outcome === 'unlocked') return setWelcome('trip');
      next = sayTrip(outcome);
    } else {
      if (!chosen) {
        bought.current = false;
        return;
      }
      const outcome = await subscribe(chosen);
      if (outcome === 'subscribed') return setWelcome('subscription');
      next = saySubscription(outcome);
    }
    // Nothing was bought by this press, so PRO from elsewhere may close the paywall again.
    bought.current = false;
    setNote(next);
  };
  const onRestore = async () => {
    setNote(null);
    link.clear();
    if (offline) return setNote({ text: t('tripPro.error.offline'), calm: false });
    if (!confirmed) return setNote({ text: t('tripPro.error.unconfirmed'), calm: false });
    bought.current = true;
    setRestoring(true);
    let found = false;
    let failed = false;
    try {
      found = await restorePro();
    } catch {
      failed = true;
    }
    setRestoring(false);
    if (found) return onClose();
    bought.current = false;
    setNote(failed ? { text: t('paywall.restoreFailed'), calm: false } : { text: t('paywall.restoreNone'), calm: true });
  };
  const dismiss = () => {
    if (!busy) onClose();
  };
  const openPage = (page: 'terms' | 'privacy-policy') => link.open(`https://gettravelo.app/${page}.${toLocale(i18n.language)}`);

  const gutter = width < layout.compactBreakpoint ? layout.compactGutter : layout.screenGutter;
  const column = { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', paddingHorizontal: gutter } as const;
  const footer = (
    <View
      testID="pro-paywall-footer"
      onLayout={({ nativeEvent }) => setFooterTall(nativeEvent.layout.height > windowHeight * FOOTER_MAX_SHARE)}
      style={{ backgroundColor: theme.surface, borderTopWidth: components.card.borderWidth, borderTopColor: theme.divider }}
    >
      <View style={[column, { gap: spacing[3], paddingTop: spacing[3] + paywall.badgeHeight / 2, paddingBottom: insets.bottom + spacing[3] }]}>
        {loadingPackages ? (
          <View testID="pro-paywall-skeletons" style={{ flexDirection: stacked ? 'column' : 'row', gap: spacing[2] }}>
            {Array.from({ length: tripId ? 3 : 2 }, (_, index) => (
              <View key={index} style={stacked ? ({ width: '100%' } as const) : ({ flex: 1 } as const)}>
                <SkeletonBlock testID="pro-paywall-skeleton-card" width="100%" height={paywall.cardMinHeight} radius={radii.md} />
              </View>
            ))}
          </View>
        ) : (
          // The cards replace the skeletons all at once, fading in together.
          <Appear testID="pro-paywall-plans" accessibilityRole="radiogroup" style={{ flexDirection: stacked ? 'column' : 'row', gap: spacing[2] }}>
            {plans.map((plan) => (
              <PlanCard
                key={plan.key}
                label={[plan.name, plan.price, plan.note, plan.badge].filter(Boolean).join(', ')}
                name={plan.name}
                price={plan.price}
                note={plan.note}
                badge={plan.badge}
                selected={plan.key === choice}
                disabled={busy}
                spinning={plan.key === 'yearly'}
                stacked={stacked}
                turning={arrived && visible}
                onSelect={() => setSelected(plan.key)}
              />
            ))}
          </Appear>
        )}
        <PrimaryButton
          label={finishing ? t('tripPro.finish') : t('paywall.continue')}
          onPress={() => void onProceed()}
          loading={buying || subscribing || (!finishing && loadingPackages)}
          disabled={offline || restoring || !(finishing || chosen)}
        />
        {message ? (
          <Appear key={message.text} testID="pro-paywall-message" style={{ alignSelf: 'stretch' }}>
            {message.calm ? (
              <Text accessibilityLiveRegion="polite" style={[typography.scale.caption, { color: theme.textSecondary, textAlign: 'center' }]}>
                {message.text}
              </Text>
            ) : (
              <View style={{ alignItems: 'center' }}>
                <ErrorLine message={message.text} />
              </View>
            )}
          </Appear>
        ) : null}
        {failedPackages && !finishing ? <TextButton variant="secondary" label={t('plan.side.retry')} onPress={() => void packages.refetch()} disabled={busy} /> : null}
        <Text style={[typography.scale.caption, { color: theme.textSecondary, textAlign: 'center' }]}>{t(tripId ? 'paywall.renewsTrip' : 'paywall.renewsAll')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
          <FooterLink label={t('paywall.restore')} role="button" onPress={() => void onRestore()} disabled={busy} busy={restoring} />
          <Dot />
          <FooterLink label={t('paywall.terms')} role="link" onPress={() => openPage('terms')} disabled={busy} />
          <Dot />
          <FooterLink label={t('paywall.privacy')} role="link" onPress={() => openPage('privacy-policy')} disabled={busy} />
        </View>
      </View>
    </View>
  );

  return (
    <Modal testID="pro-paywall-modal" visible={open} transparent animationType="none" onRequestClose={dismiss} statusBarTranslucent>
      <Animated.View testID="pro-paywall-scrim" style={[StyleSheet.absoluteFill, { backgroundColor: theme.sheetScrim }, scrimStyle]} />
      <Animated.View testID="pro-paywall-panel" accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }, panelStyle]}>
        {welcome ? (
          <View style={StyleSheet.absoluteFill}>
            <ProWelcome kind={welcome} onDone={onClose} visible={visible} />
          </View>
        ) : null}
        {offerGone ? null : (
          <Animated.View
            testID="pro-paywall-offer"
            aria-hidden={!!welcome}
            pointerEvents={welcome ? 'none' : 'auto'}
            style={[{ flex: 1, paddingTop: insets.top }, offerStyle]}
          >
            {/* Over the content, in the top right corner, so it takes no row; first in the tree, so a screen reader meets it first. */}
            <IconButton
              icon={X}
              label={t('common.close')}
              onPress={dismiss}
              disabled={busy}
              style={{ position: 'absolute', top: insets.top, right: Math.max(0, (width - layout.maxContentWidth) / 2) + gutter, zIndex: 1 }}
            />
            <ScrollView
              testID="pro-paywall-benefits"
              showsVerticalScrollIndicator={false}
              scrollEnabled={benefitsSize.content > benefitsSize.viewport}
              onLayout={({ nativeEvent }) => setBenefitsSize((size) => ({ ...size, viewport: nativeEvent.layout.height }))}
              onContentSizeChange={(_, contentHeight) => setBenefitsSize((size) => ({ ...size, content: contentHeight }))}
              style={{ flex: 1 }}
              contentContainerStyle={[column, { alignItems: 'center', gap: spacing[3], paddingTop: spacing[2], paddingBottom: spacing[2] }]}
            >
              <View
                testID="pro-paywall-crown"
                aria-hidden
                style={{ width: paywall.crownSize, height: paywall.crownSize, borderRadius: paywall.crownRadius, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' }}
              >
                <Crown size={iconography.size.lg} strokeWidth={iconography.strokeWidth} color={theme.onPrimary} />
                <View style={{ position: 'absolute', right: -spacing[2], bottom: -spacing[2], padding: spacing[1], borderRadius: radii.pill, backgroundColor: theme.surface }}>
                  <Plane size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={theme.primary} />
                </View>
              </View>
              <View style={{ gap: spacing[1], alignItems: 'center' }}>
                <Text accessibilityRole="header" style={[typography.scale.h1, { color: theme.textPrimary, textAlign: 'center' }]}>
                  {t('paywall.title')}
                </Text>
                <Text style={[typography.scale.bodyLarge, { color: theme.textSecondary, textAlign: 'center' }]}>{t(tripId ? 'paywall.subtitleTrip' : 'paywall.subtitleAll')}</Text>
              </View>
              <View
                style={{
                  alignSelf: 'stretch',
                  gap: spacing[1],
                  padding: components.card.padding,
                  borderRadius: radii.lg,
                  borderWidth: components.card.borderWidth,
                  borderColor: theme.border,
                  backgroundColor: theme.surface,
                }}
              >
                {BENEFITS.map(({ key, icon: Icon }) => (
                  <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                    <View
                      aria-hidden
                      style={{ width: paywall.benefitCircle, height: paywall.benefitCircle, borderRadius: radii.pill, backgroundColor: theme.primarySoft, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Icon size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={theme.primary} />
                    </View>
                    <Text style={[typography.scale.body, { color: theme.textPrimary, flexShrink: 1 }]}>{t(key === 'badge' && tripId ? 'paywall.benefit.badgeTrip' : `paywall.benefit.${key}`)}</Text>
                  </View>
                ))}
              </View>
              {footerTall ? footer : null}
            </ScrollView>
            {footerTall ? null : footer}
          </Animated.View>
        )}
      </Animated.View>
    </Modal>
  );
}

type CardProps = {
  label: string;
  name: string;
  price: string;
  note: string;
  badge: string;
  selected: boolean;
  disabled: boolean;
  spinning: boolean;
  stacked: boolean;
  turning: boolean;
  onSelect: () => void;
};

// One plan. The yearly card always carries the turning border (dimmed while another plan is chosen); the others a plain 2 dp one.
// Side by side: one line per text, shrunk before it wraps or is cut. Stacked (large text): full width, the text wraps and the card grows.
// Choosing eases the fill and border over `fast`; pressing scales the card.
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function PlanCard({ label, name, price, note, badge, selected, disabled, spinning, stacked, turning, onSelect }: CardProps) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion() !== false;
  const [focused, setFocused] = useState(false);
  const { style: pressScale, onPressIn, onPressOut } = usePressScale(motion.press.chip);
  const surface = selected ? theme.primarySoft : theme.surface;
  const borderColor = selected ? theme.primary : theme.border;
  const plain = useAnimatedStyle(() => ({ backgroundColor: easeFast(surface, reduceMotion), borderColor: easeFast(borderColor, reduceMotion) }));
  const fit = stacked ? {} : ({ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: MIN_FONT_SCALE } as const);
  // The inner layer fills the card: by its flex when side by side, by growing from its content when stacked (the card has no fixed height).
  const fill = stacked ? ({ flexGrow: 1 } as const) : ({ flex: 1 } as const);
  const body = (
    <View style={{ flexGrow: 1, minHeight: paywall.cardMinHeight - 2 * paywall.borderWidth, alignItems: 'center', justifyContent: 'center', gap: spacing[1], paddingHorizontal: spacing[2], paddingVertical: spacing[3] }}>
      <Text {...fit} style={[typography.scale.bodyMedium, { color: theme.textPrimary, textAlign: 'center' }]}>
        {name}
      </Text>
      <Text {...fit} style={[typography.scale.h4, { color: theme.textPrimary, textAlign: 'center' }]}>
        {price}
      </Text>
      {note ? (
        <Text {...fit} style={[typography.scale.caption, { color: theme.textSecondary, textAlign: 'center' }]}>
          {note}
        </Text>
      ) : null}
    </View>
  );
  return (
    <AnimatedPressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onSelect}
      onPressIn={() => {
        if (!disabled) onPressIn();
      }}
      onPressOut={onPressOut}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        { ...(stacked ? ({ width: '100%' } as const) : ({ flex: 1 } as const)), minHeight: paywall.cardMinHeight, borderRadius: radii.md, opacity: disabled ? 0.6 : 1 },
        focused && { outlineStyle: 'solid', outlineWidth: focusRing.width, outlineOffset: focusRing.offset, outlineColor: semantic.info[theme.mode] },
        pressScale,
      ]}
    >
      {spinning ? (
        <SpinningBorder style={fill} turning={turning} emphasized={selected} radius={radii.md} surface={surface}>
          {body}
        </SpinningBorder>
      ) : (
        <Animated.View style={[{ ...fill, borderRadius: radii.md, borderWidth: paywall.borderWidth }, plain]}>{body}</Animated.View>
      )}
      {badge ? (
        // Wider than the card by spacing[2] a side so the label is not cut; if it still does not fit it shrinks a little, never an ellipsis.
        <View style={{ position: 'absolute', top: -paywall.badgeHeight / 2, left: -spacing[2], right: -spacing[2], alignItems: 'center' }}>
          <View
            style={{
              maxWidth: '100%',
              height: paywall.badgeHeight,
              paddingHorizontal: spacing[2],
              borderRadius: radii.pill,
              backgroundColor: theme.primary,
              justifyContent: 'center',
            }}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={MIN_BADGE_FONT_SCALE} style={[typography.scale.label, { color: theme.onPrimary }]}>
              {badge}
            </Text>
          </View>
        </View>
      ) : null}
    </AnimatedPressable>
  );
}

function FooterLink({ label, role, onPress, disabled, busy = false }: { label: string; role: 'button' | 'link'; onPress: () => void; disabled: boolean; busy?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: layout.touchTarget, justifyContent: 'center', paddingHorizontal: spacing[2], opacity: pressed ? 0.7 : 1 })}
    >
      <Text style={[typography.scale.body, { color: disabled ? theme.textTertiary : theme.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

function Dot() {
  const theme = useTheme();
  return (
    <Text aria-hidden style={[typography.scale.body, { color: theme.textTertiary }]}>
      ·
    </Text>
  );
}
