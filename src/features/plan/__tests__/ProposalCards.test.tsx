import { render, screen, within } from '@testing-library/react-native';

import { ProposalCards } from '@/features/plan/proposalParts';
import i18n from '@/i18n';
import type { StoredPlanItem } from '@/schemas';
import { colors } from '@/theme/tokens';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-reanimated', () => jest.requireActual('react-native-reanimated/mock'));

const hidden = { includeHiddenElements: true } as const;
const item = (placeId: string, slot: StoredPlanItem['slot']): StoredPlanItem => ({ placeId, slot, reason: 'r', forPeople: ['owner'] });
const items = [item('a', 'morning'), item('b', 'afternoon'), item('c', 'afternoon'), item('d', 'evening')];

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

describe('ProposalCards continuous rail', () => {
  it('draws the rail through headings 2 and 3 on the sheet background, and above every node but the first', async () => {
    await render(
      <ProposalCards items={items} places={[]} resolvePeople={() => []} onOpenUrl={jest.fn()} enter={(() => undefined) as never} reduceMotion testIDPrefix="p" />,
    );
    expect(screen.getAllByTestId('slot-heading', hidden)).toHaveLength(3);
    expect(screen.getAllByTestId('slot-heading-rail', hidden)).toHaveLength(2);
    expect(screen.getAllByTestId('timeline-rail-above', hidden)).toHaveLength(3);
    expect(screen.getAllByTestId('timeline-rail', hidden)).toHaveLength(3);
    expect(screen.getByText('Wieczór')).toHaveStyle({ backgroundColor: colors.light.surfaceElevated });
  });

  it('enters each heading together with the first card of its slot', async () => {
    await render(
      <ProposalCards items={items} places={[]} resolvePeople={() => []} onOpenUrl={jest.fn()} enter={(() => undefined) as never} reduceMotion testIDPrefix="p" />,
    );
    const headingsIn = (i: number) => within(screen.getByTestId(`p-${i}`, hidden)).queryAllByTestId('slot-heading', hidden);
    expect([0, 1, 2, 3].map((i) => headingsIn(i).length)).toEqual([1, 1, 0, 1]);
  });
});
