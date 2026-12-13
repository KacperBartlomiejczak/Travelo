import type { LucideIcon } from 'lucide-react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { IconButton } from './IconButton';

type Props = { icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean; loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

// Round icon button over the trip photo (DESIGN §8.2 floating variant, README "hero icon button"): a light circle with
// level 2 elevation keeps the icon readable on a bright photo. Disabled (trip-photos D30, e.g. delete offline): textTertiary icon, not pressable.
export function HeroIconButton(props: Props) {
  return <IconButton {...props} variant="floating" iconTestID="hero-icon-button-icon" />;
}
