import { Image, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { AppTouchable } from './AppTouchable';
import { useHoppinTheme } from './hoppinTheme';

// Google's unmodified, pre-approved pill assets include the current standard
// multicolor G, Google Sans label, padding, shape and approved palette.
const artwork = {
  ios: {
    light: require('../../assets/google-signin/ios-light.png'),
    dark: require('../../assets/google-signin/ios-dark.png'),
  },
  androidWeb: {
    light: require('../../assets/google-signin/android-web-light.png'),
    dark: require('../../assets/google-signin/android-web-dark.png'),
  },
};
export function GoogleSignInButton({ onPress, disabled, busy }: {
  onPress: () => void; disabled: boolean; busy: boolean;
}) {
  const theme = useHoppinTheme();
  const { width, fontScale } = useWindowDimensions();
  const ios = Platform.OS === 'ios';
  const naturalWidth = ios ? 188 : 180;
  const naturalHeight = ios ? 44 : 40;
  // Scale the approved artwork uniformly, never stretch or recolor the mark.
  const scale = Math.min(Math.max(1, fontScale), Math.max(1, (width - 88) / naturalWidth), 1.5);
  const source = artwork[ios ? 'ios' : 'androidWeb'][theme.isDark ? 'dark' : 'light'];
  return <View style={styles.container}>
    <AppTouchable accessibilityLabel="Sign in with Google" accessibilityState={{busy}}
      disabled={disabled || busy} onPress={onPress} style={styles.target}>
      <Image accessible={false} source={source} resizeMode="contain"
        style={{ width: naturalWidth * scale, height: naturalHeight * scale, maxWidth: '100%' }} />
    </AppTouchable>
    {busy ? <Text accessibilityLiveRegion="polite" style={{color: theme.secondaryText}}>Opening Google…</Text> : null}
  </View>;
}
const styles = StyleSheet.create({
  container: { alignItems: 'center', marginBottom: 16, gap: 6 },
  target: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 999, maxWidth: '100%' },
});
