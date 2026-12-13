import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import i18n from '@/i18n';
import { darkTheme as alpineDark, lightTheme as alpineLight } from '@/theme/theme';
import { radii, tokens } from '@/theme/tokens';

import { ProBadge } from '../ProBadge';

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

let mockPro = true;
jest.mock('@/providers/Purchases', () => ({ useIsPro: () => mockPro }));

type JsonNode = { type: string; props: Record<string, unknown>; children: (JsonNode | string)[] | null };

function findNode(node: JsonNode | string | null, type: string): JsonNode | null {
  if (!node || typeof node === 'string') return null;
  if (node.type === type) return node;
  for (const child of node.children ?? []) {
    const found = findNode(child, type);
    if (found) return found;
  }
  return null;
}

const channel = (hex: string, start: number) => {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

beforeEach(async () => {
  mockScheme = 'light';
  mockPro = true;
  await i18n.changeLanguage('pl');
});

describe('ProBadge (profile-upgrade D4, D7, D14)', () => {
  it('shows PRO with the accessible label', async () => {
    await render(<ProBadge />);
    expect(screen.getByText('PRO')).toBeTruthy();
    expect(screen.getByLabelText('Konto PRO')).toBeTruthy();
  });

  it('uses the English label', async () => {
    await i18n.changeLanguage('en');
    await render(<ProBadge />);
    expect(screen.getByLabelText('PRO account')).toBeTruthy();
  });

  it.each([
    ['light', alpineLight],
    ['dark', alpineDark],
  ] as const)('is a solid brand-green pill, not a gradient (D8), %s', async (scheme, theme) => {
    mockScheme = scheme;
    await render(<ProBadge />);
    expect(findNode(screen.toJSON() as JsonNode | null, 'RNSVGLinearGradient')).toBeNull();
    expect(screen.getByTestId('pro-badge')).toHaveStyle({ backgroundColor: theme.primary, borderRadius: radii.pill });
    expect(screen.getByText('PRO')).toHaveStyle({ color: theme.onPrimary });
  });

  it('pads the PRO text, not the root, so the absolute gradient covers the whole pill', async () => {
    await render(<ProBadge />);
    const root = StyleSheet.flatten(screen.getByTestId('pro-badge').props.style);
    expect(root.paddingHorizontal).toBeUndefined();
    expect(root.paddingVertical).toBeUndefined();
    expect(screen.getByText('PRO')).toHaveStyle({
      paddingHorizontal: tokens.spacing[2],
      paddingVertical: tokens.spacing[1],
    });
  });

  it.each([
    ['light', alpineLight],
    ['dark', alpineDark],
  ] as const)('keeps text contrast >= 4.5 on the green, %s', (_scheme, theme) => {
    expect(contrast(theme.onPrimary, theme.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('renders nothing when the account is not PRO', async () => {
    mockPro = false;
    await render(<ProBadge />);
    expect(screen.queryByTestId('pro-badge')).toBeNull();
    expect(screen.queryByText('PRO')).toBeNull();
  });

  it('shows the pill when forced, even without PRO (day-replan D5)', async () => {
    mockPro = false;
    await render(<ProBadge force />);
    expect(screen.getByTestId('pro-badge')).toBeTruthy();
  });
});
