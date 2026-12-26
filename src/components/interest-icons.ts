import {
  Amphora,
  Bike,
  Camera,
  Coffee,
  FerrisWheel,
  Flower2,
  Landmark,
  MoonStar,
  Mountain,
  Music,
  Palette,
  ShoppingBag,
  Store,
  TreePalm,
  Trees,
  Utensils,
  WavesHorizontal,
  type LucideIcon,
} from 'lucide-react-native';

import type { InterestTag } from '@/schemas';

// reference/Friends.dc.html: one lucide icon per interest, shown in the chip's check mark place.
export const INTEREST_ICONS: Record<InterestTag, LucideIcon> = {
  nightlife: MoonStar,
  theme_parks: FerrisWheel,
  concerts_festivals: Music,
  mountains_hiking: Mountain,
  beaches: TreePalm,
  nature_parks: Trees,
  museums: Amphora,
  landmarks: Landmark,
  art_galleries: Palette,
  local_cuisine: Utensils,
  cafes_desserts: Coffee,
  street_food: Store,
  water_sports: WavesHorizontal,
  cycling: Bike,
  spa_wellness: Flower2,
  shopping: ShoppingBag,
  photography: Camera,
};
