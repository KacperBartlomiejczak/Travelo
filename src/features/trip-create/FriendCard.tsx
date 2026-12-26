import { Check, ChevronRight, Link, Trash2, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TextInput, View, type LayoutChangeEvent, type TextInputInstance } from 'react-native';
import Animated, { Easing, FadeIn } from 'react-native-reanimated';

import { Avatar } from '@/components/Avatar';
import { ButtonSpinner } from '@/components/ButtonSpinner';
import { Card } from '@/components/Card';
import { Field, inputBoxStyle, inputCursorProps, inputTextStyle } from '@/components/Field';
import { GROUP_CATEGORY } from '@/components/InterestChips';
import { INTEREST_ICONS } from '@/components/interest-icons';
import { useRowMotion } from '@/components/rowMotion';
import { TextButton } from '@/components/TextButton';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { INTEREST_GROUPS, InterestGroupSchema, type InterestTag } from '@/schemas';
import { interestColors, semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import type { FriendDraft } from './draft';

type Props = {
  /** The field label, e.g. "Znajomy 1". */
  title: string;
  /** Shown in the avatar until there is a name. */
  number: number;
  friend: FriendDraft;
  onNameChange: (name: string) => void;
  /** The screen owns the interests sheet (and the code sheet): the card only asks. */
  onOpenInterests: () => void;
  /** Without it the card has no code row (an existing trip adds no code to a friend later). */
  onOpenCode?: () => void;
  /** Translated name error; it takes the card back to the name field. */
  nameError?: string;
  /** Translated interests error, shown as text on the card. */
  interestsError?: string;
  /** Translated error for the friend code, e.g. the same friend twice. */
  codeError?: string;
  /** The one action of a card linked by a code; the label comes from the screen (wizard: "Odłącz"). */
  linkedAction?: { label: string; onPress: () => void };
  /** Called with the text as typed when the name field is left (also when blank), so a screen can save once, not per letter. */
  onNameCommit?: (name: string) => void;
  /** An extra full-width row at the foot of the card, e.g. "Usuń z podróży" (destructive) or "Anuluj". */
  bottomAction?: { label: string; accessibilityLabel?: string; onPress: () => void; destructive?: boolean; icon?: LucideIcon };
  /** A change of this card is being saved: every action is off and marked busy; the control that was used also shows a spinner. */
  busy?: false | 'name' | 'interests' | 'remove' | 'add';
  /** Every action is off (offline). */
  disabled?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
  testID?: string;
};

const MAX_PILLS = 3;
const { chip } = tokens.components;

const groupOf = (tag: InterestTag) => InterestGroupSchema.options.find((group) => INTEREST_GROUPS[group].includes(tag)) ?? 'relax';

function Pill({ tag }: { tag: InterestTag }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const colors = interestColors[GROUP_CATEGORY[groupOf(tag)]][theme.mode];
  const Icon = INTEREST_ICONS[tag];
  return (
    <View
      testID={`interest-pill-${tag}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: chip.compactIconGap,
        // minHeight and a shrinking label: at a large font the text wraps inside the card instead of being clipped.
        minHeight: chip.compactHeight,
        maxWidth: '100%',
        paddingHorizontal: chip.compactHorizontalPadding,
        borderRadius: chip.radius,
        borderWidth: chip.borderWidth,
        backgroundColor: colors.background,
        borderColor: colors.border,
      }}
    >
      <Icon testID="interest-pill-icon" size={chip.iconSize} strokeWidth={tokens.iconography.strokeWidth} color={colors.foreground} aria-hidden />
      <Text style={[tokens.typography.scale.label, { color: colors.foreground, flexShrink: 1 }]}>{t(`interests.${tag}`)}</Text>
    </View>
  );
}

// A pill-shaped button: the look is `height`, the 48 dp target is reached with the hit slop so a wrapped row keeps its height.
function AddPill({
  label,
  accessibilityLabel,
  onPress,
  large = false,
  off = false,
  busy = false,
  spinner = false,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  large?: boolean;
  off?: boolean;
  busy?: boolean;
  spinner?: boolean;
}) {
  const theme = useTheme();
  const height = large ? chip.largeHeight : chip.compactHeight;
  const slop = (chip.hitHeight - height) / 2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      hitSlop={{ top: slop, bottom: slop }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: height,
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: tokens.spacing[2],
        justifyContent: 'center',
        paddingHorizontal: large ? tokens.spacing[4] : chip.compactHorizontalPadding,
        borderRadius: chip.radius,
        borderWidth: chip.borderWidth,
        borderColor: theme.border,
        backgroundColor: pressed ? theme.surfaceTertiary : theme.surfaceSecondary,
      })}
    >
      {spinner && <ButtonSpinner testID="card-spinner" color={theme.textTertiary} size={tokens.iconography.size.xs} />}
      <Text style={[large ? tokens.typography.scale.bodyMedium : tokens.typography.scale.label, { color: off ? theme.textTertiary : theme.primary }]}>{label}</Text>
    </Pressable>
  );
}

// A full-width row at the foot of the card, edge to edge with a divider on top, as in the prototype ("Ma Travelo?" row).
// `flush` pulls it over the card's bottom padding; with a second row below, only the last one is flush.
function BottomRow({
  label,
  accessibilityLabel,
  onPress,
  color,
  icon: Icon,
  chevron = false,
  flush = true,
  off,
  busy,
  spinner = false,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  color: string;
  icon: LucideIcon;
  chevron?: boolean;
  flush?: boolean;
  off: boolean;
  busy: boolean;
  spinner?: boolean;
}) {
  const theme = useTheme();
  const tint = off ? theme.textTertiary : color;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: tokens.layout.touchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: tokens.spacing[2],
        marginHorizontal: -tokens.components.card.padding,
        ...(flush && { marginBottom: -tokens.components.card.padding }),
        paddingHorizontal: tokens.components.card.padding,
        borderTopWidth: tokens.components.card.borderWidth,
        borderTopColor: theme.divider,
        ...(flush && {
          borderBottomLeftRadius: tokens.components.card.radius - tokens.components.card.borderWidth,
          borderBottomRightRadius: tokens.components.card.radius - tokens.components.card.borderWidth,
        }),
        backgroundColor: pressed ? theme.surfaceSecondary : 'transparent',
      })}
    >
      {/* The spinner takes the icon's place, so nothing shifts. */}
      {spinner ? (
        <ButtonSpinner testID="card-spinner" color={tint} size={tokens.iconography.size.sm} />
      ) : (
        <Icon size={tokens.iconography.size.sm} strokeWidth={tokens.iconography.strokeWidth} color={tint} aria-hidden />
      )}
      <Text style={[tokens.typography.scale.bodyMedium, { color: tint, flex: 1 }]}>{label}</Text>
      {chevron && <ChevronRight size={tokens.iconography.size.sm} strokeWidth={tokens.iconography.strokeWidth} color={tint} aria-hidden />}
    </Pressable>
  );
}

// One companion (friends-edit, reference 1-empty / 2-typing / 5-complete): the name while typing, a summary once the name
// field was left, or a read-only card for a friend found by a code (Z1). The card keeps no friend of its own: the screen
// passes it and owns the sheets, so the same card serves the wizard and the screen of an existing trip.
export function FriendCard({
  title,
  number,
  friend,
  onNameChange,
  onOpenInterests,
  onOpenCode,
  nameError,
  interestsError,
  codeError,
  linkedAction,
  onNameCommit,
  bottomAction,
  busy = false,
  disabled = false,
  onLayout,
  testID,
}: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { layout } = useRowMotion();
  const reduceMotion = useReduceMotion() !== false;
  const nameRef = useRef<TextInputInstance>(null);
  const off = disabled || busy !== false;
  const isBusy = busy !== false;
  const [focused, setFocused] = useState(false);

  const name = friend.displayName.trim();
  const linked = Boolean(friend.friendCode);
  const [summary, setSummary] = useState(name !== '');
  const focusAfterEdit = useRef(false);
  // A blank or invalid name always means the name field; the summary comes back only after the field is left again.
  if (summary && (name === '' || nameError)) setSummary(false);
  const showSummary = summary && !linked;

  useEffect(() => {
    if (!focusAfterEdit.current) return;
    focusAfterEdit.current = false;
    nameRef.current?.focus();
  }, [showSummary]);

  const fade = FadeIn.duration(reduceMotion ? tokens.motion.reducedMaxDuration : tokens.motion.duration.fast).easing(
    Easing.bezier(...tokens.motion.easing.easeOutStrong).factory(),
  );
  const initial = name ? name.charAt(0).toLocaleUpperCase() : String(number);
  // Decorative: the name is always next to it, so a screen reader would hear it twice.
  const avatarView = (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Avatar testID="friend-avatar" name={name || title} initial={initial} size="md" />
    </View>
  );
  const pills = (
    <>
      {friend.interests.slice(0, MAX_PILLS).map((tag) => (
        <Pill key={tag} tag={tag} />
      ))}
      {friend.interests.length > MAX_PILLS && (
        <View
          style={{
            minHeight: chip.compactHeight,
            justifyContent: 'center',
            paddingHorizontal: chip.compactHorizontalPadding,
            borderRadius: chip.radius,
            borderWidth: chip.borderWidth,
            borderColor: theme.border,
            backgroundColor: theme.surfaceSecondary,
          }}
        >
          <Text style={[tokens.typography.scale.label, { color: theme.textSecondary }]}>{`+${friend.interests.length - MAX_PILLS}`}</Text>
        </View>
      )}
    </>
  );
  // The avatar stays level with the input box (under the label), also when an error line shows below it.
  const nameTop = tokens.typography.scale.label.lineHeight + tokens.components.input.labelGap + (tokens.components.input.height - tokens.components.avatar.md) / 2;
  const pillRow = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.spacing[2] } as const;
  const bottomRow = bottomAction && (
    <BottomRow
      label={bottomAction.label}
      accessibilityLabel={bottomAction.accessibilityLabel}
      onPress={bottomAction.onPress}
      color={bottomAction.destructive ? semantic.error[theme.mode] : theme.primary}
      icon={bottomAction.icon ?? (bottomAction.destructive ? Trash2 : X)}
      off={off}
      busy={isBusy}
      spinner={busy === 'remove'}
    />
  );
  const errorText = (text: string) => (
    <Text accessibilityRole="alert" style={[tokens.typography.scale.caption, { color: semantic.error[theme.mode] }]}>
      {text}
    </Text>
  );

  return (
    <Card testID={testID} onLayout={onLayout}>
      <Animated.View testID="friend-card-body" layout={layout}>
        {linked ? (
          <Animated.View key="linked" entering={fade} style={{ gap: tokens.spacing[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[3] }}>
              {avatarView}
              <View style={{ flex: 1, minWidth: 0, gap: tokens.spacing[1] }}>
                <Text numberOfLines={2} style={[tokens.typography.scale.h4, { color: theme.textPrimary }]}>
                  {friend.displayName}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[1] }}>
                  <Check size={tokens.iconography.size.xs} strokeWidth={tokens.iconography.strokeWidth} color={semantic.success[theme.mode]} aria-hidden />
                  <Text style={[tokens.typography.scale.caption, { color: theme.textSecondary }]}>{t('newTrip.friends.usesTravelo')}</Text>
                </View>
              </View>
              {linkedAction && (
                <TextButton
                  variant="ghost"
                  compact
                  label={linkedAction.label}
                  accessibilityLabel={`${linkedAction.label}, ${friend.displayName}`}
                  disabled={off}
                  onPress={linkedAction.onPress}
                />
              )}
            </View>
            {friend.interests.length > 0 && <View style={pillRow}>{pills}</View>}
            {codeError && errorText(codeError)}
            {bottomRow}
          </Animated.View>
        ) : showSummary ? (
          <Animated.View key="summary" entering={fade} style={{ gap: tokens.spacing[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[3] }}>
              {avatarView}
              <Text numberOfLines={2} style={[tokens.typography.scale.h4, { color: theme.textPrimary, flex: 1 }]}>
                {friend.displayName}
              </Text>
              <TextButton
                variant="ghost"
                compact
                label={t('newTrip.friends.editName')}
                accessibilityLabel={t('newTrip.friends.editNameLabel', { name })}
                // Off for any busy kind; for 'name' only `loading` (keeps today's look).
                disabled={disabled || (busy !== false && busy !== 'name')}
                loading={busy === 'name'}
                busy={isBusy}
                onPress={() => {
                  focusAfterEdit.current = true;
                  setSummary(false);
                }}
              />
            </View>
            <View style={pillRow}>
              {pills}
              <AddPill
                label={t(friend.interests.length > 0 ? 'newTrip.friends.addMore' : 'newTrip.friends.addInterests')}
                accessibilityLabel={t(friend.interests.length > 0 ? 'newTrip.friends.addMoreLabel' : 'newTrip.friends.addInterestsLabel', { name })}
                onPress={onOpenInterests}
                off={off}
                busy={isBusy}
                spinner={busy === 'interests'}
              />
            </View>
            {interestsError && errorText(interestsError)}
            {codeError && errorText(codeError)}
            {bottomRow}
          </Animated.View>
        ) : (
          <Animated.View key="entry" entering={fade}>
            <View testID="friend-card-fields" style={{ gap: tokens.layout.formFieldGap }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: tokens.spacing[3] }}>
                <View style={{ marginTop: nameTop }}>{avatarView}</View>
                <View style={{ flex: 1 }}>
                  <Field label={title} error={nameError}>
                    <TextInput
                      ref={nameRef}
                      accessibilityLabel={title}
                      accessibilityHint={nameError}
                      value={friend.displayName}
                      placeholder={t('newTrip.friends.name')}
                      placeholderTextColor={theme.textTertiary}
                      autoCapitalize="words"
                      onChangeText={onNameChange}
                      editable={!off}
                      onFocus={() => setFocused(true)}
                      onBlur={() => {
                        setFocused(false);
                        if (name !== '') setSummary(true);
                        onNameCommit?.(friend.displayName);
                      }}
                      {...inputCursorProps(theme)}
                      style={[inputBoxStyle(theme, { focused, error: Boolean(nameError) }), inputTextStyle(theme)]}
                    />
                  </Field>
                </View>
              </View>
              {name !== '' && (
                <View style={{ paddingLeft: tokens.components.avatar.md + tokens.spacing[3] }}>
                  <AddPill
                    large
                    label={t('newTrip.friends.addInterests')}
                    accessibilityLabel={t('newTrip.friends.addInterestsLabel', { name })}
                    onPress={onOpenInterests}
                    off={off}
                    busy={isBusy}
                    spinner={busy === 'interests'}
                  />
                  {interestsError && errorText(interestsError)}
                </View>
              )}
              {codeError && errorText(codeError)}
              {/* Together, so only the hairline separates the rows (the fields' gap would put 16 dp between them). */}
              {(onOpenCode || bottomRow) && (
                <View>
                  {onOpenCode && (
                    <BottomRow
                      label={t('newTrip.friends.codeRow')}
                      onPress={onOpenCode}
                      color={theme.primary}
                      icon={Link}
                      chevron
                      flush={!bottomAction}
                      off={off}
                      busy={isBusy}
                    />
                  )}
                  {bottomRow}
                </View>
              )}
            </View>
          </Animated.View>
        )}
      </Animated.View>
    </Card>
  );
}
