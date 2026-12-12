import * as Clipboard from 'expo-clipboard';
import { Check, Copy, Share2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Share, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { IconButton } from '@/components/IconButton';
import * as haptics from '@/hooks/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { code: string; testID?: string; onCopied?: () => void };

const { friendCodeBox, iconButton } = tokens.components;
const { motion } = tokens;
const [x1, y1, x2, y2] = motion.easing.easeOutStrong;

// Friend-code share box (DESIGN §8.12, D25): label, the code, a ready status line and a share button. Sharing uses the
// system sheet; cancelling or a failure is silent.
export function FriendCodeBox({ code, testID, onCopied }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();

  const share = () => {
    Share.share({ message: t('profile.shareMessage', { code }) }).catch(() => {});
  };

  // Copy feedback (DESIGN §7, §8.12): the check replaces the copy icon over `fast`, then returns after `copyFeedback`.
  const reduceMotion = useReduceMotion();
  const [copied, setCopied] = useState(false);
  const progress = useSharedValue(1);
  const iconStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    // The check grows from enterScale, never from 0 (emil).
    transform: [{ scale: motion.enterScale + (1 - motion.enterScale) * progress.value }],
  }));
  const revertTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true; // StrictMode runs mount -> cleanup -> mount
    return () => {
      mounted.current = false;
      clearTimeout(revertTimer.current);
    };
  }, []);
  const copy = () => {
    Clipboard.setStringAsync(code)
      .then(() => {
        // The write can resolve after the screen is gone: no announce, no state, no timer then.
        if (!mounted.current) return;
        haptics.selection();
        AccessibilityInfo.announceForAccessibility(t('profile.codeCopied'));
        setCopied(true);
        onCopied?.();
        // Every copy restarts the full feedback window.
        clearTimeout(revertTimer.current);
        revertTimer.current = setTimeout(() => setCopied(false), motion.copyFeedback);
        if (reduceMotion !== false) return; // reduced (or not yet known): instant swap, no scale
        progress.set(0);
        progress.set(withTiming(1, { duration: motion.duration.fast, easing: Easing.bezier(x1, y1, x2, y2) }));
      })
      .catch(() => {});
  };

  return (
    <View
      testID={testID}
      style={{
        backgroundColor: theme.surfaceSecondary,
        borderRadius: friendCodeBox.radius,
        padding: friendCodeBox.padding,
        flexDirection: 'column',
        gap: tokens.spacing[2],
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[2] }}>
        <View
          testID="friend-code-text"
          accessible
          accessibilityLabel={t('profile.friendCodeSpoken', { code: code.split('').join(' ') })}
          style={{ flex: 1, gap: tokens.layout.tightGap }}
        >
          <Text style={[tokens.typography.scale.label, { color: theme.textSecondary }]}>{t('profile.friendCode')}</Text>
          <Text style={[tokens.typography.component.friendCode, { color: theme.textPrimary }]}>{code}</Text>
        </View>
        <View
          style={{
            width: iconButton.size,
            height: iconButton.size,
            borderRadius: iconButton.radius,
            backgroundColor: theme.surface,
            overflow: 'hidden',
          }}
        >
          <Animated.View testID="friend-code-copy-anim" style={iconStyle}>
            <IconButton
              icon={copied ? Check : Copy}
              iconTestID={copied ? 'friend-code-check-icon' : 'friend-code-copy-icon'}
              label={t('profile.copyCode')}
              onPress={copy}
            />
          </Animated.View>
        </View>
        {/* alpine.css `.icon-btn` on `surface`, as in the mockup */}
        <View
          testID="friend-code-share-tile"
          style={{
            width: iconButton.size,
            height: iconButton.size,
            borderRadius: iconButton.radius,
            backgroundColor: theme.surface,
            overflow: 'hidden',
          }}
        >
          <IconButton icon={Share2} label={t('profile.shareCode')} onPress={share} />
        </View>
      </View>
      <Text style={[tokens.typography.scale.caption, { color: theme.textSecondary }]}>{t('profile.friendCodeReady')}</Text>
    </View>
  );
}
