import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { X } from 'lucide-react-native';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppTouchable } from './AppTouchable';
import { useHoppinTheme } from './hoppinTheme';

/** Consistent task-close affordance, with real Liquid Glass on supported iOS. */
export function TaskCloseButton({ onPress, label, disabled, style }: {
  onPress: () => void; label: string; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const theme = useHoppinTheme();
  const glass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const icon = <X color={theme.text} size={22} />;
  return <AppTouchable accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={[styles.target, disabled && styles.disabled, style]}>
    {glass
      ? <GlassView glassEffectStyle="regular" isInteractive style={styles.control}>{icon}</GlassView>
      : <View style={[styles.control, Platform.OS !== 'android' && {backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1}]}>{icon}</View>}
  </AppTouchable>;
}
const styles = StyleSheet.create({
  target: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  control: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  disabled: { opacity: 0.5 },
});
