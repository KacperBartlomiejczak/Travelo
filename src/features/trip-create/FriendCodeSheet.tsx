import * as Clipboard from 'expo-clipboard';
import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Field, inputBoxStyle, inputCursorProps } from '@/components/Field';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useFriendLookup } from '@/hooks/useFriendLookup';
import { useMyProfile } from '@/hooks/useProfile';
import { useIsOffline } from '@/providers/BudgetSync';
import { FRIEND_CODE_LENGTH, type FoundFriend } from '@/schemas';
import { focusRing, semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { friendCodeStatus, type CodeStatus } from './friend-code';

type Props = {
  visible: boolean;
  /** Codes already found for the other friends of the trip. */
  takenCodes: readonly string[];
  onFound: (code: string, friend: FoundFriend) => void;
  onClose: () => void;
  onDismissed?: () => void;
};

// Shown under the field, never as a full-screen error (friends-edit D2).
const MESSAGE_KEYS: Partial<Record<CodeStatus, string>> = {
  unknown: 'newTrip.friends.codeUnknown',
  own: 'newTrip.friends.codeOwn',
  duplicate: 'newTrip.friends.codeDuplicate',
  offline: 'newTrip.friends.codeOffline',
  unreachable: 'newTrip.friends.codeOffline',
  failed: 'newTrip.friends.codeCheckFailed',
};

// Adds a friend by their Travelo friend code: one big field, Paste, a status line and a pinned "Add friend" that is on
// only for a found friend. The status comes from the same rules as the friend card (friend-code.ts).
export function FriendCodeSheet({ visible, takenCodes, onFound, onClose, onDismissed }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const offline = useIsOffline();
  const { data: mine } = useMyProfile();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [pasteFocused, setPasteFocused] = useState(false);

  // Opening starts from an empty field (state adjusted during render, as BottomSheet does).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setText('');
  }

  const known = { text, linked: false, offline, ownCode: mine?.profile.friendCode, takenCodes };
  const { status: beforeServer, code } = friendCodeStatus(known);
  const { data: found, error, isError } = useFriendLookup(beforeServer === 'checking' ? code : null);
  const { status } = friendCodeStatus({ ...known, lookup: { data: found, error, isError } });
  const friend = status === 'found' && code !== null && found ? found : null;

  const messageKey = MESSAGE_KEYS[status];
  // Offline with nothing typed is only the reason the field is off, not an error.
  const quiet = status === 'offline' && text.trim() === '';
  const message = messageKey ? t(messageKey) : undefined;
  const hint = quiet ? message : status === 'empty' || status === 'incomplete' ? t('newTrip.friends.codeSheet.format') : undefined;

  // A clipboard answer counts only if nothing happened since the tap: typing, a newer paste, or the sheet closing or opening.
  const pasteTurn = useRef(0);
  useEffect(() => {
    pasteTurn.current++;
  }, [visible]);

  function paste() {
    const turn = ++pasteTurn.current;
    Clipboard.getStringAsync()
      .then((pasted) => {
        const next = pasted.trim().toUpperCase().slice(0, FRIEND_CODE_LENGTH);
        if (next && turn === pasteTurn.current) setText(next);
      })
      .catch(() => {});
  }

  const { spacing, typography } = tokens;
  return (
    <BottomSheet
      visible={visible}
      title={t('newTrip.friends.codeSheet.title')}
      onClose={onClose}
      onDismissed={onDismissed}
      footer={
        <PrimaryButton
          label={t('newTrip.friends.codeSheet.add')}
          disabled={friend === null}
          onPress={() => friend && code && onFound(code, friend)}
        />
      }
    >
      <View style={{ gap: spacing[4] }}>
        <Text style={[typography.scale.body, { color: theme.textSecondary }]}>{t('newTrip.friends.codeSheet.hint')}</Text>
        <Field label={t('newTrip.friends.code')} hint={hint} error={quiet ? undefined : message}>
          <View
            style={[
              inputBoxStyle(theme, { focused, error: Boolean(message) && !quiet, disabled: offline }),
              { minHeight: tokens.components.input.height + spacing[3], flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
            ]}
          >
            <TextInput
              accessibilityLabel={t('newTrip.friends.code')}
              value={text}
              onChangeText={(next) => {
                pasteTurn.current++;
                setText(next.toUpperCase());
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              editable={!offline}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              // D40: Android IMEs hold a composing word until blur, so JS saw 5 or 1 characters; this keyboard does not compose.
              keyboardType="visible-password"
              maxLength={FRIEND_CODE_LENGTH}
              placeholderTextColor={theme.textTertiary}
              {...inputCursorProps(theme)}
              style={[typography.component.friendCode, { flex: 1, minWidth: 0, color: offline ? theme.textTertiary : theme.textPrimary }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('newTrip.friends.codeSheet.pasteLabel')}
              accessibilityState={{ disabled: offline }}
              disabled={offline}
              hitSlop={{ top: spacing[1], bottom: spacing[1], left: spacing[1], right: spacing[1] }}
              onPress={paste}
              onFocus={() => setPasteFocused(true)}
              onBlur={() => setPasteFocused(false)}
              style={({ pressed }) => ({
                flexShrink: 0,
                minHeight: tokens.layout.touchTarget - 2 * spacing[1], // with the hitSlop below: a 48 dp target
                paddingHorizontal: spacing[3],
                justifyContent: 'center',
                borderRadius: tokens.radii.sm,
                backgroundColor: pressed ? theme.surfaceTertiary : theme.surfaceSecondary,
                ...(pasteFocused && {
                  outlineStyle: 'solid' as const,
                  outlineWidth: focusRing.width,
                  outlineOffset: focusRing.offset,
                  outlineColor: semantic[focusRing.color][theme.mode],
                }),
              })}
            >
              <Text style={[typography.scale.label, { color: offline ? theme.textTertiary : theme.primary }]}>{t('newTrip.friends.codeSheet.paste')}</Text>
            </Pressable>
          </View>
        </Field>
        {status === 'limit' && (
          // Not a field error: nothing is wrong with the code.
          <Text accessibilityRole="alert" style={[typography.scale.caption, { color: theme.textSecondary }]}>
            {t('newTrip.friends.codeSheet.limit')}
          </Text>
        )}
        {status === 'checking' && (
          <View
            accessible
            accessibilityLabel={t('newTrip.friends.codeChecking')}
            accessibilityLiveRegion="polite"
            accessibilityState={{ busy: true }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}
          >
            <ActivityIndicator color={theme.textSecondary} />
            <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{t('newTrip.friends.codeChecking')}</Text>
          </View>
        )}
        {friend && (
          <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
            <Check size={tokens.iconography.size.sm} strokeWidth={tokens.iconography.strokeWidth} color={semantic.success[theme.mode]} aria-hidden />
            <Text style={[typography.scale.bodyMedium, { color: theme.textPrimary }]}>{t('newTrip.friends.codeSheet.found', { name: friend.username })}</Text>
          </View>
        )}
      </View>
    </BottomSheet>
  );
}
