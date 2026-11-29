import { Luggage, Receipt, Route, CircleUserRound, type LucideIcon } from 'lucide-react-native';

type NavTab = { key: string; labelKey: string; Icon: LucideIcon };

// The four screens of the pill navigation, in order (DESIGN §8.11, TabBar mockup). `key` is the route name
// inside `(drawer)/(tabs)`.
export const NAV_TABS = [
  { key: 'index', labelKey: 'nav.trip', Icon: Luggage },
  { key: 'expenses', labelKey: 'nav.expenses', Icon: Receipt },
  { key: 'plan', labelKey: 'nav.plan', Icon: Route },
  { key: 'profile', labelKey: 'nav.profile', Icon: CircleUserRound },
] as const satisfies readonly NavTab[];
