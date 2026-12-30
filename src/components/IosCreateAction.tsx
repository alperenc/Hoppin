import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppTouchable } from './AppTouchable';
import { addActionIcons, addActionLabels, type AddActionKind } from './addActionIcons';
import { useHoppinTheme } from './hoppinTheme';
import { hasDuoSideControls } from '@/src/lib/adaptiveLayout';

// Duo's side navigation reserves an asymmetric horizontal safe area. A normal
// iPhone instead uses a thumb-reachable action above its bottom navigation.
export function useDuoSideControls() {
  const insets = useSafeAreaInsets();
  return hasDuoSideControls(Platform.OS, Platform.Version, Platform.OS === 'ios' && Platform.isPad, insets.left, insets.right);
}

export function useIosCreatePlacement() {
  const duoSide = useDuoSideControls();
  const sideControls = Platform.OS === 'ios' && (Platform.isPad || duoSide);
  return { sideControls, floating: Platform.OS === 'ios' && !sideControls };
}

export function IosCreateAction({kind, onPress}: {kind: AddActionKind; onPress: () => void}) {
  const insets = useSafeAreaInsets();
  const theme = useHoppinTheme();
  const glass = isLiquidGlassAvailable();
  const icon = <Image source={addActionIcons[kind]} style={{width: 26, height: 26, tintColor: glass ? theme.text : theme.onPrimary}} accessibilityElementsHidden />;
  return <AppTouchable accessibilityLabel={addActionLabels[kind]} onPress={onPress}
    style={[styles.action, {right: insets.right + 16, bottom: insets.bottom + 12}]}>
    {glass ? <GlassView glassEffectStyle="regular" isInteractive style={styles.control}>{icon}</GlassView>
      : <View style={[styles.control, {backgroundColor: theme.primary}]}>{icon}</View>}
  </AppTouchable>;
}

const styles = StyleSheet.create({
  action: {position: 'absolute', width: 56, height: 56, minWidth: 56, minHeight: 56, borderRadius: 28, zIndex: 2},
  control: {width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', overflow: 'hidden'},
});
