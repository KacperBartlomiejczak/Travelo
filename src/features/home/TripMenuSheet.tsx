import { ChevronRight, Image, Trash2, Users, Wallet, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { CoverImage } from '@/components/CoverImage';
import { formatDateRange } from '@/lib/date-time';
import { formatMoney } from '@/lib/money';
import { tripDayCount } from '@/lib/trip-days';
import type { TripMember, TripSummary } from '@/schemas';
import { focusRing, semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  visible: boolean;
  trip: TripSummary;
  members: TripMember[];
  offline: boolean;
  onEditDetails: () => void;
  onEditPeople: () => void;
  onChangeBudget: () => void;
  onDelete: () => void;
  onClose: () => void;
  onDismissed?: () => void;
};

const { iconCircle, tripMenu, card } = tokens.components;
const { scale } = tokens.typography;

// The ⋮ menu (trip-edit-menu D3, D15; TripMenu.dc.html): a header with the cover, name and dates, then three rows with
// captions. Name and delete are server-first (D5, D8), so offline they are disabled with a hint under the list; the
// budget works offline and stays enabled.
export function TripMenuSheet({ visible, trip, members, offline, onEditDetails, onEditPeople, onChangeBudget, onDelete, onClose, onDismissed }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const amount = trip.dailyBudget.amountMinor;
  // Shared when everyone has the organizer's amount, as BudgetSheet opens in Razem (A1); a solo trip is always shared.
  const shared = members.every((member) => member.dailyBudgetMinor === amount);
  const budgetCaption = shared
    ? t('tripMenu.budgetCaptionShared', { amount: formatMoney({ amountMinor: amount, currency: trip.baseCurrency }, i18n.language) })
    : t('tripMenu.budgetCaptionSeparate');
  return (
    <BottomSheet
      visible={visible}
      title={trip.name}
      subtitle={t('newTrip.summary.dateLine', {
        range: formatDateRange(trip.startDate, trip.endDate, i18n.language),
        days: t('newTrip.summary.days', { count: tripDayCount(trip.startDate, trip.endDate) }),
      })}
      leading={
        <CoverImage
          testID="trip-menu-cover"
          cover={trip.coverImageUri}
          urls={trip.coverUrls}
          variant="thumbnail"
          style={{ width: tripMenu.coverSize, height: tripMenu.coverSize, borderRadius: tokens.radii.sm }}
        />
      }
      onClose={onClose}
      onDismissed={onDismissed}
    >
      <View>
        <View
          testID="trip-menu-header-divider"
          style={{ height: card.borderWidth, backgroundColor: theme.divider, marginBottom: tokens.spacing[2] }}
        />
        <MenuRow icon={Image} label={t('tripMenu.editDetails')} caption={t('tripMenu.editDetailsCaption')} disabled={offline} onPress={onEditDetails} />
        {/* Works offline: the list is still shown there, and the screen says what it cannot do. */}
        <MenuRow icon={Users} label={t('tripMenu.people')} caption={t('tripMenu.peopleCaption')} onPress={onEditPeople} />
        <MenuRow icon={Wallet} label={t('tripMenu.changeBudget')} caption={budgetCaption} onPress={onChangeBudget} />
        {/* Groups the destructive row apart from the other two. */}
        <View testID="trip-menu-divider" style={{ height: card.borderWidth, backgroundColor: theme.divider }} />
        <MenuRow icon={Trash2} label={t('tripMenu.delete')} caption={t('tripMenu.deleteCaption')} destructive disabled={offline} onPress={onDelete} />
      </View>
      {offline && <Text style={[scale.caption, { color: theme.textSecondary }]}>{t('tripMenu.offlineHint')}</Text>}
    </BottomSheet>
  );
}

type RowProps = { icon: LucideIcon; label: string; caption: string; destructive?: boolean; disabled?: boolean; onPress: () => void };

// List row (alpine.css `.row` + `.ico`): 40 dp icon circle, Body Large title over a caption; pressed is surfaceSecondary,
// focused the 2 dp `info` ring.
function MenuRow({ icon: Icon, label, caption, destructive = false, disabled = false, onPress }: RowProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const error = semantic.error[theme.mode];
  // Disabled wins over the destructive colour: a greyed-out delete must not look tappable (D15).
  const textColor = disabled ? theme.textTertiary : destructive ? error : theme.textPrimary;
  const iconColor = disabled ? theme.textTertiary : destructive ? error : theme.icon;
  const circle = destructive ? semantic.error[theme.mode === 'light' ? 'lightContainer' : 'darkContainer'] : theme.surfaceSecondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={caption}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => ({
        minHeight: tripMenu.rowMinHeight,
        flexDirection: 'row',
        alignItems: 'center',
        gap: tripMenu.rowGap,
        paddingVertical: tokens.spacing[2],
        backgroundColor: pressed ? theme.surfaceSecondary : undefined,
        ...(focused ? { outlineWidth: focusRing.width, outlineOffset: focusRing.offset, outlineColor: semantic[focusRing.color][theme.mode] } : {}),
      })}
    >
      <View
        testID="trip-menu-icon-circle"
        aria-hidden
        style={{ width: iconCircle.size, height: iconCircle.size, borderRadius: iconCircle.radius, backgroundColor: circle, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon testID="trip-menu-icon" aria-hidden size={iconCircle.iconSize} strokeWidth={tokens.iconography.strokeWidth} color={iconColor} />
      </View>
      <View style={{ flex: 1, gap: tokens.spacing[1] }}>
        <Text style={[scale.bodyLarge, destructive && { fontFamily: tokens.typography.family.inter600, fontWeight: '600' }, { color: textColor }]}>{label}</Text>
        <Text style={[scale.caption, { color: theme.textSecondary }]}>{caption}</Text>
      </View>
      {!destructive && (
        <ChevronRight testID="trip-menu-chevron" aria-hidden size={iconCircle.iconSize} strokeWidth={tokens.iconography.strokeWidth} color={theme.textTertiary} />
      )}
    </Pressable>
  );
}
