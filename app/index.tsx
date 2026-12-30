import { JourneyWordmark } from '@/src/components/JourneyWordmark';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useAdaptiveScreen } from '@/src/components/useAdaptiveScreen';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppTouchable as TouchableOpacity } from '@/src/components/AppTouchable';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { Stamp, MapPinned, Sparkles, UsersRound } from 'lucide-react-native';
import { AppDestination, resolveAppDestination, shouldRouteErrorToAuth } from '@/src/lib/sessionRouting';

export default function IndexRoute() {
  const { theme, styles } = useThemedStyles(makeStyles);
  const adaptive = useAdaptiveScreen('standalone', 820);
  const router = useRouter();
  const [destination, setDestination] = useState<AppDestination | null>(null);
  const [routeError, setRouteError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    let mounted = true;

    const resolve = async () => {
      setRouteError(false);
      try {
        const nextDestination = await resolveAppDestination();
        if (mounted) {
          setDestination(nextDestination);
        }
      } catch {
        const shouldUseAuth = await shouldRouteErrorToAuth();
        if (!mounted) return;

        if (shouldUseAuth) {
          setDestination('/auth');
          return;
        }

        setRouteError(true);
      }
    };

    void resolve();

    return () => {
      mounted = false;
    };
  }, [attempt]));

  if (routeError) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>Could not load your session</Text>
        <Text style={styles.errorText}>Your account is signed in, but Hoppin could not load the profile state.</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => {
            setDestination(null);
            setRouteError(false);
            setAttempt((current) => current + 1);
          }}
        >
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!destination) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.link} />
      </View>
    );
  }

  if (destination === '/auth') {
    return (
      <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={styles.guestScreen} contentContainerStyle={[styles.guestContent, adaptive.contentStyle]} onLayout={adaptive.onLayout}>
        <View style={styles.guestHero}>
          <JourneyWordmark width={Math.max(100,Math.min(adaptive.availableWidth - 48, 300))}/>
          {Platform.OS === "web" ? <Image source={require("@/assets/editorial/city-walk.jpg")} style={{width:"100%",height:adaptive.twoPane?300:180,borderRadius:18}} accessibilityLabel="Illustrative city street at golden hour"/> : null}
          <Text accessibilityRole="header" style={styles.guestTitle}>Taste the world. One stamp at a time.</Text>
          <Text style={styles.guestSubtitle}>
            Discover memorable places, collect passport stamps, and build trails worth sharing.
          </Text>
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.primaryAction}
              onPress={() => router.push({ pathname: '/auth', params: { returnTo: '/checkin', mode: 'signUp' } })}
            >
              <Text style={styles.primaryActionText}>Start stamping</Text>

            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryAction} onPress={() => router.push('/auth')}>
              <Text style={styles.secondaryActionText}>Sign in</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.emptyPassport}>
          <View style={styles.passportTop}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.passportLabel}>Your first stamp</Text>
              <Text style={styles.passportTitle}>Your first memory awaits</Text>
            </View>
            <View style={styles.zeroBadge}>
              <Text style={styles.zeroBadgeText}>0</Text>
            </View>
          </View>
          <View style={styles.routeLine}>
            <View style={[styles.routeDot, styles.routeDotStart]} />
            <View style={styles.routeSegment} />
            <View style={styles.routeDot} />
            <View style={styles.routeSegment} />
            <View style={[styles.routeDot, styles.routeDotEnd]} />
          </View>
          <View style={styles.emptyMetaRow}>
            <Text style={styles.emptyMeta}>Taste</Text>
            <Text style={styles.emptyMeta}>Place</Text>
            <Text style={styles.emptyMeta}>Memory</Text>
          </View>
        </View>

        <View style={styles.featureGrid}>
          <View style={styles.featureCard}>
            <Stamp color={theme.accent} size={22} />
            <Text style={styles.featureTitle}>Stamp the experience</Text>
            <Text style={styles.featureText}>Save a flavor, a place, and a memory.</Text>
          </View>
          <View style={styles.featureCard}>
            <MapPinned color={theme.primary} size={22} />
            <Text style={styles.featureTitle}>Build the map</Text>
            <Text style={styles.featureText}>Turn venues and cities into a passport that grows trip by trip.</Text>
          </View>
          <View style={styles.featureCard}>
            <UsersRound color={theme.link} size={22} />
            <Text style={styles.featureTitle}>Follow the trail</Text>
            <Text style={styles.featureText}>Find creators and friends whose stamps make the next stop easier to choose.</Text>
          </View>
        </View>
      </ScrollView>
    );
  }

  return <Redirect href={destination} />;
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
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
    borderRadius: theme.radius,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  retryText: {
    color: theme.onPrimary,
    fontWeight: '800',
  },
  guestScreen: {
    flex: 1,
    backgroundColor: theme.background,
  },
  guestContent: {
    alignSelf: 'center',
    gap: 16,
    maxWidth: 980,
    padding: 16,
    paddingBottom: 32,
    paddingTop: 48,
    width: '100%',
  },
  guestHero: {
    gap: 12,
  },
  kickerRow: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  kicker: {
    color: theme.accent,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  guestTitle: {
    color: theme.text,
    fontSize: theme.platform === "web" ? 48 : 38,
    fontWeight: theme.platform === "web" ? "400" : theme.heavyWeight,
    lineHeight: theme.platform === "web" ? 54 : 44,
    ...(theme.platform === "web" ? {fontFamily:"Georgia",letterSpacing:-1.4} : {}),
  },
  guestSubtitle: {
    color: theme.secondaryText,
    fontSize: 16,
    lineHeight: 24,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  primaryAction: {
    alignItems: 'center',
    backgroundColor: theme.primary,
    borderRadius: theme.radius,
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  primaryActionText: {
    color: theme.onPrimary,
    fontWeight: theme.heavyWeight,
  },
  secondaryAction: {
    alignItems: 'center',
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
  },
  secondaryActionText: {
    color: theme.text,
    fontWeight: '800',
  },
  emptyPassport: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: 1,
    padding: 16,
  },
  passportTop: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  passportLabel: {
    color: theme.link,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  passportTitle: {
    color: theme.text,
    fontSize: 26,
    fontWeight: theme.heavyWeight,
    marginTop: 4,
  },
  zeroBadge: {
    flexShrink: 0,
    alignItems: 'center',
    backgroundColor: theme.linkContainer,
    borderColor: theme.borderStrong,
    borderRadius: theme.radius,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  zeroBadgeText: {
    color: theme.link,
    fontSize: 20,
    fontWeight: theme.heavyWeight,
  },
  routeLine: {
    alignItems: 'center',
    flexDirection: 'row',
    marginVertical: 18,
  },
  routeDot: {
    backgroundColor: theme.primary,
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: 3,
    height: 16,
    width: 16,
  },
  routeDotStart: {
    backgroundColor: theme.accentContainer,
  },
  routeDotEnd: {
    backgroundColor: theme.primary,
  },
  routeSegment: {
    backgroundColor: theme.surfaceMuted,
    flex: 1,
    height: 3,
  },
  emptyMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  emptyMeta: {
    backgroundColor: theme.linkContainer,
    borderRadius: 999,
    color: theme.secondaryText,
    fontSize: 12,
    fontWeight: '800',
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  featureGrid: {
    gap: 10,
  },
  featureCard: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: 1,
    gap: 8,
    minHeight: 132,
    padding: 14,
  },
  featureTitle: {
    color: theme.text,
    fontSize: 16,
    fontWeight: theme.heavyWeight,
  },
  featureText: {
    color: theme.secondaryText,
    lineHeight: 20,
  },
});
