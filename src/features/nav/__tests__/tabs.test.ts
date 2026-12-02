import { CircleUserRound, Luggage, Receipt, Route } from 'lucide-react-native';

import i18n from '@/i18n';

import { NAV_TABS } from '../tabs';

describe('NAV_TABS (DESIGN §8.11, TabBar mockup)', () => {
  it('lists the four screens in order with their i18n keys and icons', () => {
    expect(NAV_TABS.map(({ key, labelKey, Icon }) => [key, labelKey, Icon])).toEqual([
      ['index', 'nav.trip', Luggage],
      ['expenses', 'nav.expenses', Receipt],
      ['plan', 'nav.plan', Route],
      ['profile', 'nav.profile', CircleUserRound],
    ]);
  });

  it('has Polish labels', async () => {
    await i18n.changeLanguage('pl');
    expect(NAV_TABS.map((tab) => i18n.t(tab.labelKey))).toEqual(['Podróż', 'Wydatki', 'Plan', 'Profil']);
  });

  it('has English labels', async () => {
    await i18n.changeLanguage('en');
    expect(NAV_TABS.map((tab) => i18n.t(tab.labelKey))).toEqual(['Trip', 'Expenses', 'Plan', 'Profile']);
    await i18n.changeLanguage('pl');
  });
});
