import {
  Amphora,
  Bike,
  Camera,
  Coffee,
  FerrisWheel,
  Flower2,
  Landmark,
  Mountain,
  MoonStar,
  Music,
  Palette,
  ShoppingBag,
  Store,
  TreePalm,
  Trees,
  Utensils,
  WavesHorizontal,
} from 'lucide-react-native';

import { INTEREST_ICONS } from '@/components/interest-icons';
import { InterestTagSchema, type InterestTag } from '@/schemas';

// reference/Friends.dc.html: the icon of every interest tag.
const EXPECTED: Record<InterestTag, unknown> = {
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

describe('INTEREST_ICONS', () => {
  it('has an icon for each of the 17 interests and nothing else', () => {
    expect(Object.keys(INTEREST_ICONS).sort()).toEqual([...InterestTagSchema.options].sort());
  });

  it.each(Object.entries(EXPECTED))('%s uses the icon of the prototype', (tag, icon) => {
    expect(INTEREST_ICONS[tag as InterestTag]).toBe(icon);
  });
});
