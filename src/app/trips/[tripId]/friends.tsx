import { useLocalSearchParams } from 'expo-router';

import { TripFriendsScreen } from '@/features/trip-friends/TripFriendsScreen';

// The people of an existing trip (friends-edit step 7); only the organizer of the current trip gets past the screen.
export default function TripFriendsRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <TripFriendsScreen tripId={tripId} />;
}
