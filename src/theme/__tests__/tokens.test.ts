import { readFileSync } from 'fs';
import { join } from 'path';

import { aiGradients, colors, elevation, imageScrims, interestColors, layout, radii, spacing, tokens } from '../tokens';

type Json = {
  color: { tokens: { name: string; value: { light: string; dark: string } }[] };
  type: { groups: { styles: Record<string, string | number>[] }[] };
  spacing: { tokens: { name: string; value: string }[] };
  radius: { tokens: { name: string; value: string }[] };
  shadow: { tokens: { name: string; value: string }[] };
  layout: { tokens: { name: string; value: string }[] };
};

const root = join(__dirname, '../../../docs/design');
const json = JSON.parse(readFileSync(join(root, 'tokens.json'), 'utf8')) as Json;
const css = readFileSync(join(root, 'alpine.css'), 'utf8');

const camel = (kebab: string) => kebab.replace(/-([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
// Names where the brief and README use a different token key than the kebab → camel form.
const aliases: Record<string, string> = { 'snackbar-bg': 'snackbarBackground', 'shadow-color': 'shadow' };
const px = (value: string) => Number.parseFloat(value);
const nums = (value: string) => (value.match(/\d*\.?\d+/g) ?? []).map(Number);
const modes = ['light', 'dark'] as const;
const stops = ['start', 'mid', 'end'];

const byName = new Map(json.color.tokens.map((t) => [t.name, t.value]));
const themeKeys = new Set(Object.keys(colors.light));

describe('colors parity with docs/design/tokens.json', () => {
  it('light and dark have the same keys', () => {
    expect(Object.keys(colors.dark)).toEqual(Object.keys(colors.light));
  });

  it.each(json.color.tokens.map((t) => [t.name, t.value] as const))('%s', (name, value) => {
    const resolve = (raw: string, mode: 'light' | 'dark') => {
      const ref = /^\{(.+)\}$/.exec(raw);
      return ref ? (byName.get(ref[1] as string) as { light: string; dark: string })[mode] : raw;
    };
    const key = aliases[name] ?? camel(name);

    for (const mode of modes) {
      const expected = resolve(value[mode], mode);
      let actual: string | undefined;
      let match: RegExpExecArray | null;
      if (themeKeys.has(key)) {
        actual = (colors[mode] as Record<string, string>)[key];
      } else if ((match = /^(success|warning|error|info)(-container)?$/.exec(name))) {
        const s = tokens.semantic[match[1] as 'success'];
        actual = match[2] ? s[`${mode}Container`] : s[mode];
      } else if (['forest', 'pine', 'emerald', 'mint', 'mint-strong', 'evergreen'].includes(name)) {
        actual = (tokens.brand as Record<string, string>)[key];
      } else if ((match = /^neutral-(\d+)$/.exec(name))) {
        actual = (tokens.neutral as Record<string, string>)[match[1] as string];
      } else if ((match = /^ai-signature-(start|mid|end)$/.exec(name))) {
        actual = aiGradients.signature.colors[stops.indexOf(match[1] as string)];
      } else if ((match = /^ai-surface-(start|mid|end)$/.exec(name))) {
        actual = aiGradients.surface[mode].colors[stops.indexOf(match[1] as string)];
      } else if (name === 'scrim-ink') {
        actual = tokens.scrimInk;
      } else if ((match = /^interest-(\w+)-(bg|fg|border)$/.exec(name))) {
        const field = { bg: 'background', fg: 'foreground', border: 'border' }[match[2] as 'bg'] as 'background';
        actual = interestColors[match[1] as 'food'][mode][field];
      }
      expect(actual?.replace(/\s/g, '')).toBe(expected.replace(/\s/g, ''));
    }
  });
});

describe('gradients and scrims', () => {
  it('aiSignature and aiButton use the 0 / 48 / 100 stops, left to right', () => {
    expect(aiGradients.signature.locations).toEqual([0, 0.48, 1]);
    expect(aiGradients.signature.start).toEqual({ x: 0, y: 0.5 });
    expect(aiGradients.signature.end).toEqual({ x: 1, y: 0.5 });
    expect(aiGradients.button).toEqual(aiGradients.signature);
  });

  it('aiSurface uses the 0 / 52 / 100 stops in both themes', () => {
    for (const mode of modes) expect(aiGradients.surface[mode].locations).toEqual([0, 0.52, 1]);
  });

  it.each([
    ['hero', '--hero-scrim'],
    ['header', '--header-scrim'],
    ['aiPhoto', '--ai-photo-scrim'],
    ['emptyPhoto', '--empty-photo-scrim'],
  ] as const)('%s scrim matches %s in alpine.css', (name, variable) => {
    const line = new RegExp(`${variable}:linear-gradient\\(([^;]+)\\);`).exec(css)?.[1] as string;
    const found = [...line.matchAll(/rgba\(([^)]+)\)\s*([\d.]+)%/g)];
    const scrim = imageScrims[name];
    expect(scrim.colors.map((c) => nums(c))).toEqual(found.map((s) => nums(s[1] as string)));
    expect(scrim.locations).toEqual(found.map((s) => Number(s[2]) / 100));
    expect(scrim.start).toEqual({ x: 0, y: 0 });
    expect(scrim.end).toEqual({ x: 0, y: 1 });
  });

  it('statusBar scrim darkens the top of a photo for the status bar (no alpine.css variable)', () => {
    expect(imageScrims.statusBar).toEqual({
      colors: ['rgba(10,30,22,0.45)', 'rgba(10,30,22,0.36)', 'rgba(10,30,22,0)'],
      locations: [0, 0.5, 1],
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
    });
  });

  it('scrimInk is the last hero stop', () => {
    expect(nums(tokens.scrimInk)).toEqual(nums(imageScrims.hero.colors.at(-1) as string));
  });
});

describe('spacing, radii, layout', () => {
  it('spacing matches', () => {
    const expected = Object.fromEntries(json.spacing.tokens.map((t) => [t.name.replace('space-', ''), px(t.value)]));
    expect(spacing).toEqual(expected);
  });

  it('radii match', () => {
    const expected = Object.fromEntries(json.radius.tokens.map((t) => [t.name.replace('radius-', ''), px(t.value)]));
    expect(radii).toEqual(expected);
  });

  it.each(json.layout.tokens.map((t) => [t.name, px(t.value)] as const))('layout %s', (name, value) => {
    expect((layout as Record<string, number>)[camel(name)]).toBe(value);
  });

  it('has a 2 dp tight gap for stacked label/value text (P3-a)', () => {
    expect(layout.tightGap).toBe(2);
  });

  it('uses the 360 dp compact breakpoint of DESIGN §4.2', () => {
    expect(layout.compactBreakpoint).toBe(360);
  });
});

describe('elevation', () => {
  it.each([1, 2, 3, 4] as const)('light level %d matches tokens.json and the Android steps', (level) => {
    const token = json.shadow.tokens.find((t) => t.name === `elevation-${level}`) as { value: string };
    const [x, y, blur, , , , opacity] = nums(token.value) as [number, number, number, number, number, number, number];
    const style = elevation.light[`level${level}`];
    expect(style.shadowOffset).toEqual({ width: x, height: y });
    expect(style.shadowRadius).toBe(blur);
    expect(style.shadowOpacity).toBe(opacity);
    expect(style.shadowColor).toBe('#10251B');
    expect(style.elevation).toBe([1, 3, 6, 12][level - 1]);
  });

  it('level 0 is flat in both themes', () => {
    expect(elevation.light.level0.shadowOpacity).toBe(0);
    expect(elevation.dark.level0.elevation).toBe(0);
  });

  it.each([1, 2, 3, 4] as const)('dark level %d is tonal: no shadow, a visible border', (level) => {
    const style = elevation.dark[`level${level}`];
    expect(style.shadowOpacity).toBe(0);
    expect(style.elevation).toBe(0);
    expect(style.borderWidth).toBe(1);
    expect(style.borderColor).toBe(colors.dark.border);
  });
});

describe('typography', () => {
  const scale = tokens.typography.scale as Record<string, Record<string, unknown>>;

  it('matches the type scale of tokens.json', () => {
    for (const group of json.type.groups) {
      for (const style of group.styles) {
        const actual = scale[style.name as string] as Record<string, unknown>;
        expect(actual).toBeDefined();
        expect(actual.fontSize).toBe(px(style.fontSize as string));
        expect(actual.lineHeight).toBe(px(style.lineHeight as string));
        expect(actual.fontWeight).toBe(String(style.fontWeight));
        expect(actual.letterSpacing).toBe(px(style.letterSpacing as string));
      }
    }
  });

  it('headings use Manrope, everything else Inter (DESIGN §3.1)', () => {
    for (const name of ['display', 'h1', 'h2', 'h3', 'h4']) expect(String(scale[name]?.fontFamily)).toMatch(/^Manrope_/);
    for (const name of ['bodyLarge', 'body', 'bodyMedium', 'label', 'caption', 'button', 'scheduleTime', 'scheduleTitle', 'numericLarge', 'numericDisplay']) {
      expect(String(scale[name]?.fontFamily)).toMatch(/^Inter_/);
    }
  });

  it('numericDisplay is Inter 700 32/38 tabular (D12)', () => {
    expect(scale.numericDisplay).toMatchObject({ fontFamily: 'Inter_700Bold', fontSize: 32, lineHeight: 38, fontWeight: '700', fontVariant: ['tabular-nums'] });
  });

  it('times and counters are tabular', () => {
    for (const name of ['scheduleTime', 'numericLarge', 'numericDisplay']) expect(scale[name]?.fontVariant).toEqual(['tabular-nums']);
  });
});

describe('app mapping tokens and exclusions', () => {
  it('maps budget state and expense categories onto Alpine palettes (D14)', () => {
    expect(tokens.budgetState).toEqual({ under: 'success', near: 'warning', over: 'error' });
    expect(tokens.expenseCategoryInterest).toEqual({ food: 'food', transport: 'chill', stay: 'culture', activities: 'adventure', other: 'budget' });
    for (const key of Object.values(tokens.expenseCategoryInterest)) expect(interestColors[key]).toBeDefined();
  });

  it('has no per-person colors (D15)', () => {
    expect(JSON.stringify(tokens)).not.toMatch(/avatarFallback|colorIndex/);
  });

  it('keeps the app-specific tokens', () => {
    expect(tokens.partnerBrand.google.background).toBeDefined();
    // Google Maps Platform allows only these colours for the "Google Maps" attribution (weather card).
    expect(tokens.partnerBrand.google.attribution).toEqual({ light: '#5E5E5E', dark: '#FFFFFF' });
    expect(tokens.components.drawer.thumbnailSize).toBe(56);
    expect([tokens.components.drawer.textGap, tokens.components.drawer.checkInset]).toEqual([2, 6]);
    expect(tokens.components.tabBar.pillHeight).toBe(64);
    expect(tokens.components.tabBar.inset).toBe(16);
    expect(tokens.components.button.borderWidth).toBe(1); // brand (partner) buttons outline
    expect(tokens.screenMetrics.splash.animationWidth).toBeDefined();
    expect(tokens.screenMetrics.tripOverview.photoStripHeight).toBeDefined();
  });

  it('motion follows DESIGN §7', () => {
    expect(tokens.motion.duration).toMatchObject({ instant: 100, fast: 160, standard: 220, emphasis: 320, slow: 420, aiPulse: 1400 });
    expect(tokens.motion.reducedMaxDuration).toBe(120);
    expect(tokens.motion.press).toMatchObject({ chip: 0.97, fab: 0.97, ai: 0.985, card: 0.99 });
    expect(tokens.motion.sheet).toEqual({ open: 220, close: 180 });
    expect(tokens.motion.copyFeedback).toBe(2200);
  });

  it('has the ui-polish-motion M1 tokens', () => {
    expect(tokens.motion.easing.easeOutStrong).toEqual([0.23, 1, 0.32, 1]);
    expect(tokens.motion.enterScale).toBe(0.9); // M1b / P14
    expect(tokens.motion.tripCreatedHold).toBe(2400); // M12 / P28
    const { damping, stiffness, mass, overshootClamping } = tokens.motion.spring.gentle;
    expect(overshootClamping).toBe(true);
    // no bounce: at least critically damped
    expect(damping).toBeGreaterThanOrEqual(2 * Math.sqrt(stiffness * mass));
  });

  it('has the step 2.T tokens (D20-D22)', () => {
    expect(tokens.typography.component.friendCode).toMatchObject({ fontSize: 20, lineHeight: 26, fontWeight: '700' });
    expect(tokens.typography.component.tabLabel).toMatchObject({ fontSize: 11, lineHeight: 15, fontWeight: '600' });
    expect(tokens.typography.scale.buttonSmall).toMatchObject({ fontSize: 14, lineHeight: 20, fontWeight: '700' });
    expect(tokens.components.tabBar).toMatchObject({ iconAreaWidth: 56, iconAreaHeight: 30, labelGap: 2 });
    expect(tokens.motion.press.button).toBe(0.985);
    expect(tokens.motion.spinnerRotation).toBe(800);
    expect(tokens.components.skeleton.reducedHighlightOpacity).toBe(0.5);
  });

  it('has the ui-design-audit-fixes 1a motion tokens', () => {
    expect(tokens.motion.spinnerRotation).toBeGreaterThanOrEqual(750);
    expect(tokens.motion.spinnerRotation).toBeLessThanOrEqual(800);
    expect(tokens.motion.welcomeRevealed).toMatchObject({
      duration: 320,
      offsetY: 16,
    });
    expect(tokens.motion.welcomeRevealed).not.toHaveProperty('stagger');
    expect(tokens.motion.easing.easeOut).toBeDefined();
    expect(tokens.motion.easing.emphasis).toBeDefined();
  });

  it('has the ui-polish-motion R6 motion tokens (P24, P25)', () => {
    expect(tokens.motion.imageTransition).toBe(220);
    expect(tokens.motion.welcomeRevealed.delays).toEqual([0, 50, 90, 120]);
    expect(tokens.motion).not.toHaveProperty('aiIconRotation');
    expect(tokens.motion).not.toHaveProperty('reorderLift');
    expect(tokens.motion.press).not.toHaveProperty('heroImage');
    expect(tokens.motion.welcomeRevealed).not.toHaveProperty('itemDuration');
  });

  it('has the step 3.T tokens (O8, D24)', () => {
    expect(tokens.components.avatar).toMatchObject({ sm: 24, md: 40, lg: 64, xl: 96 });
    expect(tokens.typography.component.aiBadgeLabel).toMatchObject({ fontSize: 12, lineHeight: 16, fontWeight: '600' });
    expect(tokens.components.timeline.aiNodeBorder).toBe(2);
    expect(tokens.components.photoDropzone).toEqual({
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: 'iconMuted',
      radius: 16,
      minHeight: 64,
      verticalPadding: 12,
      horizontalPadding: 14,
      gap: 12,
    });
    expect(tokens.colors.light.iconMuted).toBeDefined();
    expect(tokens.components.iconCircle).toEqual({ size: 40, iconSize: 20, radius: tokens.radii.pill });
    expect(tokens.components.tripMenu).toEqual({ rowMinHeight: 64, rowGap: 14, coverSize: 48 }); // TripMenu.dc.html
  });

  it('has the step 4.T tokens (Main/ExpensesList/Discover.dc.html)', () => {
    expect(tokens.iconography.size.xxs).toBe(14);
    expect(tokens.screenMetrics.tripOverview).toEqual({ photoStripHeight: 80, heroAspectRatio: 390 / 268, sheetOverlap: 24 });
    expect(tokens.components.tripHero).toEqual({ aspectRatio: 16 / 9, minHeight: 176, radius: tokens.radii.lg, contentInset: 16, statusPillHeight: 28 });
    expect(tokens.components.expenseRow).toEqual({ minHeight: 64 });
    expect(tokens.components.photoCounter).toEqual({ height: 26 });
  });

  it('has the step 5.T tokens (D33, Profile.dc.html)', () => {
    expect(tokens.components.pastTripCard).toEqual({ width: 156, height: 196, radius: tokens.radii.lg });
  });

  it('iconography uses a 2 stroke and 14/16/20/24/28 sizes', () => {
    expect(tokens.iconography.strokeWidth).toBe(2);
    expect(tokens.iconography.size).toEqual({ xxs: 14, xs: 16, sm: 20, md: 24, lg: 28 });
    expect(tokens.focusRing).toEqual({ width: 2, offset: 2, color: 'info' });
  });
});

describe('background token format (D55)', () => {
  // PlanScreen builds the fade's transparent end by appending "00", which needs a 6-digit hex.
  it.each(['light', 'dark'] as const)('%s background is a 6-digit hex', (scheme) => {
    expect(colors[scheme].background).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });
});
