import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Field, inputBoxStyle, inputCursorProps } from './Field';

type Props = {
  label: string;
  /** The amount as typed. */
  amountText: string;
  currency: string;
  onChangeText: (text: string) => void;
  error?: string;
  /** Takes the focus (and the numeric keyboard) when it appears, e.g. quick-add expense. */
  autoFocus?: boolean;
};

const { input } = tokens.components;
const { scale } = tokens.typography;
// DESIGN mockup 2B: the large amount box is 72 high (52 + 20).
const amountHeight = input.height + tokens.spacing[5];

// Amount + its currency code side by side (DESIGN §8 field rules, mockup 2B); money is never shown without a currency.
export function AmountField({ label, amountText, currency, onChangeText, error, autoFocus }: Props) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Field label={label} error={error}>
      <View
        testID="amount-field-box"
        style={{
          ...inputBoxStyle(theme, { focused, error: Boolean(error) }),
          flexDirection: 'row',
          alignItems: 'center',
          gap: tokens.spacing[2],
          minHeight: amountHeight,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error}
          value={amountText}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="decimal-pad"
          autoFocus={autoFocus}
          placeholder="0"
          placeholderTextColor={theme.textTertiary}
          {...inputCursorProps(theme)}
          style={[
            scale.numericDisplay,
            { flex: 1, minWidth: 0, color: theme.textPrimary, outlineStyle: 'solid', outlineWidth: 0 },
          ]}
        />
        <Text style={[scale.h4, { color: theme.textSecondary, flexShrink: 0 }]}>{currency}</Text>
      </View>
    </Field>
  );
}
