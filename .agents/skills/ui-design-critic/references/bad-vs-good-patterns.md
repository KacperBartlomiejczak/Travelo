# Bad vs Good patterns

Five reference pairs from analysed screenshots, translated to React Native + Alpine Origin tokens. Rule IDs point to `SKILL.md`.

---

## 1. Incoming call: too many equal actions (R3, R4, R5 → A3, A4, A5)

**Bad**
- Five round buttons of the same size: "End & Accept", "Send to Voicemail", "Hold & Accept", "Message", "Remind Me".
- Two of them use composite icons (red hang-up + green phone stacked).
- All float directly on the photo with no surface.

**Why it hurts:** five same-weight choices under time pressure means no obvious default. Composite icons must be decoded. Without a surface, the actions belong to nothing.

**Good**
- A bottom sheet (translucent dark surface, large top radius, grabber) holds:
  - Row 1: avatar + caller name + status ("Calling…"), with secondary actions (message, remind) as small icon buttons on the right.
  - Row 2: exactly 3 actions. Decline (destructive, left), voicemail (neutral, smaller, middle), Accept (primary, right). Each has a short label underneath.
- "Hold" moved to a single icon button top-right.

**Fix (RN)**
```tsx
<BottomSheet>
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
    <Avatar size="md" />
    <View style={{ flex: 1, gap: spacing[1] }}>
      <Text style={title}>{name}</Text>
      <Text style={[meta, { color: theme.textSecondary }]}>{t('call.status')}</Text>
    </View>
    <IconButton icon={MessageIcon} />  {/* demoted secondary */}
  </View>
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing[6] }}>
    {/* destructive | neutral (smaller) | primary — max 3 */}
  </View>
</BottomSheet>
```

---

## 2. Sign-up form: duplicates, weak proximity, two CTAs (R1, R2, R6–R9 → A1, A2, A6, B1, D3)

**Bad**
- The "Email or Contact Number" field appears twice.
- Placeholder text repeats the label ("Enter Your Email or Contact Number").
- Light grey placeholder on a grey-filled input: low contrast.
- Label→input gap ≈ input→next label gap, so labels float between fields.
- "Sign up" and "Back" sit side by side as two filled buttons of equal weight.

**Why it hurts:** the duplicate reads like a survey. Equal gaps break label ownership. Two filled buttons make "Back" compete with the one action that matters.

**Good**
- The duplicate is removed: one identifier field + password.
- "Back" is an arrow `IconButton` in a soft circle, top-left.
- Groups are clearly separated: label sits tight on its input, with a bigger gap before the next group.
- One full-width filled "Sign up".
- A muted divider label "or Sign up with" sits below it, followed by a lighter-weight "Continue with Google" button.

**Fix (RN)**
```tsx
<IconButton icon={ArrowLeft} accessibilityLabel={t('common.back')} onPress={router.back} /> {/* header */}
<View style={{ gap: layout.formFieldGap }}>
  <TextField label={t('auth.email')} placeholder={t('auth.emailExample')} />  {/* placeholder ≠ label */}
  <TextField label={t('auth.password')} secureTextEntry />
</View>
<PrimaryButton label={t('auth.signUp')} style={{ marginTop: spacing[6] }} />
<Text style={[meta, { color: theme.textSecondary, textAlign: 'center', marginVertical: spacing[4] }]}>
  {t('auth.orContinueWith')}
</Text>
{/* partner button: partnerBrand.google only */}
```
Check: `TextField` keeps label→input at `spacing[1]`–`spacing[2]`, and the group gap is `layout.formFieldGap` (≥ 2×).

---

## 3. Category list: empty boxes vs anchored tinted cards (R10–R13 → C1, E1, E3, E4)

**Bad**
- Five identical rectangles with a thin beige 1px border and square corners.
- Only a title in each, plus a tiny purple "See selection" link repeated on every row.
- Large uniform whitespace, no image, no count.

**Why it hurts:** nothing tells the rows apart. The repeated link is noise and a small tap target. The border-only box reads as a wireframe.

**Good**
- Each row is a filled, softly tinted card (different tint per category), with **no border** and large radius.
- Image anchor on the left.
- Title (semibold) + count line ("32 Items", smaller and lighter).
- Arrow in a white pill on the right. The whole card is pressable.

**Fix (RN)**
```tsx
<Pressable style={{
  flexDirection: 'row', alignItems: 'center', gap: spacing[3],
  padding: spacing[4], borderRadius: radii.xl,
  backgroundColor: interestColors[cat][mode].background,   // fill, no border
}}>
  <Image style={{ width: spacing[12], height: spacing[12] }} />
  <View style={{ flex: 1, gap: spacing[1] }}>
    <Text style={[title, { color: interestColors[cat][mode].foreground }]}>{label}</Text>
    <Text style={[meta, { color: theme.textSecondary }]}>{t('places.count', { count })}</Text>
  </View>
  <View style={{ backgroundColor: theme.surface, borderRadius: radii.pill, padding: spacing[2] }}>
    <ArrowRight color={theme.icon} />
  </View>
</Pressable>
```
`interestColors` are for categories only (DESIGN §2.8), never for people.

---

## 4. Navigation bar: a foreign hue in chrome (R14–R16 → D1, D2)

**Bad**
- The tab bar is saturated purple and the centre FAB is salmon.
- Neither color appears anywhere else; both clash with the navy primary "Sign Up" button.

**Why it hurts:** three unrelated hues compete. Chrome pulls more attention than content, and the brand reads as random.

**Good**
- The tab bar and FAB use the same dark navy as the primary CTA. White icons and labels sit on it.
- One color family across CTA, chrome and FAB.

**Fix (RN)**
- `PillNav` / tab bar background: `theme.surface` or `theme.primary` only.
- Active item: `primary` / `primarySoft`. Inactive: `iconMuted`.
- `Fab` background: `theme.primary`, icon `theme.onPrimary`.
- No hex in the nav component (R19).

---

## 5. Onboarding: text progress vs indicator; text on photo (R17, R18 → F1, F2, F3)

**Bad**
- Bottom-left shows "Steps / 1 out of 3" as two lines of text, competing with the "Next" button.

**Good**
- Three short segments. The active one is about 2× wider and fully opaque white; the inactive ones are shorter and muted.
- The segments are vertically centred with the "Next" button on the same row.
- Both versions keep a dark bottom gradient so the white headline and body stay readable on the photo.

**Fix (RN)**
```tsx
<LinearGradient {...imageScrims.hero} style={StyleSheet.absoluteFill} />
<View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
  <StepIndicator current={0} total={3} />   {/* active ≈ 2× width, inactive muted */}
  <PrimaryButton label={t('onboarding.next')} />
</View>
```
Headline and body sit in the bottom 35% of the image, color `textInverse`.

---

## Quick audit template

```
1. [R1] Two filled buttons in the footer (Save, Cancel) → [A1] Cancel → TextButton ghost   src/app/x.tsx:42
2. [R8] Label gap = group gap (spacing[4] both) → [B1] label spacing[1], groups layout.formFieldGap
3. [R10] Card has border + interest tint → [E1] drop the border
4. [R11] "Details" link per row → [E3] trailing chevron pill, whole row pressable
5. [R17] "Krok 2 z 4" text → [F1] StepIndicator
```
