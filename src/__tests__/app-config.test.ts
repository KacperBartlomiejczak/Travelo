import { execFileSync } from 'child_process';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

import { colors, screenMetrics } from '../theme/tokens';

const root = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(root, path));

// kit splash-icon.png (Alpine variant has the same geometry) (512x512): the symbol spans y 64-432
const SYMBOL_HEIGHT_RATIO_IN_IMAGE = 368 / 512;
// kit symbol height in its 256-unit space: sun top y 32 -> t bottom y 216
const KIT_SYMBOL_HEIGHT = 184;

type SplashOptions = {
  backgroundColor: string;
  image: string;
  imageWidth: number;
  dark: { backgroundColor: string; image: string };
};

const appJson = JSON.parse(read('app.json').toString('utf8')) as {
  expo: {
    name: string;
    slug: string;
    scheme: string;
    plugins: (string | [string, SplashOptions])[];
    android: { adaptiveIcon: Record<string, string>; package: string; allowBackup?: boolean };
    ios: { icon: string };
  };
};

describe('app identity', () => {
  it('shows "Travelo" under the home-screen icon', () => {
    expect(appJson.expo.name).toBe('Travelo');
  });

  it('keeps the slug', () => {
    expect(appJson.expo.slug).toBe('traveling');
  });

  it('keeps the scheme used in OAuth redirect URLs', () => {
    expect(appJson.expo.scheme).toBe('travelo');
  });

  it('keeps the Android package', () => {
    expect(appJson.expo.android.package).toBe('com.baxton.travelo');
  });

  it('disables Android auto-backup so the session and local data are not copied to Google Drive (#93)', () => {
    expect(appJson.expo.android.allowBackup).toBe(false);
  });
});
const splash = (
  appJson.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [string, SplashOptions]
)[1];

type LottieLayer = { nm: string; refId?: string; ks: { s: { k: number[] } } };
type Lottie = { w: number; layers: LottieLayer[]; assets: { id: string; layers: LottieLayer[] }[] };

// Symbol height as a fraction of the comp width, from the precomp scale and the layer scale of `t` and `sun`.
const lottieSymbolHeightRatio = () => {
  const lottie = JSON.parse(read('assets/animations/splash.json').toString('utf8')) as Lottie;
  const heights = ['t', 'sun'].map((name) => {
    const layer = lottie.layers.find((l) => l.nm === name) as LottieLayer;
    const inner = (lottie.assets.find((a) => a.id === layer.refId) as { layers: LottieLayer[] }).layers[0];
    return (KIT_SYMBOL_HEIGHT * (inner.ks.s.k[0] / 100) * (layer.ks.s.k[0] / 100)) / lottie.w;
  });
  expect(heights[0]).toBeCloseTo(heights[1], 5);
  return heights[0];
};

const pngSize = (file: Buffer) => ({ width: file.readUInt32BE(16), height: file.readUInt32BE(20) });

describe('camera permission config', () => {
  const optionsOf = (name: string) =>
    (appJson.expo.plugins.find((p) => Array.isArray(p) && p[0] === name) as [string, Record<string, unknown>])[1];

  it('no plugin blocks android.permission.CAMERA with cameraPermission: false', () => {
    const blocking = appJson.expo.plugins.filter(
      (p) => Array.isArray(p) && (p[1] as Record<string, unknown>).cameraPermission === false,
    );
    expect(blocking).toEqual([]);
  });

  it('uses one iOS camera text for expo-camera and expo-image-picker', () => {
    expect(typeof optionsOf('expo-camera').cameraPermission).toBe('string');
    expect(optionsOf('expo-image-picker').cameraPermission).toBe(optionsOf('expo-camera').cameraPermission);
  });
});

describe('Android CAMERA permission after plugin expansion (#99)', () => {
  // `expo config --type introspect` runs every plugin, as EAS prebuild does, so this checks what the build would request.
  const introspected = () =>
    JSON.parse(
      execFileSync(process.execPath, [require.resolve('expo/bin/cli'), 'config', '--type', 'introspect', '--json'], {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' },
      }),
    ) as { android?: { permissions?: string[]; blockedPermissions?: string[] } };

  it('requests android.permission.CAMERA and does not block it', () => {
    const { android } = introspected();
    expect(android?.permissions).toContain('android.permission.CAMERA');
    expect(android?.blockedPermissions ?? []).not.toContain('android.permission.CAMERA');
  });
});

describe('expo-splash-screen config', () => {
  it('uses the Alpine light background as background (D57)', () => {
    expect(splash.backgroundColor).toBe(colors.light.background);
  });

  it('uses the Alpine dark background as dark background (D57)', () => {
    expect(splash.dark?.backgroundColor).toBe(colors.dark.background);
  });

  it('points image and dark.image at existing 512x512 PNGs', () => {
    expect(pngSize(read(splash.image))).toEqual({ width: 512, height: 512 });
    expect(pngSize(read(splash.dark.image))).toEqual({ width: 512, height: 512 });
  });

  it('uses the Alpine kit splash icons byte for byte (D56)', () => {
    expect(read(splash.image).equals(read('design/logo/kit/alpine/splash-icon.png'))).toBe(true);
    expect(read(splash.dark.image).equals(read('design/logo/kit/alpine/splash-icon-dark.png'))).toBe(true);
  });

  it('matches the symbol height of the Lottie splash frame 0 within 1 dp', () => {
    const native = splash.imageWidth * SYMBOL_HEIGHT_RATIO_IN_IMAGE;
    const lottie = screenMetrics.splash.animationWidth * lottieSymbolHeightRatio();
    expect(Math.abs(native - lottie)).toBeLessThanOrEqual(1);
  });

  it('no longer uses the Expo template colour', () => {
    expect(JSON.stringify(splash).toUpperCase()).not.toContain('#208AEF');
  });
});

describe('app icons (D58)', () => {
  const adaptive = appJson.expo.android.adaptiveIcon;

  it('uses the Alpine light background behind the Android adaptive icon', () => {
    expect(adaptive.backgroundColor).toBe(colors.light.background);
  });

  it('no longer uses the Expo template icon colour', () => {
    expect(JSON.stringify(appJson).toUpperCase()).not.toContain('#E6F4FE');
  });

  it('uses the Alpine kit icon PNGs byte for byte, at the template sizes', () => {
    const pairs: [string, string, number][] = [
      ['assets/images/icon.png', 'icon.png', 1024],
      [adaptive.foregroundImage, 'android-icon-foreground.png', 512],
      [adaptive.backgroundImage, 'android-icon-background.png', 512],
      [adaptive.monochromeImage, 'android-icon-monochrome.png', 432],
      ['assets/images/favicon.png', 'favicon.png', 48],
    ];
    for (const [asset, kit, size] of pairs) {
      expect(pngSize(read(asset))).toEqual({ width: size, height: size });
      expect(read(asset).equals(read(`design/logo/kit/alpine/${kit}`))).toBe(true);
    }
  });

  it('uses the Alpine Icon Composer bundle on iOS instead of the Expo template', () => {
    const bundle = appJson.expo.ios.icon;
    for (const file of ['icon.json', 'Assets/t-body.svg', 'Assets/t-sun.svg']) {
      expect(read(`${bundle}/${file}`).equals(read(`design/logo/kit/alpine/travelo.icon/${file}`))).toBe(true);
    }
    expect(existsSync(join(root, bundle, 'Assets', 'expo-symbol 2.svg'))).toBe(false);
  });
});
