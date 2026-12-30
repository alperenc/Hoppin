import type { BottomTabBarProps } from 'expo-router/js-tabs';

/** Browser navigation is provided by WebNavigation.web.tsx; native never renders it. */
export function WebNavigation(_props: BottomTabBarProps) {
  return null;
}
