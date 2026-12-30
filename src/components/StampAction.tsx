import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { addActionIcons, type AddActionKind } from '@/src/components/addActionIcons';
import { Platform, Image, Text, View, StyleSheet } from 'react-native';
import { AppTouchable } from '@/src/components/AppTouchable';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';

/** A native toolbar add action, shared by the passport and Trails screens. */
export function HeaderAddAction({ onPress, label, accessibilityLabel, kind, iconOnly = false, testID }: {
  onPress: () => void; kind: AddActionKind; label: string; accessibilityLabel: string; iconOnly?: boolean; testID?: string;
}) {
  const { theme, styles } = useThemedStyles(makeStyles);
  const glass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const color = glass ? theme.text : iconOnly ? theme.onPrimaryContainer : theme.onPrimary;
  const contents = <><Image source={addActionIcons[kind]} style={{width: 24, height: 24, tintColor: color}} accessibilityElementsHidden />{!iconOnly ? <Text style={[styles.label, { color }]}>{label}</Text> : null}</>;
  return (
    <AppTouchable testID={testID} accessibilityLabel={accessibilityLabel} onPress={onPress} style={styles.touch}>
      {glass ? <GlassView glassEffectStyle="regular" isInteractive style={[styles.glass, iconOnly && styles.iconOnly]}>{contents}</GlassView> : <View style={[styles.filled, iconOnly && styles.tonalIcon]}>{contents}</View>}
    </AppTouchable>
  );
}
export function StampAction({ onPress }: { onPress: () => void }) {
  return <HeaderAddAction kind="stamp" onPress={onPress} iconOnly={Platform.OS === "web"} label="New stamp" accessibilityLabel="Create a new passport stamp" />;
}
const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  touch: { alignSelf: 'flex-start', flexShrink: 0, borderRadius: 24 },
  iconOnly: { width: 48, height: 48, minHeight: 48, paddingHorizontal: 0, borderRadius: 24 },
  tonalIcon: { width: 48, height: 48, minHeight: 48, paddingHorizontal: 0, borderRadius: 24, backgroundColor: theme.primaryContainer },
  glass: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, minHeight: 48, borderRadius: 24, overflow: 'hidden' },
  filled: { backgroundColor: theme.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 56, paddingHorizontal: 20, borderRadius: 20 },
  label: { fontSize: 16, fontWeight: '600' },
});
