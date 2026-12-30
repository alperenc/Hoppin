import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { MaterialAddFab } from '@/src/components/MaterialAddFab';
import { WebNavigation } from '@/src/components/WebNavigation';
import { isWebHeader } from '@/src/lib/webNavigation';
import { NativeTabs } from 'expo-router/native-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { AppTouchable as TouchableOpacity } from '@/src/components/AppTouchable';
import { Book, Compass, Map, Search, User } from 'lucide-react-native';
import { getAdaptiveLayout, ANDROID_RAIL_WIDTH } from '@/src/lib/adaptiveLayout';
import { resolveProtectedRoute, shouldRouteErrorToAuth } from '@/src/lib/sessionRouting';

export default function TabLayout() {
  const { theme, styles } = useThemedStyles(makeStyles);
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const { rail } = getAdaptiveLayout(width, fontScale, Platform.OS, true);
  const insets = useSafeAreaInsets();
  const android = Platform.OS === 'android';
  const webWide = isWebHeader(Platform.OS, width);
  const [isReady, setIsReady] = useState(false);
  const [routeError, setRouteError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let mounted = true;

    const resolve = async () => {
      setRouteError(false);
      try {
        const route = await resolveProtectedRoute();
        if (!mounted) return;

        if (route.status === 'redirect') {
          router.replace(route.destination);
          return;
        }

        setIsReady(true);
      } catch {
        const shouldUseAuth = await shouldRouteErrorToAuth();
        if (!mounted) return;

        if (shouldUseAuth) {
          router.replace('/auth');
          return;
        }

        setRouteError(true);
      }
    };

    void resolve();

    return () => {
      mounted = false;
    };
  }, [attempt, router]);

  if (routeError) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>Could not load your passport</Text>
        <Text style={styles.errorText}>Your session is active, but the profile data did not load.</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => {
            setIsReady(false);
            setRouteError(false);
            setAttempt((current) => current + 1);
          }}
        >
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!isReady) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (Platform.OS === 'ios') {
    // System tab controller supplies Liquid Glass on iOS 26+ and UIKit on older releases.
    // iOS 27 can adapt this same navigator into a sidebar on larger landscape devices.
    return (
      <NativeTabs tintColor={theme.primary} sidebarAdaptable preferredPlacement="automatic" minimizeBehavior="automatic">
        <NativeTabs.Trigger name="home" contentStyle={{ backgroundColor: theme.background }}>
          <NativeTabs.Trigger.Label>Passport</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'book.closed', selected: 'book.closed.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="passport" contentStyle={{ backgroundColor: theme.background }}>
          <NativeTabs.Trigger.Label>Trails</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="discover" contentStyle={{ backgroundColor: theme.background }}>
          <NativeTabs.Trigger.Label>Discover</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="magnifyingglass" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile" contentStyle={{ backgroundColor: theme.background }}>
          <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} />
        </NativeTabs.Trigger>
      </NativeTabs>
    );
  }

  // Keep one Android navigator as windows resize: switch between Material-style
  // bottom navigation and a rail without remounting the tabs or losing selection.
  return (
    <Tabs
      tabBar={webWide ? (props) => <WebNavigation {...props} /> : android && rail ? (props) => {
        const selected = props.state.routes[props.state.index]?.name;
        const kind = selected === 'home' ? 'stamp' : selected === 'passport' ? 'trail' : null;
        return (
          <View style={[styles.materialRail, {
            width: ANDROID_RAIL_WIDTH + props.insets.left,
            paddingLeft: props.insets.left,
            paddingTop: props.insets.top + 12,
            paddingBottom: props.insets.bottom,
          }]}>
            <View style={styles.railActionSlot}>
              {kind ? <MaterialAddFab kind={kind} onPress={() => router.push(kind === 'stamp' ? '/checkin' : '/trail/new')} /> : null}
            </View>
            <ScrollView style={styles.railScroll} contentContainerStyle={styles.railDestinations}
              showsVerticalScrollIndicator={false}>
              {props.state.routes.map((route, index) => {
                const focused = index === props.state.index;
                const title = props.descriptors[route.key].options.title ?? route.name;
                const Icon = route.name === 'home' ? Book : route.name === 'passport' ? Map : route.name === 'discover' ? Search : User;
                return (
                  <TouchableOpacity key={route.key} style={styles.railDestination}
                    accessibilityRole="tab" accessibilityLabel={title} accessibilityState={{ selected: focused }}
                    onPress={() => {
                      const event = props.emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                      if (!focused && !event.defaultPrevented) props.navigateToTab(route.key);
                    }}
                    onLongPress={() => props.emitter.emit({ type: 'tabLongPress', target: route.key })}>
                    <View style={[styles.materialIndicator, focused && styles.materialIndicatorActive]}>
                      <Icon color={focused ? theme.onPrimaryContainer : theme.secondaryText} size={24} />
                    </View>
                    <Text style={[styles.railLabel, {color: focused ? theme.text : theme.secondaryText}]}>{title}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        );
      } : undefined}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.secondaryText,
        sceneStyle: { backgroundColor: theme.background },
        ...(android || webWide ? {
          tabBarPosition: webWide ? 'top' : rail ? 'left' : 'bottom',
          tabBarVariant: rail ? 'material' : 'uikit',
          tabBarLabelPosition: 'below-icon',
          tabBarActiveTintColor: theme.onPrimaryContainer,
          tabBarInactiveTintColor: theme.secondaryText,
          tabBarHideOnKeyboard: true,
          tabBarLabelStyle: { fontSize: 12, fontWeight: '500' },
          tabBarItemStyle: { minHeight: 56 },
        } : {}),
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          ...(webWide ? { height: 74 } : android ? rail ? { width: ANDROID_RAIL_WIDTH, paddingTop: 12 } : { height: 80 + insets.bottom } : {}),
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Passport',
          tabBarIcon: ({ color, focused }) => android ? (
            <View style={[styles.materialIndicator, focused && styles.materialIndicatorActive]}>
              <Book color={color} size={24} />
            </View>
          ) : <Compass color={color} size={20} />,
        }}
      />
      <Tabs.Screen
        name="passport"
        options={{
          title: 'Trails',
          tabBarIcon: ({ color, focused }) => android ? (
            <View style={[styles.materialIndicator, focused && styles.materialIndicatorActive]}>
              <Map color={color} size={24} />
            </View>
          ) : <Map color={color} size={20} />,
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: 'Discover',
          tabBarIcon: ({ color, focused }) => android ? (
            <View style={[styles.materialIndicator, focused && styles.materialIndicatorActive]}>
              <Search color={color} size={24} />
            </View>
          ) : <Search color={color} size={20} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, focused }) => android ? (
            <View style={[styles.materialIndicator, focused && styles.materialIndicatorActive]}>
              <User color={color} size={24} />
            </View>
          ) : <User color={color} size={20} />,
        }}
      />
    </Tabs>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  materialRail: { alignSelf: 'stretch', flexShrink: 0, backgroundColor: theme.surface },
  railActionSlot: { height: 72, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  railScroll: { flex: 1, minHeight: 0 },
  railDestinations: { paddingHorizontal: 4, paddingBottom: 4, gap: 2 },
  railDestination: { minHeight: 64, alignSelf: 'stretch', borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, paddingHorizontal: 2, gap: 4 },
  railLabel: { fontSize: 12, fontWeight: '500', textAlign: 'center', flexShrink: 1 },
  materialIndicator: { width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  materialIndicatorActive: { backgroundColor: theme.primaryContainer },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.background,
    padding: 16,
  },
  errorTitle: {
    color: theme.text,
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  errorText: {
    color: theme.secondaryText,
    lineHeight: 20,
    marginBottom: 16,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: theme.primary,
    borderRadius: theme.controlRadius,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  retryText: {
    color: theme.onPrimary,
    fontWeight: '800',
  },
});
