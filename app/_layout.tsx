import { Stack, useRouter, DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useHoppinTheme } from '@/src/components/hoppinTheme';
import { useEffect } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { composerPresentation, ritualPresentation, taskPresentation } from '@/src/lib/taskNavigation';
import { useDuoSideControls } from '@/src/components/IosCreateAction';
import { isAuthAvailable, onAuthStateChange } from '@/src/lib/auth';

export default function RootLayout() {
  const router = useRouter();
  const theme = useHoppinTheme();
  const duoSide = useDuoSideControls();
  const navTheme = theme.isDark ? DarkTheme : DefaultTheme;

  useEffect(() => {
    if (!isAuthAvailable) {
      return;
    }

    const subscription = onAuthStateChange((event, state) => {
      if (event === 'SIGNED_OUT' && !state.session) {
        router.replace('/');
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router]);

  const native = Platform.OS !== 'web';
  return (
    <ThemeProvider value={{ ...navTheme, colors: { ...navTheme.colors, primary: theme.primary, background: theme.background, card: theme.surface, text: theme.text, border: theme.border } }}>
      <StatusBar style={theme.isDark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background }, headerTintColor: theme.text, headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Screen name="trail/[id]" options={{ headerShown: native, title: 'Trail', headerLargeTitle: Platform.OS === "ios" }} />
        <Stack.Screen name="auth" options={taskPresentation(Platform.OS)} />
        <Stack.Screen name="checkin" options={{...composerPresentation(Platform.OS, duoSide), headerShown: duoSide, title: "New stamp", headerBackVisible: false, headerTransparent: false, headerStyle: {backgroundColor: theme.background}, headerShadowVisible: false}} />
        <Stack.Screen name="pour-preview" options={ritualPresentation(Platform.OS)} />
        <Stack.Screen name="trail/new" options={taskPresentation(Platform.OS)} />
        <Stack.Screen name="user/[slug]" options={{ headerShown: native, title: 'Profile' }} />
      </Stack>
    </ThemeProvider>
  );
}

export function AppErrorBoundary() {
  const theme = useHoppinTheme();
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <Text style={[styles.text, {color: theme.danger}]}>Something went wrong with Hoppin.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 16,
  },
});
