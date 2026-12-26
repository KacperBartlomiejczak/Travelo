import { ChevronRight, Plus, Upload } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, Text, View, type ScrollViewInstance } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { LayoverLabel } from '@/components/LayoverLabel';
import { useRowMotion } from '@/components/rowMotion';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Snackbar } from '@/components/Snackbar';
import { Stepper } from '@/components/Stepper';
import { TextButton } from '@/components/TextButton';
import { BoardingPassScanner } from '@/features/trip-create/BoardingPassScanner';
import { addLayover, draftFromTicket, isFlightsDraftEmpty, withBoardingPass, withOutbound, type SegmentDraft } from '@/features/trip-create/draft';
import { fieldErrors } from '@/features/trip-create/field-errors';
import { SegmentCard } from '@/features/trip-create/SegmentCard';
import { TicketImportSheet } from '@/features/ticket-import/TicketImportSheet';
import { useTripDraft } from '@/features/trip-create/TripDraftContext';
import { useGoToNextStep, WizardScreen } from '@/features/trip-create/WizardScreen';
import { findAirport } from '@/lib/airport-search';
import { layoverMinutes } from '@/lib/layovers';
import { FlightsStepInputSchema, MAX_COMPANIONS, type BoardingPass, type ExtractTicketResponse } from '@/schemas';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Direction = 'outbound' | 'return';

// Step 1 — when and where the group flies (D3, D4, D24, D25).
export default function FlightsStep() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { draft, setDraft, setCompanionCount } = useTripDraft();
  // The import resolves later: check the draft as it is then, not as it was when the import started.
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  });
  const goNext = useGoToNextStep('flights');
  // Errors appear after the first "Next" and then follow every change.
  const [submitted, setSubmitted] = useState(false);
  const input = { outbound: draft.outbound, return: draft.return, companionCount: draft.companionCount };
  const errors = submitted ? fieldErrors(FlightsStepInputSchema.safeParse(input)) : {};
  // One direction at a time; the outbound first (trip-flight-tabs-name-cover).
  const [shown, setShown] = useState<Direction>('outbound');
  // Section and card offsets, to scroll to the first card with an error (D29).
  const scrollRef = useRef<ScrollViewInstance>(null);
  const sectionY = useRef(0);
  const cardY = useRef<Record<string, number>>({});
  const rowMotion = useRowMotion();
  // A card on the other tab is measured only once it is shown; scroll when it is (D5).
  const scrollPending = useRef<string | null>(null);

  function scrollToCard(key: string) {
    const y = sectionY.current + (cardY.current[key] ?? 0);
    scrollRef.current?.scrollTo({ y: Math.max(0, y - tokens.spacing[4]), animated: true });
  }

  // Ticket import (ticket-import D1-D3): nothing is saved, the form is only filled for the user to check.
  const [importOpen, setImportOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const scanPending = useRef(false); // the scanner is a second Modal: it opens once the import sheet has dismissed
  const replacePending = useRef<ExtractTicketResponse | null>(null);
  const [replacing, setReplacing] = useState<ExtractTicketResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importFocused, setImportFocused] = useState(false);
  const timezoneOf = (iata: string) => findAirport(iata)?.timezone;

  function applyTicket(response: ExtractTicketResponse) {
    setDraft((current) => draftFromTicket(current, response.segments, timezoneOf));
    setNotice(t(response.complete ? 'newTrip.flights.import.importedComplete' : 'newTrip.flights.import.importedPartial'));
  }

  function ticketImported(response: ExtractTicketResponse) {
    setImportOpen(false);
    if (isFlightsDraftEmpty(draftRef.current)) applyTicket(response);
    else replacePending.current = response; // the dialog is a second Modal: shown once the sheet has dismissed
  }

  function passScanned(pass: BoardingPass, direction: Direction) {
    setDraft((current) => withBoardingPass(current, pass, direction, timezoneOf));
    setShown(direction);
    setScanOpen(false);
    setNotice(t('newTrip.flights.import.scanned'));
  }

  function setSegments(direction: Direction, segments: SegmentDraft[]) {
    setDraft((current) => (direction === 'outbound' ? withOutbound(current, segments) : { ...current, return: segments }));
  }

  function next() {
    setSubmitted(true);
    const result = FlightsStepInputSchema.safeParse(input);
    if (result.success) {
      goNext();
      return;
    }
    AccessibilityInfo.announceForAccessibility(t('newTrip.fixErrors'));
    const failed = fieldErrors(result);
    const directions: Direction[] = ['outbound', 'return'];
    for (const direction of directions) {
      const index = draft[direction].findIndex((_, i) => Object.keys(failed).some((key) => key.startsWith(`${direction}.${i}.`)));
      if (index >= 0) {
        const key = draft[direction][index].key;
        if (direction === shown) {
          scrollToCard(key);
        } else {
          scrollPending.current = key;
          setShown(direction);
        }
        return;
      }
    }
  }

  function errorFor(direction: Direction, index: number, ...fields: string[]): string | undefined {
    const key = fields.map((field) => errors[`${direction}.${index}.${field}`]).find(Boolean);
    return key ? t(key) : undefined;
  }

  function section(direction: Direction) {
    const segments = draft[direction];
    const title = t(direction === 'outbound' ? 'newTrip.flights.outbound' : 'newTrip.flights.return');
    return (
      <View
        testID={`${title}-section`}
        onLayout={(event) => (sectionY.current = event.nativeEvent.layout.y)}
        style={{ gap: tokens.layout.cardGap }}
      >
        {/* M6: segments added or removed animate; the ones a direction opens with do not (keyed, so switching tabs counts as opening). */}
        <LayoutAnimationConfig key={direction} skipEntering>
          {segments.map((segment, index) => {
            const previous = segments[index - 1];
            // The first return flight starts near where the outbound ended, so the picker opens in that month.
            const lastOutbound = draft.outbound.at(-1);
            const suggestedDeparture =
              previous?.arriveAt ||
              (direction === 'return' && !previous ? lastOutbound?.arriveAt || lastOutbound?.departAt : undefined) ||
              undefined;
            const layover = previous ? layoverMinutes(previous, segment) : null;
            const cardTitle = t('newTrip.flights.segment', { number: index + 1 });
            return (
              <Animated.View
                key={segment.key}
                testID={`${title}-${cardTitle}-row`}
                style={{ gap: tokens.layout.cardGap }}
                // The row (with the layover label above the card) is what scrolls into view.
                onLayout={(event) => {
                  cardY.current[segment.key] = event.nativeEvent.layout.y;
                  if (scrollPending.current === segment.key) {
                    scrollPending.current = null;
                    scrollToCard(segment.key);
                  }
                }}
                {...rowMotion}
              >
                {previous && layover !== null && <LayoverLabel minutes={layover} airportIata={previous.toIata} inset />}
                <SegmentCard
                  testID={`${title}-${cardTitle}`}
                  // A single flight is bare fields; titles appear once there are layovers (mockup 2A).
                  title={segments.length > 1 ? cardTitle : undefined}
                  segment={segment}
                  suggestedDeparture={suggestedDeparture}
                  errors={{
                    from: errorFor(direction, index, 'fromIata', 'departTz'),
                    to: errorFor(direction, index, 'toIata', 'arriveTz'),
                    departAt: errorFor(direction, index, 'departAt'),
                    arriveAt: errorFor(direction, index, 'arriveAt'),
                    flightNumber: errorFor(direction, index, 'flightNumber'),
                  }}
                  onChange={(changed) => setSegments(direction, segments.map((s, i) => (i === index ? changed : s)))}
                  onRemove={index > 0 ? () => setSegments(direction, segments.filter((_, i) => i !== index)) : undefined}
                />
              </Animated.View>
            );
          })}
        </LayoutAnimationConfig>
        <View style={{ alignItems: 'flex-start' }}>
          <TextButton
            variant="ghost"
            icon={Plus}
            label={t('newTrip.flights.addLayover')}
            onPress={() => setSegments(direction, addLayover(segments))}
          />
        </View>
      </View>
    );
  }

  return (
    <>
    <WizardScreen step="flights" scrollRef={scrollRef} action={{ label: t('newTrip.next'), onPress: next }}>
      <View style={{ gap: tokens.spacing[1] }}>
        <Text accessibilityRole="header" style={[tokens.typography.scale.h2, { color: theme.textPrimary }]}>
          {t('newTrip.flights.heading')}
        </Text>
        <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>{t('newTrip.flights.hint')}</Text>
      </View>
      {/* Full-width import row of mockup 2A, active here (the mockup's "Coming soon" is not shipped, D12). */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('newTrip.flights.ticket')}
        onPress={() => setImportOpen(true)}
        onFocus={() => setImportFocused(true)}
        onBlur={() => setImportFocused(false)}
        style={({ pressed }) => [
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: tokens.spacing[3],
            minHeight: tokens.layout.touchTarget,
            paddingHorizontal: tokens.components.input.horizontalPadding,
            borderRadius: tokens.radii.sm,
            backgroundColor: pressed ? theme.surfaceTertiary : theme.surfaceSecondary,
          },
          importFocused && {
            outlineStyle: 'solid',
            outlineWidth: tokens.focusRing.width,
            outlineOffset: tokens.focusRing.offset,
            outlineColor: semantic.info[theme.mode],
          },
        ]}
      >
        <Upload aria-hidden size={tokens.iconography.size.sm} strokeWidth={tokens.iconography.strokeWidth} color={theme.icon} />
        <Text style={[tokens.typography.scale.bodyMedium, { color: theme.textPrimary, flex: 1 }]}>{t('newTrip.flights.ticket')}</Text>
        <ChevronRight
          testID="flights-import-chevron"
          aria-hidden
          size={tokens.iconography.size.sm}
          strokeWidth={tokens.iconography.strokeWidth}
          color={theme.iconMuted}
        />
      </Pressable>
      <SegmentedControl
        label={t('newTrip.flights.direction')}
        options={[
          { value: 'outbound', label: t('newTrip.flights.outbound') },
          { value: 'return', label: t('newTrip.flights.return') },
        ]}
        value={shown}
        onChange={setShown}
      />
      {section(shown)}
      <Stepper
        label={t('newTrip.flights.companions')}
        value={draft.companionCount}
        min={0}
        max={MAX_COMPANIONS}
        onChange={setCompanionCount}
      />
    </WizardScreen>
    <TicketImportSheet
      visible={importOpen}
      onClose={() => setImportOpen(false)}
      onScan={() => {
        scanPending.current = true;
        setImportOpen(false);
      }}
      onDismissed={() => {
        if (replacePending.current) {
          setReplacing(replacePending.current);
          replacePending.current = null;
        }
        if (!scanPending.current) return;
        scanPending.current = false;
        setScanOpen(true);
      }}
      onImported={ticketImported}
    />
    {scanOpen && <BoardingPassScanner visible onClose={() => setScanOpen(false)} onAdd={passScanned} />}
    <ConfirmDialog
      visible={replacing !== null}
      title={t('newTrip.flights.import.replaceTitle')}
      message={t('newTrip.flights.import.replaceMessage')}
      confirmLabel={t('newTrip.flights.import.replace')}
      cancelLabel={t('newTrip.flights.import.keep')}
      onConfirm={() => {
        if (replacing) applyTicket(replacing);
        setReplacing(null);
      }}
      onCancel={() => setReplacing(null)}
    />
    <Snackbar message={notice} onHide={() => setNotice(null)} bottomOffset={tokens.components.button.primaryHeight + tokens.spacing[4]} />
    </>
  );
}
