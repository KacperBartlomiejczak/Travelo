import { ArrowLeft, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';

import { AIButton } from '@/components/AIButton';
import { AirportField } from '@/components/AirportField';
import { Chip } from '@/components/Chip';
import { Field, inputBoxStyle, inputTextStyle } from '@/components/Field';
import { IconButton } from '@/components/IconButton';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TownField } from '@/components/TownField';
import { ProBadge } from '@/features/profile/ProBadge';
import { useScrollFocusedFieldIntoView } from '@/features/trip-create/WizardScreen';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { toLocale } from '@/lib/app-locale';
import {
  type Airport,
  type GenerateTripPlanRequest,
  GenerateTripPlanRequestSchema,
  MAX_EXTRA_CITIES,
  MAX_PLAN_TOWNS,
  PLAN_RADII_KM,
  type PlanPreference,
  type TownSuggestion,
} from '@/schemas';
import { components, focusRing, iconography, layout, motion, semantic, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  tripId: string;
  destination: Airport;
  onSubmit: (request: GenerateTripPlanRequest) => void;
  onCancel: () => void;
  /** False while the Plan screen is not focused, so system Back is left to other screens. */
  backActive?: boolean;
  /** Places picked for this plan (plan-offline D15). */
  requiredPlaceIds?: string[];
  /** PRO unlocks choosing towns (plan-towns D2); without it the field is a button that opens the PRO sheet. */
  isPro?: boolean;
  onUpgrade?: () => void;
  /** Days of the trip, first to last: no more towns than days can be asked for. */
  tripDays?: number;
  /** Distance from the top of the window to this form, for the keyboard padding. */
  keyboardOffset?: number;
  /** What the organizer had chosen before; only the starting state of the form. */
  initial?: PlanWizardChoices;
  /** Called with the form's choices (town names included) right before `onSubmit`. */
  onChoices?: (choices: PlanWizardChoices) => void;
};

type ScopeChoice = 'city_only' | 'nearby';
type Radius = (typeof PLAN_RADII_KM)[number];

/** Everything the form holds, so "Change settings" can open it again as it was. */
export type PlanWizardChoices = {
  scope: ScopeChoice;
  radiusKm: Radius;
  cities: Airport[];
  towns: TownSuggestion[];
  preferences: PlanPreference[];
};
const DEFAULT_RADIUS_KM: Radius = 100;

const { chip } = components;

const PREFERENCES: { value: PlanPreference; key: string }[] = [
  { value: 'pace_relaxed', key: 'relaxed' },
  { value: 'pace_intense', key: 'intense' },
  { value: 'more_food', key: 'food' },
  { value: 'no_museums', key: 'noMuseums' },
];
const PACE_OPPOSITE: Partial<Record<PlanPreference, PlanPreference>> = {
  pace_relaxed: 'pace_intense',
  pace_intense: 'pace_relaxed',
};

// A chosen extra city or town; removing it is one 48dp target (the chip is 36dp visually, hitSlop covers the rest; DESIGN §4.3, §8.6).
function RemovableTag({ label, accessibilityLabel, onRemove }: { label: string; accessibilityLabel: string; onRemove: () => void }) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion() === true;
  const [focused, setFocused] = useState(false);
  const slop = (chip.hitHeight - chip.visualHeight) / 2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={{ top: slop, bottom: slop, left: 0, right: 0 }}
      onPress={onRemove}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => ({
        minHeight: chip.visualHeight,
        minWidth: layout.touchTarget,
        maxWidth: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: chip.iconGap,
        paddingHorizontal: chip.horizontalPadding,
        paddingVertical: spacing[1],
        borderRadius: chip.radius,
        borderWidth: chip.borderWidth,
        borderColor: theme.primary,
        backgroundColor: pressed ? theme.surfaceTertiary : theme.primarySoft,
        ...(pressed && !reduceMotion ? { transform: [{ scale: motion.press.chip }] } : {}),
        ...(focused
          ? {
              outlineStyle: 'solid' as const,
              outlineWidth: focusRing.width,
              outlineOffset: focusRing.offset,
              outlineColor: semantic[focusRing.color][theme.mode],
            }
          : {}),
      })}
    >
      <Text style={[typography.scale.label, { color: theme.primary, flexShrink: 1 }]}>{label}</Text>
      <X size={chip.iconSize} strokeWidth={iconography.strokeWidth} color={theme.primary} aria-hidden />
    </Pressable>
  );
}

// What a free account sees instead of the town field: it looks like the empty field and opens the PRO sheet.
function LockedTownField({ label, onPress }: { label: string; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Field label={t('plan.wizard.towns.field')}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => ({
          ...inputBoxStyle(theme, { focused, error: false }),
          justifyContent: 'center',
          ...(pressed ? { backgroundColor: theme.surfaceSecondary } : {}),
        })}
      >
        <Text style={{ ...inputTextStyle(theme), color: theme.textTertiary }}>{t('plan.wizard.towns.placeholder')}</Text>
      </Pressable>
    </Field>
  );
}

// The AI plan form (ai-trip-plan D2, D4-D7; alpine-redesign D31): left-aligned form from top, all sections under each other, no steps and no transitions.
export function PlanWizard({ tripId, destination, onSubmit, onCancel, backActive = true, requiredPlaceIds = [], isPro = false, onUpgrade, tripDays = MAX_PLAN_TOWNS, keyboardOffset = 0, initial, onChoices }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // The suggestions open below the field: leave room for a few rows, not just a gap.
  const keyboardScrollProps = useScrollFocusedFieldIntoView(scrollRef, components.listRow.minHeight * 3);
  // The server refuses more towns than days (each gets at least one).
  const maxTowns = Math.min(MAX_PLAN_TOWNS, tripDays);
  const [scope, setScope] = useState<ScopeChoice>(() => initial?.scope ?? 'city_only');
  const [radiusKm, setRadiusKm] = useState<Radius>(() => initial?.radiusKm ?? DEFAULT_RADIUS_KM);
  const [cities, setCities] = useState<Airport[]>(() => initial?.cities ?? []);
  const [cityError, setCityError] = useState<string | undefined>();
  // The trip may have fewer days than when the choices were made: keep only the towns that fit.
  const [towns, setTowns] = useState<TownSuggestion[]>(() => initial?.towns.slice(0, maxTowns) ?? []);
  const [townError, setTownError] = useState<string | undefined>();
  const [preferences, setPreferences] = useState<PlanPreference[]>(() => initial?.preferences ?? []);

  // System Back acts like the Cancel button (ai-trip-plan D24).
  useEffect(() => {
    if (!backActive) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onCancel();
      return true;
    });
    return () => subscription.remove();
  });

  function addCity(airport: Airport | null) {
    if (!airport) return;
    if (airport.iata === destination.iata || cities.some((c) => c.iata === airport.iata)) {
      setCityError(t('plan.wizard.cities.invalid'));
      return;
    }
    setCityError(undefined);
    setCities([...cities, airport]);
  }

  function addTown(town: TownSuggestion) {
    if (towns.some((x) => x.placeId === town.placeId)) {
      setTownError(t('plan.wizard.towns.duplicate'));
      return;
    }
    setTownError(undefined);
    setTowns([...towns, town]);
  }

  function togglePreference(value: PlanPreference) {
    setPreferences((current) =>
      current.includes(value)
        ? current.filter((p) => p !== value)
        : [...current.filter((p) => p !== PACE_OPPOSITE[value]), value],
    );
  }

  function submit() {
    const request = GenerateTripPlanRequestSchema.safeParse({
      tripId,
      scope: scope === 'nearby' ? { kind: 'nearby', radiusKm } : { kind: 'city_only' },
      extraCities: cities.map((c) => c.iata),
      preferences,
      locale: toLocale(i18n.language),
      ...(towns.length > 0 ? { townPlaceIds: towns.map((x) => x.placeId) } : {}),
      ...(requiredPlaceIds.length > 0 ? { requiredPlaceIds } : {}),
    });
    if (!request.success) return;
    onChoices?.({ scope, radiusKm, cities, towns, preferences });
    onSubmit(request.data);
  }

  // `shrink`: next to a badge, so a large font wraps the title instead of pushing the badge out.
  const title = (text: string, shrink = false) => (
    <Text accessibilityRole="header" style={[typography.scale.h3, { color: theme.textPrimary, textAlign: 'left' }, shrink && { flexShrink: 1 }]}>
      {text}
    </Text>
  );
  const hint = (text: string) => (
    <Text style={[typography.scale.body, { color: theme.textSecondary, textAlign: 'left' }]}>{text}</Text>
  );
  const section = { gap: spacing[4] } as const;
  const chipRow = { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', gap: spacing[2] } as const;

  return (
    // `padding` on Android too: with edge-to-edge the window is not resized for the keyboard.
    <KeyboardAvoidingView testID="plan-wizard-frame" behavior="padding" keyboardVerticalOffset={keyboardOffset} style={{ flex: 1 }}>
      <View testID="plan-wizard-header" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingBottom: spacing[2] }}>
        <IconButton icon={ArrowLeft} label={t('plan.wizard.cancel')} onPress={onCancel} />
        <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary, flex: 1 }]}>
          {t('plan.side.emptyAction')}
        </Text>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        ref={scrollRef}
        testID="plan-wizard"
        keyboardShouldPersistTaps="handled"
        {...keyboardScrollProps}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-start', gap: spacing[6] }}
      >
        <View style={section}>
          {title(t('plan.wizard.scope.title'))}
          <SegmentedControl
            label={t('plan.wizard.scope.label')}
            options={[
              { value: 'city_only', label: t('plan.wizard.scope.only', { city: destination.city }) },
              { value: 'nearby', label: t('plan.wizard.scope.nearby') },
            ]}
            value={scope}
            onChange={setScope}
          />
        </View>
        {scope === 'nearby' && (
          <View style={section}>
            {title(t('plan.wizard.radius.title'))}
            <SegmentedControl
              label={t('plan.wizard.radius.label')}
              options={PLAN_RADII_KM.map((km) => ({ value: String(km), label: t('plan.wizard.radius.option', { km }) }))}
              value={String(radiusKm)}
              onChange={(value) => setRadiusKm(Number(value) as Radius)}
            />
          </View>
        )}
        <View style={section}>
          {title(t('plan.wizard.cities.title'))}
          {hint(t('plan.wizard.cities.hint', { max: MAX_EXTRA_CITIES }))}
          {cities.length > 0 && (
            <View testID="plan-wizard-cities-chips" style={chipRow}>
              {cities.map((airport) => (
                <RemovableTag
                  key={airport.iata}
                  label={airport.city}
                  accessibilityLabel={t('plan.wizard.cities.remove', { city: airport.city })}
                  onRemove={() => setCities(cities.filter((c) => c.iata !== airport.iata))}
                />
              ))}
            </View>
          )}
          {cities.length < MAX_EXTRA_CITIES && (
            <AirportField label={t('plan.wizard.cities.field')} iata="" onSelect={addCity} error={cityError} onQueryChange={() => setCityError(undefined)} />
          )}
        </View>
        <View style={section}>
          <View testID="plan-wizard-towns-title-row" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
            {title(t('plan.wizard.towns.title'), true)}
            {/* The locked button's label already says "PRO feature"; keep the badge out of the reading order. */}
            {!isPro && (
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <ProBadge force />
              </View>
            )}
          </View>
          {hint(t('plan.wizard.towns.hint', { max: maxTowns }))}
          {towns.length > 0 && (
            <View testID="plan-wizard-towns-chips" style={chipRow}>
              {towns.map((town) => (
                <RemovableTag
                  key={town.placeId}
                  label={town.name}
                  accessibilityLabel={t('plan.wizard.towns.remove', { town: town.name })}
                  onRemove={() => setTowns(towns.filter((x) => x.placeId !== town.placeId))}
                />
              ))}
            </View>
          )}
          {towns.length < maxTowns &&
            (isPro ? (
              <TownField
                tripId={tripId}
                label={t('plan.wizard.towns.field')}
                onSelect={addTown}
                onUpgrade={() => onUpgrade?.()}
                error={townError}
                onQueryChange={() => setTownError(undefined)}
              />
            ) : (
              <LockedTownField label={t('plan.adjust.proLabel', { label: t('plan.wizard.towns.field') })} onPress={() => onUpgrade?.()} />
            ))}
        </View>
        <View style={section}>
          {title(t('plan.wizard.preferences.title'))}
          {hint(t('plan.wizard.preferences.hint'))}
          <View testID="plan-wizard-preferences-chips" style={chipRow}>
            {PREFERENCES.map(({ value, key }) => (
              <Chip
                key={value}
                label={t(`plan.wizard.preferences.${key}`)}
                selected={preferences.includes(value)}
                onToggle={() => togglePreference(value)}
              />
            ))}
          </View>
        </View>
        {requiredPlaceIds.length > 0 && hint(t('plan.places.chosen', { n: requiredPlaceIds.length }))}
        <AIButton label={t('plan.wizard.submit')} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
