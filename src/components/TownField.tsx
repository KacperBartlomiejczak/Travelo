import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, View } from 'react-native';

import { useAnnounce } from '@/hooks/useAnnounce';
import { useTownSearch } from '@/hooks/useTownSearch';
import { toLocale } from '@/lib/app-locale';
import { useIsOffline } from '@/providers/BudgetSync';
import { MAX_TOWN_DISTANCE_KM, type TownSuggestion } from '@/schemas';
import { partnerBrand, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ButtonSpinner } from './ButtonSpinner';
import { Field, inputBoxStyle, inputCursorProps, inputTextStyle } from './Field';
import { FieldListBox, FieldOption } from './FieldOptions';
import { TextButton } from './TextButton';

type Props = {
  tripId: string;
  label: string;
  /** Called with the town the user tapped; typed text alone never selects. */
  onSelect: (town: TownSuggestion) => void;
  /** Opens the paywall when the server says the account is not PRO. */
  onUpgrade: () => void;
  error?: string;
  /** Called on every keystroke, e.g. to clear a stale error. */
  onQueryChange?: (text: string) => void;
};

const { listRow } = tokens.components;
const { scale } = tokens.typography;
const NONE: TownSuggestion[] = [];
const MESSAGE_KEY: Partial<Record<string, string>> = {
  empty: 'plan.wizard.towns.empty',
  offline: 'plan.wizard.towns.offline',
  limit: 'plan.wizard.towns.limit',
  error: 'plan.wizard.towns.error',
  pro_required: 'plan.wizard.towns.pro',
};
// Google Maps Platform: the name must stay exactly this, in every language (so not an i18n key).
const ATTRIBUTION = 'Google Maps';

// Type at least 3 letters, pick a town from the Google suggestions (plan-towns D1).
export function TownField({ tripId, label, onSelect, onUpgrade, error, onQueryChange }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const offline = useIsOffline();
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState('');
  const { status, towns, retry } = useTownSearch({ tripId, text, locale: toLocale(i18n.language), enabled: true });

  function type(next: string) {
    setText(next);
    onQueryChange?.(next);
  }

  function choose(town: TownSuggestion) {
    onSelect(town);
    setText('');
  }

  // The rows stay while the next search runs, so the box does not collapse on every keystroke; any other status replaces them.
  const [kept, setKept] = useState(NONE);
  const rows = status === 'results' ? towns : status === 'loading' ? kept : NONE;
  if (rows !== kept) setKept(rows);
  const refreshing = status === 'loading' && rows.length > 0;

  const messageKey = MESSAGE_KEY[status];
  // iOS has no live regions, so it announces every message; Android only the suggestions (the messages have a live region).
  // Loading is not announced, it would talk over every typed letter.
  useAnnounce(status === 'results' ? towns.map((town) => town.name).join(', ') : messageKey ? t(messageKey) : null, status === 'results');

  const message = (...actions: { label: string; onPress: () => void }[]) => (
    <View style={{ padding: listRow.horizontalPadding, gap: tokens.spacing[2], alignItems: 'flex-start' }}>
      <Text accessibilityLiveRegion="polite" style={[scale.body, { color: theme.textPrimary }]}>
        {t(messageKey ?? '')}
      </Text>
      {actions.map((action) => (
        <TextButton key={action.label} variant="secondary" label={action.label} onPress={action.onPress} />
      ))}
    </View>
  );
  const tryAgain = { label: t('plan.side.retry'), onPress: retry };

  let body = null;
  if (rows.length > 0) {
    body = (
      <>
        {rows.map((town, index) => (
          <FieldOption
            key={town.placeId}
            title={town.name}
            subtitle={town.region}
            accessibilityLabel={town.region ? `${town.name}, ${town.region}` : town.name}
            first={index === 0}
            dividerTestID="town-option-divider"
            onPress={() => choose(town)}
          />
        ))}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: listRow.horizontalPadding,
            paddingVertical: tokens.spacing[2],
          }}
        >
          <Text numberOfLines={1} style={[scale.body, { color: partnerBrand.google.attribution[theme.mode] }]}>
            {ATTRIBUTION}
          </Text>
          {refreshing && <ButtonSpinner testID="town-field-refreshing" color={theme.textSecondary} />}
        </View>
      </>
    );
  } else if (status === 'loading') {
    const loading = t('plan.wizard.towns.loading');
    body = (
      <View
        accessible
        accessibilityLabel={loading}
        accessibilityState={{ busy: true }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[2], padding: listRow.horizontalPadding }}
      >
        <ButtonSpinner color={theme.textSecondary} />
        <Text style={[scale.body, { color: theme.textSecondary }]}>{loading}</Text>
      </View>
    );
  } else if (status === 'empty') {
    body = (
      <View style={{ padding: listRow.horizontalPadding }}>
        <Text accessibilityLiveRegion="polite" style={[scale.bodyMedium, { color: theme.textPrimary }]}>
          {t('plan.wizard.towns.empty')}
        </Text>
        <Text style={[scale.body, { color: theme.textSecondary }]}>{t('plan.wizard.towns.emptyHint', { km: MAX_TOWN_DISTANCE_KM })}</Text>
      </View>
    );
  } else if (status === 'offline') {
    // Offline for real: nothing to retry. The call failed as offline but the phone is online again: trying again can work.
    body = offline ? message() : message(tryAgain);
  } else if (status === 'limit') {
    body = message();
  } else if (status === 'error') {
    body = message(tryAgain);
  } else if (status === 'pro_required') {
    // After buying PRO the same text can be searched again: no automatic retry.
    body = message({ label: t('plan.replan.seePro'), onPress: onUpgrade }, tryAgain);
  }

  return (
    <Field label={label} error={error}>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error}
        value={text}
        onChangeText={type}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={t('plan.wizard.towns.placeholder')}
        placeholderTextColor={theme.textTertiary}
        {...inputCursorProps(theme)}
        autoCorrect={false}
        autoCapitalize="words"
        style={[inputBoxStyle(theme, { focused, error: Boolean(error) }), inputTextStyle(theme)]}
      />
      {body && (
        <FieldListBox testID="town-field-list" busy={refreshing}>
          {body}
        </FieldListBox>
      )}
    </Field>
  );
}
