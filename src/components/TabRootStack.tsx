import { Stack } from 'expo-router';
import { Platform } from 'react-native';
import { useHoppinTheme } from '@/src/components/hoppinTheme';

/** The system owns navigation typography, scroll-edge transitions and bar appearance. */
export function TabRootStack({title}: {title: string}) {
  const theme = useHoppinTheme();
  return <Stack screenOptions={{
    headerShown: Platform.OS === 'ios',
    title,
    headerBackVisible: false,
    headerTintColor: theme.text,
    headerLargeTitleEnabled: Platform.OS === 'ios',
    contentStyle: { backgroundColor: theme.background },
  }} />;
}
