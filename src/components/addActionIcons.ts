import type { ImageSourcePropType } from 'react-native';

// Template images, not custom button views: UIKit retains control over the
// toolbar's placement, shared glass background and dark/light tint.
export type AddActionKind = 'stamp' | 'trail';
export const addActionIcons: Record<AddActionKind, ImageSourcePropType> = {
  stamp: require('@/assets/toolbar/passport-add.png'),
  trail: require('@/assets/toolbar/trail-add.png'),
};
export const addActionLabels: Record<AddActionKind, string> = {
  stamp: 'Create a new passport stamp',
  trail: 'Create trail',
};
