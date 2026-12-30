import { useHoppinTheme } from "@/src/components/hoppinTheme";
import { forwardRef, type ComponentProps, type ComponentRef } from 'react';
import { Platform, Pressable, TouchableOpacity as RNTouchable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

type Props = Omit<ComponentProps<typeof RNTouchable>, 'style'> & { style?: StyleProp<ViewStyle> };

/** Native feedback, accessibility semantics, and platform-sized touch targets. */
export const AppTouchable = forwardRef<ComponentRef<typeof RNTouchable>, Props>(function AppTouchable({
  activeOpacity, accessibilityRole, accessibilityState, disabled, style, children, ...props
}, ref) {
  const theme = useHoppinTheme();
  const resolved = StyleSheet.flatten(style);
  const minimum = Platform.OS === 'android' ? 48 : 44;
  const target = Platform.OS === 'web' ? undefined : {
    minWidth: Math.max(minimum, typeof resolved?.minWidth === 'number' ? resolved.minWidth : minimum),
    minHeight: Math.max(minimum, typeof resolved?.minHeight === 'number' ? resolved.minHeight : minimum),
  };
  if (Platform.OS === 'android') {
    return (
      <Pressable
        {...props}
        ref={ref}
        disabled={disabled}
        accessibilityRole={accessibilityRole ?? 'button'}
        accessibilityState={{ ...accessibilityState, disabled: Boolean(disabled) }}
        android_ripple={{ color: theme.ripple, foreground: true }}
        style={[style, target]}
      >{children}</Pressable>
    );
  }
  return (
    <RNTouchable
      {...props}
      ref={ref}
      disabled={disabled}
      activeOpacity={activeOpacity ?? 0.72}
      accessibilityRole={accessibilityRole ?? 'button'}
      accessibilityState={{ ...accessibilityState, disabled: Boolean(disabled) }}
      style={[style, target]}
    >{children}</RNTouchable>
  );
});
