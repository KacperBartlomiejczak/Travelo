import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ArrowRight, ChartLine, Check, ChevronRight, Crown, FileText, Info, Languages, LogOut, Map as MapIcon, Palette, ShieldCheck, Trash2, UserRound, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import RevenueCatUI from 'react-native-purchases-ui';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AICardFrame } from '@/components/AICardFrame';
import { Avatar } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { Snackbar } from '@/components/Snackbar';
import { TextButton } from '@/components/TextButton';
import { usePressScale } from '@/components/usePressScale';
import { ProPaywall } from '@/features/pro/ProPaywall';
import { DeleteAccountDialog } from '@/features/profile/DeleteAccountDialog';
import { selection } from '@/hooks/haptics';
import { useAccountEmail } from '@/hooks/useAccountEmail';
import { usePreferences } from '@/hooks/usePreferences';
import { useMyProfile } from '@/hooks/useProfile';
import { useRevenueCatPresenter } from '@/hooks/useRevenueCatPresenter';
import { useSignOut } from '@/hooks/useSignOut';
import { useTripRepository } from '@/providers/AppProviders';
import { useIsOffline } from '@/providers/BudgetSync';
import { useIsPro } from '@/providers/Purchases';
import type { ShownProfile } from '@/schemas';
import type { LanguagePreference } from '@/schemas/preferences';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { typography, spacing, layout, iconography, components, radii, motion, focusRing } = tokens;

type RowProps = { icon: LucideIcon; label: string; value?: string; caption?: string; onPress?: () => void; divider?: boolean; disabled?: boolean };

// One row of a settings card (settings-redesign): outline icon, label, optional value; with `onPress` it is a button with a
// decorative arrow circle, without it a plain info row (no arrow). The divider starts at the text.
function SettingsRow({ icon: Icon, label, value, caption, onPress, divider, disabled }: RowProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.card);
  const body = (pressed: boolean) => (
    <View
      testID="settings-row"
      style={{
        minHeight: components.listRow.minHeight,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing[3],
        paddingHorizontal: components.listRow.horizontalPadding,
        backgroundColor: pressed ? theme.surfaceTertiary : undefined,
      }}
    >
      <Icon aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={disabled ? theme.textTertiary : theme.icon} />
      <View style={{ flex: 1, gap: spacing[1] }}>
        <Text style={[typography.scale.bodyLarge, { color: disabled ? theme.textTertiary : theme.textPrimary }]}>{label}</Text>
        {caption !== undefined && <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{caption}</Text>}
      </View>
      {value !== undefined && <Text style={[typography.scale.body, { color: theme.textSecondary, maxWidth: '40%', textAlign: 'right' }]}>{value}</Text>}
      {onPress && (
        <View
          aria-hidden
          testID="settings-row-arrow"
          style={{ width: spacing[8], height: spacing[8], borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface }}
        >
          <ArrowRight testID="settings-row-arrow-icon" aria-hidden size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={disabled ? theme.textTertiary : theme.icon} />
        </View>
      )}
    </View>
  );
  return (
    <>
      {onPress ? (
        <Animated.View style={motionStyle}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={value === undefined ? label : t('settings.rowValue', { label, value })}
            accessibilityState={{ disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={onPress}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={
              focused
                ? {
                    outlineWidth: focusRing.width,
                    outlineOffset: -focusRing.width,
                    outlineColor: semantic[focusRing.color][theme.mode],
                  }
                : undefined
            }
            {...pressHandlers}
          >
            {({ pressed }) => body(pressed)}
          </Pressable>
        </Animated.View>
      ) : (
        // A row without an action: an info row (Version) or a greyed "coming soon" row (D45), never pressable.
        <View accessible accessibilityLabel={`${label}, ${caption ?? value ?? ''}`} accessibilityState={disabled ? { disabled: true } : undefined}>
          {body(false)}
        </View>
      )}
      {divider && (
        <View
          style={{
            height: components.card.borderWidth,
            marginLeft: components.listRow.horizontalPadding + iconography.size.sm + spacing[3],
            backgroundColor: theme.divider,
          }}
        />
      )}
    </>
  );
}

// The Go PRO banner drawn like the mockup's ai-card (D43, an exception to D8 for this banner only): the signature gradient
// behind a 1 dp inset, then the AI surface.
function ProBanner({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.card);
  return (
    <Animated.View style={motionStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('settings.pro.title')}. ${t('settings.pro.subtitle')}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...pressHandlers}
        style={({ pressed }) => [
          {
            minHeight: components.listRow.minHeight,
            borderRadius: components.aiCard.radius,
            opacity: pressed ? motion.pressedOpacityAI : 1,
          },
          focused && {
            outlineWidth: focusRing.width,
            outlineOffset: focusRing.offset,
            outlineColor: semantic[focusRing.color][theme.mode],
          },
        ]}
      >
        <AICardFrame testID="settings-pro-frame" contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View
            testID="settings-pro-art"
            aria-hidden
            style={{ width: layout.touchTarget, height: layout.touchTarget, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface }}
          >
            <Crown aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.primary} />
          </View>
          <View style={{ flex: 1, gap: spacing[1] }}>
            <Text style={[typography.scale.h4, { color: disabled ? theme.textTertiary : theme.textPrimary }]}>{t('settings.pro.title')}</Text>
            <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{t('settings.pro.subtitle')}</Text>
          </View>
          <ChevronRight aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.iconMuted} />
        </AICardFrame>
      </Pressable>
    </Animated.View>
  );
}

// A section label above a card (mockup "Preferences", "Legal & app info").
function SectionLabel({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Text accessibilityRole="header" style={[typography.scale.label, { color: theme.textSecondary }]}>
      {children}
    </Text>
  );
}

// A preference shown as an in-row switch (D44): icon and name, the segmented control under them.
function SegmentRow<T extends string>({ icon: Icon, label, value, onChange, options }: { icon: LucideIcon; label: string; value: T; onChange: (value: T) => void; options: { value: T; label: string }[] }) {
  const theme = useTheme();
  return (
    <>
      <View testID="settings-segment-row" style={{ gap: spacing[2], paddingHorizontal: components.listRow.horizontalPadding, paddingVertical: spacing[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <Icon aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.icon} />
          <Text style={[typography.scale.bodyLarge, { color: theme.textPrimary, flex: 1 }]}>{label}</Text>
        </View>
        <SegmentedControl label={label} value={value} onChange={onChange} options={options} />
      </View>
      <View style={{ height: components.card.borderWidth, marginLeft: components.listRow.horizontalPadding + iconography.size.sm + spacing[3], backgroundColor: theme.divider }} />
    </>
  );
}

const LANGUAGE_KEYS = { system: 'settings.system', pl: 'settings.polish', en: 'settings.english', id: 'settings.indonesian' } as const;
const LANGUAGE_ORDER: LanguagePreference[] = ['system', 'pl', 'en', 'id'];

// One option of the language sheet: a full-width radio row, the chosen one marked by a check (never by colour alone).
function LanguageOption({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.card);
  return (
    <Animated.View style={motionStyle}>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ checked: selected }}
        aria-checked={selected}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...pressHandlers}
        style={({ pressed }) => ({
          minHeight: components.listRow.minHeight,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing[3],
          borderRadius: radii.md,
          backgroundColor: pressed ? theme.surfaceTertiary : undefined,
          ...(focused && { outlineWidth: focusRing.width, outlineOffset: -focusRing.width, outlineColor: semantic[focusRing.color][theme.mode] }),
        })}
      >
        <Text style={[typography.scale.bodyLarge, { color: theme.textPrimary, flex: 1 }]}>{label}</Text>
        {selected && <Check testID="language-check" aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.primary} />}
      </Pressable>
    </Animated.View>
  );
}

function SettingsGroup({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      testID="settings-group"
      style={{
        backgroundColor: theme.surfaceSecondary,
        borderRadius: components.card.radius,
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}

// Who is signed in: avatar, nick and e-mail, centred. The e-mail line is absent when it is unknown. A profile that
// could not be read shows an error line with a retry (A8, P37-a); the rest of the screen still works.
function IdentityBlock({ loading, profile, email, failed, onRetry }: { loading: boolean; profile?: ShownProfile; email: string | null; failed: boolean; onRetry: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation();
  if (loading) {
    return (
      <View style={{ alignItems: 'center', gap: spacing[3] }}>
        <SkeletonBlock testID="settings-avatar-skeleton" width={components.avatar.lg} height={components.avatar.lg} radius={radii.pill} />
        <SkeletonBlock testID="settings-nick-skeleton" width={spacing[16]} height={typography.scale.h3.lineHeight} />
      </View>
    );
  }
  if (!profile) {
    if (!failed) return null;
    return (
      <View style={{ alignItems: 'center', gap: spacing[2] }}>
        <Text style={[typography.scale.body, { color: theme.textPrimary, textAlign: 'center' }]}>{t('auth.profileLoadError')}</Text>
        <TextButton variant="secondary" label={t('trips.retry')} onPress={onRetry} />
      </View>
    );
  }
  return (
    <View testID="settings-identity" style={{ alignItems: 'center', gap: spacing[3] }}>
      <View testID="settings-avatar" aria-hidden>
        <Avatar
          name={profile.username}
          initial={(Array.from(profile.username)[0] ?? '').toUpperCase()}
          photoUri={profile.avatarUrl}
          size="lg"
        />
      </View>
      <View style={{ alignItems: 'center', gap: spacing[1], maxWidth: '100%' }}>
        {/* A9 (P38-a): wrap, never truncate (design-context §3.3). */}
        <Text style={[typography.scale.h3, { color: theme.textPrimary, textAlign: 'center' }]}>
          {profile.username}
        </Text>
        {email !== null && (
          <Text testID="settings-email" style={[typography.scale.body, { color: theme.textSecondary, textAlign: 'center' }]}>
            {email}
          </Text>
        )}
      </View>
    </View>
  );
}

// Settings (profile-settings D7): one scrolling list (settings-redesign: cards with rows), then, at the bottom where the thumb is,
// "Wyloguj się" (profile-screen A4, D5, D8, D16) and under it "Usuń konto" (profile-settings D2, D6, D7). Sign-out asks first (the
// dialog also warns when budget changes were not sent yet, they are lost on sign-out; a failed check counts as "maybe unsent").
// Offline the button is disabled with the reason next to it. After "Wyloguj" the gate moves to the welcome screen by itself; when
// the sign-out fails and the user is still signed in, the snackbar says so (see useSignOut).
export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const offline = useIsOffline();
  const repository = useTripRepository();
  const { signOut, pending, failed, dismissFailed } = useSignOut();
  const preferences = usePreferences();
  const [checking, setChecking] = useState(false);
  const [dialog, setDialog] = useState({ visible: false, unsent: false });
  const [deleting, setDeleting] = useState(false);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  // The kind stays when the sheet closes, so its content does not change during the slide-out.
  const [chartSheet, setChartSheet] = useState(false);
  const [languageSheet, setLanguageSheet] = useState(false);
  // The sheet's own text stays in the language it was opened in, so it does not flip while it slides out.
  const [sheetLanguage, setSheetLanguage] = useState(i18n.language);
  const tSheet = i18n.getFixedT(sheetLanguage);
  // Deleting needs the own nick (to type it) and the server; without a loaded profile there is nothing to confirm against.
  const myProfile = useMyProfile();
  const hasProfile = Boolean(myProfile.data);
  const email = useAccountEmail();
  const isPro = useIsPro();
  const { present, confirmed } = useRevenueCatPresenter(setSnackbar);
  const [paywall, setPaywall] = useState(false);

  async function ask() {
    if (offline || checking || pending) return;
    setChecking(true);
    let unsent = true;
    try {
      unsent = await repository.hasUnsentChanges();
    } catch {
      // The device store could not be read: there may be unsent changes, so the warning shows.
    }
    setChecking(false);
    setDialog({ visible: true, unsent });
  }

  function confirm() {
    setDialog((current) => ({ ...current, visible: false }));
    void signOut();
  }

  return (
    <View testID="settings-screen" style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        testID="settings-scroll"
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          width: '100%',
          maxWidth: layout.maxContentWidth,
          alignSelf: 'center',
          gap: spacing[6],
          paddingHorizontal: width < layout.compactBreakpoint ? spacing[4] : spacing[5],
          paddingTop: spacing[4],
          paddingBottom: insets.bottom + spacing[4],
        }}
      >
        <IdentityBlock loading={myProfile.isPending && myProfile.fetchStatus !== 'idle'} profile={myProfile.data?.profile} email={email} failed={myProfile.isError} onRetry={() => void myProfile.refetch()} />
        <View style={{ gap: spacing[4] }}>
          {!isPro && <ProBanner disabled={offline || !confirmed} onPress={() => setPaywall(true)} />}
          <View style={{ gap: spacing[2] }}>
            <SectionLabel>{t('settings.section.preferences')}</SectionLabel>
            <SettingsGroup>
              {isPro && (
                <SettingsRow
                  icon={Crown}
                  label={t('settings.subscription.title')}
                  disabled={offline || !confirmed}
                  onPress={() => void present(async () => { await RevenueCatUI.presentCustomerCenter(); return false; }, 'settings.subscription.error')}
                  divider
                />
              )}
              <SettingsRow icon={UserRound} label={t('settings.editProfile')} onPress={() => router.push('/edit-profile')} divider />
              <SegmentRow
                icon={Palette}
                label={t('settings.theme')}
                value={preferences.theme}
                onChange={preferences.setTheme}
                options={[
                  { value: 'system', label: t('settings.system') },
                  { value: 'light', label: t('settings.light') },
                  { value: 'dark', label: t('settings.dark') },
                ]}
              />
              <SettingsRow icon={Languages} label={t('settings.language')} value={t(LANGUAGE_KEYS[preferences.language])} onPress={() => { setSheetLanguage(i18n.language); setLanguageSheet(true); }} divider />
              <SettingsRow icon={ChartLine} label={t('settings.chartStyle')} value={t(`settings.chart.${preferences.chartStyle}`)} onPress={() => setChartSheet(true)} divider />
              <SettingsRow icon={MapIcon} label={t('settings.offlineMaps.title')} caption={t('settings.offlineMaps.soon')} disabled />
            </SettingsGroup>
          </View>
          <View style={{ gap: spacing[2] }}>
            <SectionLabel>{t('settings.section.legal')}</SectionLabel>
            <SettingsGroup>
              <SettingsRow icon={ShieldCheck} label={t('settings.privacyPolicy')} onPress={() => router.push('/legal/privacy')} divider />
              <SettingsRow icon={FileText} label={t('settings.terms')} onPress={() => router.push('/legal/terms')} divider />
              <SettingsRow icon={Info} label={t('settings.version')} value={Constants.expoConfig?.version} />
            </SettingsGroup>
          </View>
        </View>
        <View testID="settings-bottom" style={{ marginTop: 'auto', gap: spacing[6] }}>
          {/* P3-a: one banner holds every offline reason, one per line. */}
          {offline && (
            <OfflineBanner
              text={[
                t('settings.offline'),
                t(isPro ? 'settings.subscription.offline' : 'settings.pro.offline'),
                t('settings.signOutOffline'),
                t('settings.deleteAccountOffline'),
              ].join('\n')}
            />
          )}
          <TextButton variant="secondary" icon={LogOut} label={t('settings.signOut')} onPress={() => void ask()} disabled={offline || checking || pending} />
          <View style={{ gap: spacing[2] }}>
            <TextButton variant="destructive" icon={Trash2} label={t('settings.deleteAccount')} onPress={() => setDeleting(true)} disabled={offline || !hasProfile} />
            {/* A8 (P37-a): online, say why delete is off after a failed profile read; offline the banner says it. */}
            {!offline && !hasProfile && myProfile.isError && (
              <Text style={[typography.scale.caption, { color: theme.textSecondary, textAlign: 'center' }]}>{t('settings.deleteAccountNeedsProfile')}</Text>
            )}
            <Text style={[typography.scale.caption, { color: theme.textSecondary, textAlign: 'center' }]}>{t('settings.deleteAccountCaption')}</Text>
          </View>
        </View>
      </ScrollView>
      <BottomSheet visible={chartSheet} title={t('settings.chartStyle')} onClose={() => setChartSheet(false)}>
        <SegmentedControl
          label={t('settings.chartStyle')}
          value={preferences.chartStyle}
          onChange={preferences.setChartStyle}
          options={[
            { value: 'line', label: t('settings.chart.line') },
            { value: 'bar', label: t('settings.chart.bar') },
            { value: 'donut', label: t('settings.chart.donut') },
          ]}
        />
      </BottomSheet>
      <BottomSheet visible={languageSheet} title={tSheet('settings.language')} onClose={() => setLanguageSheet(false)}>
        <View accessibilityRole="radiogroup" accessibilityLabel={tSheet('settings.language')}>
          {LANGUAGE_ORDER.map((language) => (
            <LanguageOption
              key={language}
              label={tSheet(LANGUAGE_KEYS[language])}
              selected={language === preferences.language}
              onPress={() => {
                if (language !== preferences.language) {
                  selection();
                  preferences.setLanguage(language);
                }
                setLanguageSheet(false);
              }}
            />
          ))}
        </View>
      </BottomSheet>
      <ConfirmDialog
        visible={dialog.visible}
        destructive
        title={t('settings.confirm.title')}
        message={dialog.unsent ? t('settings.confirm.messageUnsent') : t('settings.confirm.message')}
        confirmLabel={t('settings.confirm.confirm')}
        cancelLabel={t('settings.confirm.cancel')}
        onConfirm={confirm}
        onCancel={() => setDialog((current) => ({ ...current, visible: false }))}
      />
      <DeleteAccountDialog visible={deleting} onClose={() => setDeleting(false)} />
      {/* Outside the banner's condition: the PRO welcome inside it must outlive the subscription turning `isPro` on. */}
      <ProPaywall visible={paywall} onClose={() => setPaywall(false)} />
      <Snackbar
        message={failed ? t('settings.signOutFailed') : snackbar}
        // Only the message on screen is cleared: one that arrived behind the sign-out error shows next.
        onHide={() => (failed ? dismissFailed() : setSnackbar(null))}
      />
    </View>
  );
}
