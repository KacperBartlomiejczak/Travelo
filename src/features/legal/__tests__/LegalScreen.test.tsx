import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LegalScreen } from '@/features/legal/LegalScreen';
import i18n from '@/i18n';
import pl from '@/i18n/locales/pl.json';
import { colors, tokens } from '@/theme/tokens';

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const doc = pl.legal.privacy;
const style = (element: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(element.props.style);

async function setup() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <LegalScreen doc="privacy" />
    </SafeAreaProvider>,
  );
}

beforeEach(async () => {
  mockScheme = 'light';
  mockWidth = 390;
  await i18n.changeLanguage('pl');
});

describe('LegalScreen look (alpine-redesign step 23d)', () => {
  it.each(['light', 'dark'] as const)('draws the document in Alpine type and colours in %s', async (scheme) => {
    mockScheme = scheme;
    await setup();
    const c = colors[scheme];
    expect(style(screen.getByTestId('legal-screen')).backgroundColor).toBe(c.background);
    expect(style(screen.getByText(doc.title))).toMatchObject({ ...tokens.typography.scale.h3, color: c.textPrimary });
    expect(style(screen.getByText(doc.updated))).toMatchObject({ ...tokens.typography.scale.body, color: c.textSecondary });
    const section = doc.sections.find((s) => s.heading !== '')!;
    expect(style(screen.getByText(section.heading))).toMatchObject({ ...tokens.typography.scale.h4, color: c.textPrimary });
    expect(style(screen.getByText(section.paragraphs[0]!))).toMatchObject({ ...tokens.typography.scale.bodyLarge, color: c.textPrimary });
  });

  it.each([
    [359, tokens.layout.compactGutter],
    [360, tokens.layout.screenGutter],
  ])('uses the Alpine gutter at %s dp', async (width, gutter) => {
    mockWidth = width;
    await setup();
    const scroll = screen.getByTestId('legal-screen').children[0] as ReturnType<typeof screen.getByTestId>;
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toMatchObject({
      maxWidth: tokens.layout.maxContentWidth,
      paddingHorizontal: gutter,
      paddingTop: tokens.spacing[4],
      paddingBottom: metrics.insets.bottom + tokens.spacing[4],
    });
  });
});

describe('Privacy policy content (plan-offline D28)', () => {
  it.each([
    ['pl', /^• „Dostosuj” i dodawanie miejsc/, /Współrzędne miejsc z planu trzymamy na telefonie najwyżej 30 dni/],
    ['en', /^• "Adjust" and adding places/, /coordinates of places in the plan on your phone for at most 30 days/],
  ])('covers Adjust and the 30-day limit for coordinates in %s', async (language, adjust, limit) => {
    await i18n.changeLanguage(language);
    await setup();
    expect(screen.getByText(adjust)).toBeOnTheScreen();
    expect(screen.getByText(limit)).toBeOnTheScreen();
  });
});
