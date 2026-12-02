import { Car } from 'lucide-react-native';

import { CATEGORY_META } from '../category-meta';

it('transport uses the Car icon of the 3A mockup (O9)', () => {
  expect(CATEGORY_META.find(({ key }) => key === 'transport')?.icon).toBe(Car);
});
