import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, View } from 'react-native';

import { findAirport, searchAirports } from '@/lib/airport-search';
import type { Airport } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Field, inputBoxStyle, inputCursorProps, inputTextStyle } from './Field';
import { FieldListBox, FieldOption } from './FieldOptions';

type Props = {
  label: string;
  /** Chosen airport's IATA code, or '' when none. */
  iata: string;
  onSelect: (airport: Airport | null) => void;
  error?: string;
  /** Called on every keystroke, e.g. to clear a stale error. */
  onQueryChange?: (text: string) => void;
};

const { listRow } = tokens.components;
const { scale } = tokens.typography;

// Type a city or code, pick from the bundled airport list (D9).
export function AirportField({ label, iata, onSelect, error, onQueryChange }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  // Text being typed; null shows the chosen airport.
  const [query, setQuery] = useState<string | null>(null);
  const chosen = iata ? findAirport(iata) : undefined;
  const shown = query ?? (chosen ? `${chosen.city} · ${chosen.iata}` : iata);
  const results = query ? searchAirports(query) : [];

  function type(text: string) {
    setQuery(text);
    onQueryChange?.(text);
    if (iata) onSelect(null);
  }

  function choose(airport: Airport) {
    onSelect(airport);
    setQuery(null);
  }

  return (
    <Field label={label} error={error}>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error}
        value={shown}
        onChangeText={type}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={t('airportField.placeholder')}
        placeholderTextColor={theme.textTertiary}
        {...inputCursorProps(theme)}
        autoCorrect={false}
        autoCapitalize="words"
        style={[inputBoxStyle(theme, { focused, error: Boolean(error) }), inputTextStyle(theme)]}
      />
      {query ? (
        <FieldListBox testID="airport-field-list">
          {results.length === 0 ? (
            <View style={{ padding: listRow.horizontalPadding }}>
              <Text style={[scale.bodyMedium, { color: theme.textPrimary }]}>{t('airportField.noResults')}</Text>
              <Text style={[scale.body, { color: theme.textSecondary }]}>{t('airportField.noResultsHint')}</Text>
            </View>
          ) : (
            results.map((airport, index) => (
              <FieldOption
                key={airport.iata}
                title={`${airport.city} · ${airport.iata}`}
                subtitle={airport.name}
                accessibilityLabel={`${airport.city} · ${airport.iata}, ${airport.name}`}
                first={index === 0}
                dividerTestID="airport-option-divider"
                onPress={() => choose(airport)}
              />
            ))
          )}
        </FieldListBox>
      ) : null}
    </Field>
  );
}
