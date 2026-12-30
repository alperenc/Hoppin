import { Image, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { AppTouchable } from '@/src/components/AppTouchable';
import { addActionIcons, addActionLabels, type AddActionKind } from '@/src/components/addActionIcons';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';

/** One distinct, context-specific Material 3 primary action, not a tab destination. */
export function MaterialAddFab({kind, onPress, style}: {kind: AddActionKind; onPress: () => void; style?: StyleProp<ViewStyle>}) {
  const {theme, styles} = useThemedStyles(makeStyles);
  return <AppTouchable testID={`material-add-${kind}`} accessibilityLabel={addActionLabels[kind]}
    onPress={onPress} style={[styles.fab, style]}>
    <Image source={addActionIcons[kind]} style={{width:24,height:24,tintColor:theme.onPrimaryContainer}} accessibilityElementsHidden />
  </AppTouchable>;
}
const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  fab: {width:56,height:56,minWidth:56,minHeight:56,borderRadius:16,backgroundColor:theme.primaryContainer,
    justifyContent:'center',alignItems:'center',elevation:3},
});
