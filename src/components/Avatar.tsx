import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

type Props = {
  name: string;
  /** One letter, computed by the caller. */
  initial: string;
  // shortcut: ignored since D15, removed with PlanResult in step 17
  colorIndex?: number;
  /** Only the signed-in user's own photo is ever passed; everyone else shows the letter. */
  photoUri?: string;
  size?: AvatarSize;
  testID?: string;
};

// DESIGN §8.7, D15 (alpine.css `.av`): a photo when there is one, otherwise (or when it fails to load) the initials
// on a neutral surfaceTertiary circle.
export function Avatar({ name, initial, photoUri, size = 'md', testID }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const dimension = tokens.components.avatar[size];
  const showPhoto = photoUri !== undefined && failedUri !== photoUri;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('a11y.avatar', { name })}
      style={{
        width: dimension,
        height: dimension,
        borderRadius: dimension / 2,
        backgroundColor: theme.surfaceTertiary,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {showPhoto ? (
        <Image
          testID="avatar-photo"
          source={{ uri: photoUri }}
          contentFit="cover"
          onError={() => setFailedUri(photoUri)}
          style={{ width: dimension, height: dimension }}
        />
      ) : (
        <Text style={[tokens.typography.component.avatarInitials, { color: theme.textSecondary }]}>{initial}</Text>
      )}
    </View>
  );
}
