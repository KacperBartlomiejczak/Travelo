import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { fromPickerDate, toPickerDate } from '@/lib/date-time';
import { useTheme } from '@/theme/useTheme';

import { DateTimeFieldBase, fallbackSuggestion, type DateTimeFieldProps } from './DateTimeFieldBase';

export type DateTimeFieldPickerProps = Pick<DateTimeFieldProps, 'value' | 'suggested' | 'onChange'>;

type Props = DateTimeFieldProps & {
  /** Controlled expanded state for coordinating mutual exclusion across sibling fields. */
  open?: boolean;
  /** Called when the field trigger is pressed; used with `open` for parent-controlled state. */
  onOpenChange?: (open: boolean) => void;
  /** Render the wheel picker inside this field when open (default true). */
  inlinePicker?: boolean;
};

function DateTimeFieldPicker({ value, suggested, onChange }: DateTimeFieldPickerProps) {
  const { i18n } = useTranslation();
  const theme = useTheme();
  const start = value || suggested || fallbackSuggestion();

  return (
    <DateTimePicker
      mode="datetime"
      display="spinner"
      value={toPickerDate(start)}
      timeZoneName="UTC"
      locale={i18n.language}
      accentColor={theme.primary}
      themeVariant={theme.mode}
      onValueChange={(_, date?: Date) => {
        if (!date) return;
        onChange(fromPickerDate(date));
      }}
    />
  );
}

function DateTimeFieldImpl({
  label,
  value,
  onChange,
  suggested,
  error,
  open,
  onOpenChange,
  inlinePicker = true,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;
  const start = value || suggested || fallbackSuggestion();

  function toggle() {
    // The wheel shows a value right away, so opening an empty field takes that value.
    if (!isOpen && !value) onChange(start);
    const next = !isOpen;
    if (!isControlled) setInternalOpen(next);
    onOpenChange?.(next);
  }

  return (
    <DateTimeFieldBase label={label} value={value} error={error} open={isOpen} onPress={toggle}>
      {inlinePicker && isOpen && <DateTimeFieldPicker value={value} suggested={suggested} onChange={onChange} />}
    </DateTimeFieldBase>
  );
}

DateTimeFieldImpl.Picker = DateTimeFieldPicker;

// iOS: tapping the field shows a wheel picker under it (D24); Android/Web variants omit `.Picker`.
export const DateTimeField: ((props: Props) => ReactElement) & {
  Picker?: typeof DateTimeFieldPicker;
} = DateTimeFieldImpl;
