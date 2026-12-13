import { useState } from 'react';

import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import type { DateTimeFieldProps } from './DateTimeFieldBase';
import { Field, inputBoxStyle } from './Field';

// Web: the browser's date-time input (the @expo/ui picker renders nothing on web).
export function DateTimeField({ label, value, onChange, error }: DateTimeFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const box = inputBoxStyle(theme, { focused, error: Boolean(error) });
  return (
    <Field label={label} error={error}>
      <input
        type="datetime-local"
        aria-label={label}
        value={value}
        onChange={(event: { target: { value: string } }) => onChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          boxSizing: 'border-box',
          width: '100%',
          minWidth: 0,
          maxWidth: '100%',
          minHeight: box.minHeight,
          padding: `0 ${box.paddingHorizontal}px`,
          borderRadius: box.borderRadius,
          border: `${box.borderWidth}px solid ${box.borderColor}`,
          outline: 'none',
          backgroundColor: box.backgroundColor,
          color: theme.textPrimary,
          fontFamily: tokens.typography.scale.bodyLarge.fontFamily,
          fontSize: tokens.typography.scale.bodyLarge.fontSize,
          fontVariantNumeric: 'tabular-nums',
          colorScheme: theme.mode,
        }}
      />
    </Field>
  );
}
