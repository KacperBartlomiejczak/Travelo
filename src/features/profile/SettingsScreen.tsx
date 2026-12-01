import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight, ChartLine, ChevronRight, Crown, FileText, Info, Languages, LogOut, Map as MapIcon, Palette, ShieldCheck, Trash2, UserRound, type LucideIcon } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/BottomSheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { Snackbar } from '@/components/Snackbar';
import { TextButton } from '@/components/TextButton';
import { DeleteAccountDialog } from '@/features/profile/DeleteAccountDialog';
import { useAccountEmail } from '@/hooks/useAccountEmail';
import { usePreferences } from '@/hooks/usePreferences';
import { useMyProfile } from '@/hooks/useProfile';
import { useSignOut } from '@/hooks/useSignOut';
import { useTripRepository } from '@/providers/AppProviders';
import { useIsOffline } from '@/providers/BudgetSync';
import { useIsPro, useIsProIdentityConfirmed } from '@/providers/Purchases';
import type { ShownProfile } from '@/schemas';
import { aiGradients, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { typography, spacing, layout, iconography, components, radii, motion } = tokens;

type RowProps = { icon: LucideIcon; label: string; value?: string; caption?: string; onPress?: () => void; divider?: boolean; disabled?: boolean };

// One row of a settings card (settings-redesign): outline icon, label, optional value; with `onPress` it is a button with a
// decorative arrow circle, without it a plain info row (no arrow). The divider starts at the text.
function SettingsRow({ icon: Icon, label, value, caption, onPress, divider, disabled }: RowProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const body = (pressed: boolean) => (
    <View
      testID="settings-row"
      style={{
        minHeight: components.listRow.minHeight,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing[3],
        paddingHorizontal: components.listRow.horizontalPadding,
        backgroundColor: pressed ? theme.surfaceSecondary : undefined,
      }}
    >
      <Icon aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={disabled ? theme.textTertiary : theme.icon} />
      <View style={{ flex: 1, gap: spacing[1] }}>
        <Text style={[typography.scale.bodyLarge, { color: disabled ? theme.textTertiary : theme.textPrimary }]}>{label}</Text>
        {caption !== undefined && <Text style={[typography.scale.caption, { color: theme.textTertiary }]}>{caption}</Text>}
      </View>
      {value !== undefined && <Text style={[typography.scale.body, { color: theme.textSecondary }]}>{value}</Text>}
      {onPress && (
        <View
          aria-hidden
          testID="settings-row-arrow"
          style={{ width: spacing[8], height: spacing[8], borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surfaceSecondary }}
        >
          <ArrowRight aria-hidden size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={theme.icon} />
        </View>
      )}
    </View>
  );
  return (
    <>
      {onPress ? (
        <Pressable accessibilityRole="button" accessibilityLabel={value === undefined ? label : t('settings.rowValue', { label, value })} accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress}>
          {({ pressed }) => body(pressed)}
        </Pressable>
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
// behind a 1 dp inset, then the AI surface. shortcut: a third copy of the AI card frame (AISuggestionCard, PlaceCard's
// AICardFrame); extract a shared frame when those files are next touched.
function ProBanner({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { aiCard } = components;
  const surface = aiGradients.surface[theme.mode];
  const signature = aiGradients.signature;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('settings.pro.title')}. ${t('settings.pro.subtitle')}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: components.listRow.minHeight,
        borderRadius: aiCard.radius,
        padding: aiCard.borderWidth,
        opacity: pressed ? motion.pressedOpacityAI : 1,
      })}
    >
      <LinearGradient
        testID="ai-card-border"
        colors={[...signature.colors]}
        locations={[...signature.locations]}
        start={signature.start}
        end={signature.end}
        style={[StyleSheet.absoluteFill, { borderRadius: aiCard.radius }]}
      />
      <LinearGradient
        testID="ai-card-surface"
        colors={[...surface.colors]}
        locations={[...surface.locations]}
        start={surface.start}
        end={surface.end}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], borderRadius: aiCard.radius - aiCard.borderWidth, padding: aiCard.padding - aiCard.borderWidth }}
      >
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
      </LinearGradient>
    </Pressable>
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

function SettingsGroup({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: components.card.radius,
        borderWidth: components.card.borderWidth,
        borderColor: theme.border,
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}

function SettingsAvatar({ uri, username }: { uri?: string; username: string }) {
  const theme = useTheme();
  const [failed, setFailed] = useState<string | null>(null);
  // Keyed by uri, so a new photo shows the skeleton again without an effect.
  const [loaded, setLoaded] = useState<string | null>(null);
  const size = components.avatar.lg;
  const circle = { width: size, height: size, borderRadius: radii.pill };
  // No url (offline start) or a photo that failed: the initial of the nick on the sunken background (design-context §8.7).
  if (!uri || failed === uri) {
    return (
      <View testID="settings-avatar" aria-hidden>
        <View testID="settings-avatar-initial" style={[circle, { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surfaceSecondary }]}>
          <Text style={[typography.scale.h3, { color: theme.textPrimary }]}>{(Array.from(username)[0] ?? '').toUpperCase()}</Text>
        </View>
      </View>
    );
  }
  return (
    <View testID="settings-avatar" aria-hidden>
      <Image testID="settings-avatar-image" source={{ uri }} contentFit="cover" onLoad={() => setLoaded(uri)} onError={() => setFailed(uri)} style={circle} />
      {loaded !== uri && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <SkeletonBlock testID="settings-avatar-photo-skeleton" width={size} height={size} radius={radii.pill} />
        </View>
      )}
    </View>
  );
}

// Who is signed in: avatar, nick and e-mail, centred. The e-mail line is absent when it is unknown. A profile that
// could not be read shows nothing (the screen still works).
function IdentityBlock({ loading, profile, email }: { loading: boolean; profile?: ShownProfile; email: string | null }) {
  const theme = useTheme();
  if (loading) {
    return (
      <View style={{ alignItems: 'center', gap: spacing[3] }}>
        <SkeletonBlock testID="settings-avatar-skeleton" width={components.avatar.lg} height={components.avatar.lg} radius={radii.pill} />
        <SkeletonBlock testID="settings-nick-skeleton" width={spacing[16]} height={typography.scale.h3.lineHeight} />
      </View>
    );
  }
  if (!profile) return null;
  return (
    <View testID="settings-identity" style={{ alignItems: 'center', gap: spacing[3] }}>
      <SettingsAvatar uri={profile.avatarUrl} username={profile.username} />
      <View style={{ alignItems: 'center', gap: spacing[1], maxWidth: '100%' }}>
        <Text numberOfLines={1} ellipsizeMode="tail" style={[typography.scale.h3, { color: theme.textPrimary }]}>
          {profile.username}
        </Text>
        {email !== null && (
          <Text testID="settings-email" numberOfLines={1} ellipsizeMode="tail" style={[typography.scale.body, { color: theme.textSecondary }]}>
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
// Offline the button is disabled with the reason next to it. After "Wyloguj" the gate moves to the welcome screen by itself;
// there is no error to show, the phone is signed out even when the request failed (see useSignOut).
export function SettingsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const offline = useIsOffline();
  const repository = useTripRepository();
  const { signOut, pending } = useSignOut();
  const preferences = usePreferences();
  const [checking, setChecking] = useState(false);
  const [dialog, setDialog] = useState({ visible: false, unsent: false });
  const [deleting, setDeleting] = useState(false);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  // The kind stays when the sheet closes, so its content does not change during the slide-out.
  const [chartSheet, setChartSheet] = useState(false);
  // Deleting needs the own nick (to type it) and the server; without a loaded profile there is nothing to confirm against.
  const myProfile = useMyProfile();
  const hasProfile = Boolean(myProfile.data);
  const email = useAccountEmail();
  const isPro = useIsPro();
  const confirmed = useIsProIdentityConfirmed();
  // Ignores taps while a RevenueCat screen is open, so a double tap cannot open two.
  const presenting = useRef(false);

  async function present(open: () => Promise<boolean>, errorKey: string) {
    if (offline || presenting.current) return;
    presenting.current = true;
    let failed = false;
    try {
      failed = await open();
    } catch {
      failed = true;
    }
    presenting.current = false;
    if (failed) setSnackbar(t(errorKey));
  }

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
        <IdentityBlock loading={myProfile.isPending && myProfile.fetchStatus !== 'idle'} profile={myProfile.data?.profile} email={email} />
        <View style={{ gap: spacing[4] }}>
          {!isPro && <ProBanner disabled={offline || !confirmed} onPress={() => confirmed && void present(async () => {
            const result = await RevenueCatUI.presentPaywall();
            if (result === PAYWALL_RESULT.PURCHASED) router.push('/pro-welcome');
            return result === PAYWALL_RESULT.ERROR;
          }, 'settings.pro.error')} />}
          {!isPro && offline && (
            <Text style={[typography.scale.body, { color: theme.textSecondary }]} accessibilityLiveRegion="polite">
              {t('settings.pro.offline')}
            </Text>
          )}
          <View style={{ gap: spacing[2] }}>
            <SectionLabel>{t('settings.section.preferences')}</SectionLabel>
            <SettingsGroup>
              {isPro && (
                <SettingsRow
                  icon={Crown}
                  label={t('settings.subscription.title')}
                  disabled={offline || !confirmed}
                  onPress={() => confirmed && void present(async () => { await RevenueCatUI.presentCustomerCenter(); return false; }, 'settings.subscription.error')}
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
              <SegmentRow
                icon={Languages}
                label={t('settings.language')}
                value={preferences.language}
                onChange={preferences.setLanguage}
                options={[
                  { value: 'system', label: t('settings.system') },
                  { value: 'pl', label: t('settings.polish') },
                  { value: 'en', label: t('settings.english') },
                ]}
              />
              <SettingsRow icon={ChartLine} label={t('settings.chartStyle')} value={t(`settings.chart.${preferences.chartStyle}`)} onPress={() => setChartSheet(true)} divider />
              <SettingsRow icon={MapIcon} label={t('settings.offlineMaps.title')} caption={t('settings.offlineMaps.soon')} disabled />
            </SettingsGroup>
          </View>
          {isPro && offline && (
            <Text style={[typography.scale.body, { color: theme.textSecondary }]} accessibilityLiveRegion="polite">
              {t('settings.subscription.offline')}
            </Text>
          )}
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
          {offline && <OfflineBanner text={t('settings.offline')} />}
          {offline && (
            <Text style={[typography.scale.body, { color: theme.textSecondary }]} accessibilityLiveRegion="polite">
              {t('settings.signOutOffline')}
            </Text>
          )}
          {offline && (
            <Text style={[typography.scale.body, { color: theme.textSecondary }]} accessibilityLiveRegion="polite">
              {t('settings.deleteAccountOffline')}
            </Text>
          )}
          <TextButton variant="secondary" icon={LogOut} label={t('settings.signOut')} onPress={() => void ask()} disabled={offline || checking || pending} />
          <View style={{ gap: spacing[2] }}>
            <TextButton variant="destructive" icon={Trash2} label={t('settings.deleteAccount')} onPress={() => setDeleting(true)} disabled={offline || !hasProfile} />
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
      <Snackbar message={snackbar} onHide={() => setSnackbar(null)} />
    </View>
  );
}
