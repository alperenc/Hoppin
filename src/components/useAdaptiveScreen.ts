import { useCallback, useState } from 'react';
import { Platform, useWindowDimensions, type ViewStyle, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAdaptiveLayout } from '@/src/lib/adaptiveLayout';

type Surface = 'tab' | 'standalone' | 'header';

/** Keep the system bars, cutouts, foldable resizing, and readable content widths in mind. */
export function useAdaptiveScreen(surface: Surface, maxWidth = 960) {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [measuredWidth, setMeasuredWidth] = useState<number>();
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (next > 0) setMeasuredWidth((previous) => previous === next ? previous : next);
  }, []);
  const layout = getAdaptiveLayout(width, fontScale, Platform.OS, surface === 'tab', measuredWidth, Platform.OS === 'web' ? 0 : insets.left + insets.right);
  // Native iOS tabs adjust vertical scroll insets. Their floating navigation can also
  // occupy the leading or trailing edge on iPhone Duo; preserve asymmetric side insets.
  const nativeIOSTab = surface === 'tab' && Platform.OS === 'ios';
  const native = Platform.OS !== 'web';
  const contentStyle: ViewStyle = {
    alignSelf: 'center', width: '100%', maxWidth,
    paddingLeft: layout.gutter + insets.left,
    paddingRight: layout.gutter + insets.right,
    paddingTop: nativeIOSTab || surface === 'header' ? 16 : insets.top + 16,
    paddingBottom: surface === 'tab' ? 24 : insets.bottom + 24,
  };
  return { ...layout, native, twoPane: layout.twoPane, contentStyle, onLayout };
}
