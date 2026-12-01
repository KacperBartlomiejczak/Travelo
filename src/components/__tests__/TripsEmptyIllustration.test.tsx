import { render, screen } from '@testing-library/react-native';
import { processColor } from 'react-native';

import { TripsEmptyIllustration } from '@/components/TripsEmptyIllustration';
import { colors, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// react-native-svg turns a color into a paint object.
const paint = (color: string) => ({ payload: processColor(color), type: 0 });
const hidden = { includeHiddenElements: true };
const SIZE = tokens.components.emptyState.illustrationSize; // 96 × 96
const VIEWBOX = 160; // the drawing's own coordinates

// Alpine roles: the suitcase in `primary`, the tag in `primarySoft`, the outline in `icon`; 2 dp stroke (DESIGN §6.1).
describe('TripsEmptyIllustration', () => {
  it('is decorative: hidden from screen readers', async () => {
    await render(<TripsEmptyIllustration />);
    expect(screen.queryByTestId('trips-empty-illustration')).toBeNull();
    expect(screen.getByTestId('trips-empty-illustration', hidden).props['aria-hidden']).toBe(true);
  });

  it('is drawn at 96 × 96 with the drawing scaled to it', async () => {
    await render(<TripsEmptyIllustration />);
    const svg = screen.getByTestId('trips-empty-illustration-svg', hidden);
    expect(SIZE).toBe(96);
    expect(svg.props.width).toBe(SIZE);
    expect(svg.props.height).toBe(SIZE);
    expect([svg.props.minX, svg.props.minY, svg.props.vbWidth, svg.props.vbHeight]).toEqual([0, 0, VIEWBOX, VIEWBOX]);
  });

  it.each([
    ['light', undefined],
    ['dark', DarkThemeScope],
  ] as const)('uses the Alpine roles of the %s theme', async (mode, wrapper) => {
    await render(<TripsEmptyIllustration />, wrapper ? { wrapper } : undefined);
    const theme = colors[mode];
    expect(screen.getByTestId('illustration-body', hidden).props.fill).toEqual(paint(theme.primary));
    expect(screen.getByTestId('illustration-tag', hidden).props.fill).toEqual(paint(theme.primarySoft));
    expect(screen.getByTestId('illustration-body', hidden).props.stroke).toEqual(paint(theme.icon));
    expect(screen.getByTestId('illustration-tag', hidden).props.stroke).toEqual(paint(theme.icon));
  });

  it('keeps the Alpine 2 dp stroke on the screen after scaling', async () => {
    await render(<TripsEmptyIllustration />);
    const body = screen.getByTestId('illustration-body', hidden);
    expect(Number(body.props.strokeWidth) * (SIZE / VIEWBOX)).toBeCloseTo(tokens.iconography.strokeWidth, 5);
    expect(body.props.rx).toBe(tokens.radii.sm);
  });
});
