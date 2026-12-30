import { Platform, useWindowDimensions } from 'react-native';
import { isWebHeader } from '@/src/lib/webNavigation';

/** Desktop web header and page-level create actions share one breakpoint. */
export function useWebHeader() {
  const { width } = useWindowDimensions();
  return isWebHeader(Platform.OS, width);
}
