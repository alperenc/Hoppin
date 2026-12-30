import { useMemo } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { light, dark } from '@/src/lib/themePalette';

export function createHoppinTheme(isDark: boolean, platform: string) {
  return { ...(isDark ? dark : light), isDark, platform,
    radius: platform === 'android' ? 20 : platform === 'ios' ? 16 : 14,
    controlRadius: platform === 'android' ? 24 : platform === 'ios' ? 18 : 12,
    titleWeight: (platform === 'android' ? '500' : '700') as '500' | '700',
    heavyWeight: (platform === 'android' ? '600' : '700') as '600' | '700',
  };
}

export type HoppinTheme = ReturnType<typeof createHoppinTheme>;
const themes = {
  ios: [createHoppinTheme(false, 'ios'), createHoppinTheme(true, 'ios')],
  android: [createHoppinTheme(false, 'android'), createHoppinTheme(true, 'android')],
  web: [createHoppinTheme(false, 'web'), createHoppinTheme(true, 'web')],
};

export function useHoppinTheme(): HoppinTheme {
  const scheme = useColorScheme();
  const key = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
  return themes[key][scheme === 'dark' ? 1 : 0];
}

export function useThemedStyles<T>(factory: (theme: HoppinTheme) => T) {
  const theme = useHoppinTheme();
  const styles = useMemo(() => factory(theme), [factory, theme]);
  return { theme, styles };
}
