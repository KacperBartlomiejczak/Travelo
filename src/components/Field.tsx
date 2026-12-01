import { CircleAlert } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Text, View, type TextStyle } from 'react-native';

import type { Theme } from '@/theme/theme';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  /** For a control that is long (a list of chips): the hint and the error sit right under the label instead of under the control. */
  messagesFirst?: boolean;
  children: ReactNode;
};

const { input } = tokens.components;
const { scale } = tokens.typography;
const helperGap = input.labelGap; // alpine.css .field: 6 between every child

// External label, control, helper or error line (DESIGN §8 field rules, alpine.css `.field`). A hint sits where the error would; while an error shows, the hint is hidden.
export function Field({ label, optional = false, hint, error, messagesFirst = false, children }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const errorColor = semantic.error[theme.mode];
  const messages =
    error || hint ? (
      <View testID="field-messages" style={messagesFirst ? { marginBottom: helperGap } : { marginTop: helperGap }}>
        {error ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[1] }}>
            <CircleAlert
              testID="field-error-icon"
              size={tokens.iconography.size.xs}
              strokeWidth={tokens.iconography.strokeWidth}
              color={errorColor}
              aria-hidden
            />
            <Text
              accessibilityLiveRegion="polite"
              style={[scale.caption, { color: errorColor, flexShrink: 1 }]}
            >
              {error}
            </Text>
          </View>
        ) : (
          <Text style={[scale.caption, { color: theme.textSecondary }]}>{hint}</Text>
        )}
      </View>
    ) : null;
  return (
    <View>
      <Text style={[scale.label, { color: theme.textSecondary, marginBottom: input.labelGap }]}>
        {label}
        {optional && <Text style={{ color: theme.textTertiary }}>{` ${t('common.optional')}`}</Text>}
      </Text>
      {messagesFirst && messages}
      {children}
      {!messagesFirst && messages}
    </View>
  );
}

type InputState = { focused: boolean; error: boolean; disabled?: boolean };

/** 1dp border; 2dp primary when focused; 2dp error on error (DESIGN §8). Disabled stays 1dp default unless there is an error. */
export function inputBorder(theme: Theme, { focused, error, disabled = false }: InputState): { borderWidth: number; borderColor: string } {
  // D16: an error stays visible on a disabled field.
  if (error) return { borderWidth: input.focusBorderWidth, borderColor: semantic.error[theme.mode] };
  if (disabled) return { borderWidth: input.borderWidth, borderColor: theme.border };
  if (focused) return { borderWidth: input.focusBorderWidth, borderColor: theme.primary };
  return { borderWidth: input.borderWidth, borderColor: theme.border };
}

/** Box of a text-like control: 52dp, padding 14 less what the thicker border takes, radius 12 (alpine.css `.input`). */
// Plain numbers/strings so the style fits both View (Pressable) and Text (TextInput) props.
export function inputBoxStyle(
  theme: Theme,
  state: InputState,
): {
  minHeight: number;
  paddingHorizontal: number;
  borderRadius: number;
  backgroundColor: string;
  borderWidth: number;
  borderColor: string;
  outlineStyle: 'solid';
  outlineWidth: number;
} {
  const border = inputBorder(theme, state);
  return {
    minHeight: input.height,
    // Web: no browser focus outline over the 2dp focus border.
    outlineStyle: 'solid',
    outlineWidth: 0,
    // The thicker focus/error border is paid for by the padding, so the text does not move.
    paddingHorizontal: input.horizontalPadding - (border.borderWidth - input.borderWidth),
    borderRadius: input.radius,
    backgroundColor: state.disabled ? theme.surfaceSecondary : theme.surface,
    ...border,
  };
}

export function inputTextStyle(theme: Theme, disabled = false): TextStyle {
  return { ...scale.bodyLarge, color: disabled ? theme.textTertiary : theme.textPrimary };
}

/** Cursor in primary (D42: pine has no dark variant). iOS has no separate cursor color; Android keeps its own selection highlight. */
export function inputCursorProps(theme: Theme): { cursorColor: string; selectionColor?: string } {
  return { cursorColor: theme.primary, ...(Platform.OS === 'ios' && { selectionColor: theme.primary }) };
}
