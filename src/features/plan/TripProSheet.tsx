import { Check } from 'lucide-react-native';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TextButton } from '@/components/TextButton';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useRevenueCatPresenter } from '@/hooks/useRevenueCatPresenter';
import { useBuyTripPro, useTripPro, useTripProProduct, type TripProOutcome } from '@/hooks/useTripPro';
import { useIsOffline } from '@/providers/BudgetSync';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ErrorLine } from './ErrorLine';
import { useSheetMotion } from './proposalParts';

const { spacing, typography, iconography, motion } = tokens;
const FEATURES = ['towns', 'adjust', 'places', 'replan'] as const;

type Props = { tripId: string; visible: boolean; onClose: () => void };
// A new object per message, so the same text said twice is announced twice.
type Note = { text: string; calm: boolean };

/**
 * PRO for one trip, or the subscription (trip-pro step 5). Self-contained: the host keeps only open / closed. Its content and
 * hooks mount on the first opening, so a list of cards runs no purchase hooks; each opening starts clean.
 */
export function TripProSheet({ tripId, visible, onClose }: Props) {
  const [opens, setOpens] = useState({ count: visible ? 1 : 0, was: visible });
  if (visible !== opens.was) setOpens({ count: visible ? opens.count + 1 : opens.count, was: visible });
  if (opens.count === 0) return null;
  return <TripProContent key={opens.count} tripId={tripId} visible={visible} onClose={onClose} />;
}

function TripProContent({ tripId, visible, onClose }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const offline = useIsOffline();
  const status = useTripPro(tripId);
  const product = useTripProProduct(visible);
  const { buy, buying, paymentWaiting } = useBuyTripPro(tripId);
  const [note, setNote] = useState<Note | null>(null);
  // The paywall's own error, under the subscribe button: it is not about the purchase above it.
  const [subNote, setSubNote] = useState<Note | null>(null);
  const [done, setDone] = useState(false);
  const { presentPaywall } = useRevenueCatPresenter((text) => setSubNote({ text, calm: false }));
  const reduceMotion = useReduceMotion() !== false;
  const { enter } = useSheetMotion(false, reduceMotion);
  // Set by the press on the buy button, before anything is awaited: our own unlock must not close the sheet.
  const bought = useRef(false);
  const openedPro = useRef(status === 'pro');

  // Said by the screen reader on iOS; Android reads the live regions below.
  useEffect(() => {
    if (note && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(note.text);
  }, [note]);
  useEffect(() => {
    if (subNote && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(subNote.text);
  }, [subNote]);
  useEffect(() => {
    if (done && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t('tripPro.successTitle'));
  }, [done, t]);

  // A subscription bought on top of this sheet, or a read that came back "pro": nothing left to offer.
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (visible && status === 'pro' && !openedPro.current && !bought.current) close();
  }, [visible, status]);

  const say = (outcome: TripProOutcome): Note | null => {
    if (outcome === 'pending') return { text: t('tripPro.pending'), calm: true };
    if (outcome === 'cancelled' || outcome === 'unlocked') return null;
    return { text: t(`tripPro.error.${outcome}`), calm: false };
  };
  const onBuy = async () => {
    bought.current = true;
    setNote(null);
    setSubNote(null);
    const outcome = await buy();
    if (outcome === 'unlocked') setDone(true);
    else {
      // Nothing was unlocked by this press, so a later unlock (a subscription) may close the sheet.
      bought.current = false;
      setNote(say(outcome));
    }
  };
  const onSubscribe = () => {
    setNote(null);
    setSubNote(null);
    void presentPaywall();
  };

  const priceKnown = !!product.data;
  const price = product.data?.priceString ?? '';
  // The one line under the buy button: what just happened, else what is wrong with the state.
  const stateText = offline
    ? t('tripPro.error.offline')
    : paymentWaiting
      ? t('tripPro.error.unrecorded')
      : product.isError
        ? t('tripPro.priceError')
        : product.data === null
          ? t('tripPro.error.unavailable')
          : null;
  const message: Note | null = note ?? (stateText ? { text: stateText, calm: false } : null);

  const buyLabel = paymentWaiting
    ? t('tripPro.finish')
    : product.isPending
      ? t('tripPro.buyLoading')
      : priceKnown
        ? t('tripPro.buy', { price })
        : t('tripPro.title');
  // A payment waiting needs no product: only the server is asked.
  const canBuy = !offline && !buying && (paymentWaiting || priceKnown);
  const title = { color: theme.textPrimary };
  const secondary = { color: theme.textSecondary };

  if (done) {
    return (
      <BottomSheet visible={visible} title={t('tripPro.successTitle')} onClose={onClose}>
        <Animated.View testID="trip-pro-success" entering={enter(motion.duration.standard)} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
          <Check testID="trip-pro-success-icon" size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.primary} aria-hidden />
          <Text style={[typography.scale.body, secondary, { flexShrink: 1 }]}>{t('tripPro.successBody')}</Text>
        </Animated.View>
        <PrimaryButton label={t('tripPro.done')} onPress={onClose} />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet visible={visible} title={t('tripPro.title')} onClose={onClose} dismissible={!buying}>
      <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }} contentContainerStyle={{ gap: spacing[4] }}>
        <View style={{ gap: spacing[2] }}>
          <Text style={[typography.scale.body, title]}>{t('tripPro.intro')}</Text>
          {FEATURES.map((feature) => (
            <View key={feature} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
              <Check size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.primary} aria-hidden />
              <Text style={[typography.scale.body, title, { flexShrink: 1 }]}>{t(`tripPro.feature.${feature}`)}</Text>
            </View>
          ))}
        </View>
        <View style={{ gap: spacing[2] }}>
          <Text accessibilityRole="header" style={[typography.scale.label, title]}>
            {t('tripPro.tripTitle')}
          </Text>
          <Text style={[typography.scale.caption, secondary]}>{t('tripPro.tripBody')}</Text>
          <PrimaryButton label={buyLabel} onPress={() => void onBuy()} loading={buying || (!paymentWaiting && product.isPending)} disabled={!canBuy} />
          {message ? (
            message.calm ? (
              <Text accessibilityLiveRegion="polite" style={[typography.scale.caption, secondary]}>
                {message.text}
              </Text>
            ) : (
              <ErrorLine message={message.text} />
            )
          ) : null}
          {product.isError && !paymentWaiting ? (
            <View style={{ alignItems: 'flex-start' }}>
              <TextButton variant="secondary" label={t('plan.side.retry')} onPress={() => void product.refetch()} />
            </View>
          ) : null}
        </View>
        <View testID="trip-pro-divider" style={{ height: tokens.components.card.borderWidth, backgroundColor: theme.divider }} />
        <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
          <Text accessibilityRole="header" style={[typography.scale.label, title]}>
            {t('tripPro.allTitle')}
          </Text>
          <Text style={[typography.scale.caption, secondary]}>{t('tripPro.allBody')}</Text>
          <TextButton variant="secondary" label={t('tripPro.subscribe')} onPress={onSubscribe} disabled={offline || buying} />
          {subNote ? <ErrorLine message={subNote.text} /> : null}
        </View>
      </ScrollView>
    </BottomSheet>
  );
}
