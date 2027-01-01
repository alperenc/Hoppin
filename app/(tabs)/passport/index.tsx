import { TrailCover } from '@/src/components/EditorialCover';
import { IosCreateAction, useIosCreatePlacement } from '@/src/components/IosCreateAction';
import { MaterialAddFab } from '@/src/components/MaterialAddFab';
import { addActionIcons } from '@/src/components/addActionIcons';
import { countLabel } from '@/src/lib/countLabel';
import { ExperienceBadge } from '@/src/components/ExperienceBadge';
import { HeaderAddAction } from '@/src/components/StampAction';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAdaptiveScreen } from '@/src/components/useAdaptiveScreen';
import { useWebHeader } from '@/src/components/useWebHeader';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppTouchable as TouchableOpacity, AppControl } from '@/src/components/AppTouchable';
import { Link, Stack, useFocusEffect, useRouter } from 'expo-router';
import { Map as MapIcon } from 'lucide-react-native';
import { TrailDetailPanel } from '@/src/components/TrailDetailPanel';
import { PassportMapPanel } from '@/src/components/PassportMapPanel';
import { useWebPullToRefresh } from '@/src/components/useWebPullToRefresh';
import { CityVisit, CityVisitor, CityStamp, PassportSummary, Profile, Trail } from '@/src/types/hoppin';
import {
  checkinVisibilityLabel,
  createTrailFromCityVisit,
  getCurrentProfile,
  getPassportSummary,
  listCityTrips,
  listMyTrails,
  listPassportStamps,
  listPublicCityVisitors,
} from '@/src/lib/hoppin';

const ALL_COUNTRIES = 'All';

const dateOptions: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
};

const asSafeDate = (value: string): string => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleDateString(undefined, dateOptions);
};

const visitRangeLabel = (visit: CityVisit): string => {
  if (visit.firstVisitedAt === visit.lastVisitedAt) {
    return asSafeDate(visit.lastVisitedAt);
  }
  return `${asSafeDate(visit.firstVisitedAt)} → ${asSafeDate(visit.lastVisitedAt)}`;
};

const cityKey = (city: string, country: string) => `${city.toLowerCase()}-${country.toLowerCase()}`;

export default function Passport() {
  const { theme, styles } = useThemedStyles(makeStyles);
  const adaptive = useAdaptiveScreen('tab', Platform.OS === 'web' ? 1200 : 1100);
  const iosPlacement = useIosCreatePlacement();
  const webHeader = useWebHeader();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isMountedRef = useRef(false);
  const hasLoadedRef = useRef(false);
  const [embeddedActive, setEmbeddedActive] = useState(false);
  const draftState = useRef({dirty:false,busy:false});
  const onDraftState = useCallback((dirty: boolean, busy: boolean) => { draftState.current = {dirty,busy}; }, []);
  useEffect(() => { if (adaptive.twoPane) setEmbeddedActive(true); }, [adaptive.twoPane]);
  const [me, setMe] = useState<Profile | null>(null);
  const [summary, setSummary] = useState<PassportSummary | null>(null);
  const [stamps, setStamps] = useState<CityStamp[]>([]);
  const [trips, setTrips] = useState<CityVisit[]>([]);
  const [selectedTrailId, setSelectedTrailId] = useState<string>();
  const [savedTrails, setSavedTrails] = useState<Trail[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [selectedCountry, setSelectedCountry] = useState<string>(ALL_COUNTRIES);
  const [selectedVisit, setSelectedVisit] = useState<CityVisit | null>(null);
  const [visitors, setVisitors] = useState<CityVisitor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingVisitors, setIsLoadingVisitors] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();

  const loadPassport = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    if (mode === 'refresh') {
      setIsRefreshing(true);
    } else if (!hasLoadedRef.current) {
      setIsLoading(true);
    }
    setErrorMessage(undefined);

    try {
      const currentProfile = await getCurrentProfile();
      const [passportSummary, passportStamps, cityTrips, explicitTrails] = await Promise.all([
        getPassportSummary(currentProfile.id),
        listPassportStamps(currentProfile.id),
        listCityTrips(currentProfile.id),
        listMyTrails(currentProfile.id),
      ]);

      if (!isMountedRef.current) {
        return;
      }

      const discoveredCountries = Array.from(new Set(cityTrips.map((trip) => trip.country))).sort();

      setMe(currentProfile);
      setSummary(passportSummary);
      setStamps(passportStamps);
      setTrips(cityTrips);
      setSavedTrails(explicitTrails);
      hasLoadedRef.current = true;
      setCountries(discoveredCountries);

      const nextSelection = cityTrips[0] ?? null;
      setSelectedCountry((previous) => {
        if (previous !== ALL_COUNTRIES && discoveredCountries.includes(previous)) {
          return previous;
        }
        return ALL_COUNTRIES;
      });
      setSelectedVisit((previous) => {
        if (!cityTrips.length) {
          return null;
        }

        if (previous && cityTrips.some((trip) => trip.city === previous.city && trip.country === previous.country)) {
          return previous;
        }

        return nextSelection;
      });
    } catch {
      if (isMountedRef.current) {
        setErrorMessage('Could not load passport data.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      isMountedRef.current = true;
      void loadPassport();

      return () => {
        isMountedRef.current = false;
      };
    }, [loadPassport])
  );

  const refreshPassport = useCallback(() => {
    void loadPassport('refresh');
  }, [loadPassport]);
  const { refreshControl, webPullHandlers, webRefreshIndicator } = useWebPullToRefresh({
    onRefresh: refreshPassport,
    refreshing: isRefreshing,
    tintColor: theme.link,
  });

  const filteredTrips = useMemo<CityVisit[]>(() => {
    if (selectedCountry === ALL_COUNTRIES) {
      return trips;
    }
    return trips.filter((trip) => trip.country === selectedCountry);
  }, [selectedCountry, trips]);

  useEffect(() => {
    let mounted = true;

    if (!filteredTrips.length) {
      setSelectedVisit(null);
      setVisitors([]);
      setIsLoadingVisitors(false);
      return;
    }

    const effectiveSelection =
      selectedVisit && filteredTrips.some((trip) => trip.city === selectedVisit.city && trip.country === selectedVisit.country)
        ? selectedVisit
        : filteredTrips[0];

    setSelectedVisit((current) => {
      if (current && filteredTrips.some((trip) => trip.city === current.city && trip.country === current.country)) {
        return current;
      }
      return filteredTrips[0]!;
    });

    if (!me) {
      return;
    }

    setIsLoadingVisitors(true);

    const refreshVisitors = async () => {
      if (!effectiveSelection) {
        setVisitors([]);
        setIsLoadingVisitors(false);
        return;
      }

      const peerVisitors = await listPublicCityVisitors(effectiveSelection.city, effectiveSelection.country, me.id);
      if (!mounted) {
        return;
      }
      setVisitors(peerVisitors);
      setIsLoadingVisitors(false);
    };

    void refreshVisitors();

    return () => {
      mounted = false;
    };
  }, [filteredTrips, me, selectedCountry, selectedVisit]);

  const cityMapByKey = useMemo(() => {
    const index = new Map<string, CityVisit>();
    for (const trip of trips) {
      index.set(cityKey(trip.city, trip.country), trip);
    }
    return index;
  }, [trips]);

  const mapReadyStamps = useMemo<CityStamp[]>(() => {
    return stamps.filter((stamp) => Number.isFinite(stamp.lat) && Number.isFinite(stamp.lng));
  }, [stamps]);

  const visibleMapStamps = useMemo<CityStamp[]>(() => {
    if (selectedCountry === ALL_COUNTRIES) {
      return mapReadyStamps;
    }
    return mapReadyStamps.filter((stamp) => stamp.country === selectedCountry);
  }, [mapReadyStamps, selectedCountry]);

  const confirmSelectionChange = (action: () => void) => {
    if (draftState.current.busy) return;
    if (!draftState.current.dirty) { action(); return; }
    if (Platform.OS === 'web') { if (window.confirm('Discard unsaved trail edits?')) action(); return; }
    Alert.alert('Discard trail edits?', 'Your unsaved changes will be lost.', [
      {text:'Keep editing',style:'cancel'},
      {text:'Discard',style:'destructive',onPress:action},
    ], {cancelable:true});
  };

  const onTrailChanged = useCallback((updated: Trail) => {
    setSavedTrails(current => current.map(item => item.id === updated.id ? updated : item));
  }, []);
  const onTrailDeleted = useCallback((deletedId: string) => {
    setSavedTrails(current => current.filter(item => item.id !== deletedId));
    setSelectedTrailId(undefined);
    onDraftState(false,false);
    setEmbeddedActive(false);
  }, []);
  const closeEmbedded = () => confirmSelectionChange(() => { setEmbeddedActive(false); onDraftState(false,false); });

  const saveSuggestedTrail = async (trip: CityVisit) => {
    if (!me) return;
    try {
      const trail = await createTrailFromCityVisit(me.id, trip.city, trip.country);
      setSavedTrails((current) => [trail, ...current.filter((savedTrail) => savedTrail.id !== trail.id)]);
      if (adaptive.twoPane) { setSelectedTrailId(trail.id); setEmbeddedActive(true); } else router.push(`/trail/${trail.id}`);
    } catch {
      Alert.alert('Trail not saved', 'Could not save this passport suggestion as a trail.');
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={theme.link} />
      </View>
    );
  }

  if (errorMessage && !summary && trips.length === 0 && stamps.length === 0) {
    return (
      <View style={styles.loadingWrap}>
        <Text style={styles.errorText}>{errorMessage}</Text>
        <Text style={styles.subtitle}>Try again from the check-in screen after adding data.</Text>
      </View>
    );
  }

  const selectedTrail = savedTrails.find(trail => trail.id === selectedTrailId) ?? savedTrails[0];
  const trailList = savedTrails.map(trail => <TouchableOpacity key={trail.id} accessibilityState={{selected: adaptive.twoPane && selectedTrail?.id === trail.id}} style={[styles.savedTrailCard, adaptive.twoPane && selectedTrail?.id === trail.id && styles.selectedTrail]} onPress={() => { if (adaptive.twoPane) { if (selectedTrail?.id !== trail.id) confirmSelectionChange(() => { setSelectedTrailId(trail.id); setEmbeddedActive(true); }); } else router.push(`/trail/${trail.id}`); }}>
        {Platform.OS === "web" ? <TrailCover trail={trail} style={{height:148,marginBottom:10}}/> : null}
        <ExperienceBadge category={trail.category} compact />
        <View style={styles.timelineHeader}><Text style={styles.timelineCity}>{trail.title}</Text><Text style={styles.timelineCount}>{countLabel(trail.itemCount, 'stop')}</Text></View>
        <Text style={styles.timelineMeta}>{checkinVisibilityLabel(trail.privacy)} · {asSafeDate(trail.updatedAt)}</Text>
      </TouchableOpacity>);
  const nativeToolbar = Platform.OS === "ios";
  const androidCompactFab = Platform.OS === "android" && !adaptive.rail;
  // Use the native UIKit navigation toolbar so the OS can relocate the
  // action into the Duo side controls. A bottom toolbar in the current
  // Expo native-tab stack does not render on Duo; never hide the action.
  const hero = (
    <View style={styles.screenHeader} testID="trails-screen-header">
      {!nativeToolbar ? <View style={styles.heroRow}>
        <Text accessibilityRole="header" style={styles.title}>{Platform.OS === "web" ? "Trails worth taking" : "Trails"}</Text>
        {Platform.OS === "web" && !webHeader ? <HeaderAddAction kind="trail" testID="new-trail-action" label="New trail" accessibilityLabel="Create trail"
          iconOnly={Platform.OS === "web"} onPress={() => router.push('/trail/new')} /> : null}
      </View> : null}
      <Text style={styles.subtitle}>{Platform.OS === "web" ? "Keep the routes you love, dream up the ones to come." : "Your favorite routes and future adventures."}</Text>
      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
    </View>
  );
  const list = (<>
<View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Your trails</Text>
            <Text style={styles.sectionMeta}>{savedTrails.length} saved</Text>
          </View>
          <View style={styles.card}>{savedTrails.length ? trailList : <View style={styles.emptyTrailState}><Text style={styles.emptyTrailTitle}>Start a new trail</Text><Text style={styles.emptyText}>Bring together favorite experiences and places to visit next.</Text>{!webHeader ? <Link href="/trail/new" asChild><AppControl style={styles.emptyTrailAction} testID="trails-empty-create-trail"><Text style={styles.emptyTrailActionText}>Create trail</Text></AppControl></Link> : null}</View>}</View>
  </>);
  const places = (<>
<Text accessibilityRole="header" style={styles.sectionTitle}>Your places</Text>
      <View style={[styles.card, styles.mapCard]}>
        <PassportMapPanel cityMapByKey={cityMapByKey} selectedVisit={selectedVisit} storageScopeId={me?.id ?? 'anonymous'} stamps={visibleMapStamps} onSelectVisit={setSelectedVisit} />
      </View>

      <Text accessibilityRole="header" style={styles.sectionTitle}>Country filters</Text>
      <ScrollView
        showsVerticalScrollIndicator={false}
        horizontal
        contentContainerStyle={styles.chipRow}
        showsHorizontalScrollIndicator={false}
      >
        <AppControl
          key={ALL_COUNTRIES}
          testID="country-filter-all"
          accessibilityState={{selected:selectedCountry === ALL_COUNTRIES}}
          style={[styles.chip, selectedCountry === ALL_COUNTRIES ? styles.chipActive : styles.chipIdle]}
          onPress={() => {
            setSelectedCountry(ALL_COUNTRIES);
          }}
        >
          <Text style={selectedCountry === ALL_COUNTRIES ? styles.chipTextActive : styles.chipTextIdle}>{ALL_COUNTRIES}</Text>
        </AppControl>
        {countries.map((country) => {
          const active = selectedCountry === country;
          return (
            <AppControl
              key={country}
              accessibilityState={{selected:active}}
              style={[styles.chip, active ? styles.chipActive : styles.chipIdle]}
              onPress={() => {
                setSelectedCountry(country);
              }}
            >
              <Text style={active ? styles.chipTextActive : styles.chipTextIdle}>{country}</Text>
            </AppControl>
          );
        })}
      </ScrollView>

      <View style={styles.adaptivePanes}>
        <View>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Suggested from your passport</Text>
          <View style={styles.card}>
            {!filteredTrips.length ? (
              <Text style={styles.emptyText}>No passport suggestions in this view yet.</Text>
            ) : (
              filteredTrips.map((trip) => {
                const selected = selectedVisit?.city === trip.city && selectedVisit?.country === trip.country;
                return (
                  <View key={cityKey(trip.city, trip.country)} style={[styles.timelineCard, selected && styles.timelineCardActive]}>
                    <TouchableOpacity accessibilityState={{selected}} onPress={() => setSelectedVisit(trip)}>
                    <View style={styles.timelineHeader}>
                      <Text style={styles.timelineCity}>{trip.city}</Text>
                      <Text style={styles.timelineCount}>{countLabel(trip.checkinCount, 'check-in')}</Text>
                    </View>
                    <Text style={styles.timelineMeta}>{trip.country}</Text>
                    <Text style={styles.timelineMeta}>{visitRangeLabel(trip)}</Text>
                    </TouchableOpacity>
                    <AppControl style={styles.saveTrailButton} onPress={() => confirmSelectionChange(() => { void saveSuggestedTrail(trip); })}>
                      <Text style={styles.saveTrailButtonText}>Save as trail</Text>
                    </AppControl>
                  </View>
                );
              })
            )}
          </View>
        </View>
        <View>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Who stamped this stop</Text>
          <View style={styles.card}>
            {!selectedVisit ? (
              <Text style={styles.emptyText}>Pick a trail stop or marker to see social overlap.</Text>
            ) : (
              <>
                <Text style={styles.visitorHeader}>
                  {selectedVisit.city}, {selectedVisit.country}
                </Text>
                {isLoadingVisitors ? (
                  <ActivityIndicator size="small" color={theme.link} />
                ) : visitors.length === 0 ? (
                  <Text style={styles.emptyText}>No other public check-ins in this city.</Text>
                ) : (
                  <View style={styles.visitorList}>
                    {visitors.map((visitor) => (
                      <Link href={`/user/${visitor.username}`} key={visitor.profileId} asChild>
                        <TouchableOpacity style={styles.visitorItem}>
                          <Text style={styles.visitorName}>{visitor.displayName}</Text>
                          <Text style={styles.visitorHandle}>@{visitor.username}</Text>
                        </TouchableOpacity>
                      </Link>
                    ))}
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      </View>
  </>);
  const wide = adaptive.twoPane;
  const detailVisible = Boolean(selectedTrail && (wide || embeddedActive));
  const hideList = !wide && detailVisible;
  const screenHeader = <>
    {nativeToolbar ? <Stack.Screen options={{headerShown: !hideList, title: "Trails", headerLargeTitleEnabled: !wide, headerBackVisible: false}} /> : null}
    {nativeToolbar && !hideList && iosPlacement.sideControls ? <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button icon={addActionIcons.trail} iconRenderingMode="template" tintColor={theme.text} accessibilityLabel="Create trail" separateBackground onPress={() => router.push('/trail/new')}>Create trail</Stack.Toolbar.Button>
    </Stack.Toolbar> : null}
  </>;
  const creationAction = <>
    {iosPlacement.floating && !hideList ? <IosCreateAction kind="trail" onPress={() => router.push('/trail/new')} /> : null}
    {androidCompactFab && !hideList ? <MaterialAddFab kind="trail" onPress={() => router.push('/trail/new')} style={styles.materialFabPosition} /> : null}
  </>;

  // The compact native stack must own a single full-screen scrolling view.
  // Nesting it in the split pane shell leaves UIKit's large title floating
  // over scrolled content, instead of collapsing into the navigation bar.
  if (!wide && !hideList) {
    return <>
      {screenHeader}
        <ScrollView
          showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic"
          style={[styles.listColumn, {backgroundColor:theme.background}]} onLayout={adaptive.onLayout}
          contentContainerStyle={[styles.content, adaptive.contentStyle, (androidCompactFab || iosPlacement.floating) && {paddingBottom:100}]}
          refreshControl={refreshControl} {...webPullHandlers}>
          {webRefreshIndicator}
          {hero}
          {list}
          {places}
        </ScrollView>
        {creationAction}
    </>;
  }
  return (
    <>
    {screenHeader}
    <View style={styles.container} onLayout={adaptive.onLayout}>
      <View style={[styles.screenShell, adaptive.contentStyle, (wide || hideList) && {paddingTop:Math.max(16,insets.top+8),paddingBottom:Math.max(16,insets.bottom+8)}, !wide && !hideList && {paddingTop:0,paddingBottom:0,paddingLeft:0,paddingRight:0}]}>
        {wide ? hero : null}
        <View style={[styles.splitShell, wide && styles.splitWide]}>
        <ScrollView
          showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior={wide ? "never" : "automatic"}
          style={[styles.listColumn, wide && styles.listColumnWide, hideList && styles.hidden]}
          contentContainerStyle={wide ? styles.listColumnContent : [styles.content, adaptive.contentStyle, (androidCompactFab || iosPlacement.floating) && {paddingBottom:100}]}
          refreshControl={refreshControl} {...webPullHandlers}
        >
          {webRefreshIndicator}
          {!wide ? hero : null}
          {list}
          {places}
        </ScrollView>
        {detailVisible && selectedTrail ? (
          <View style={[styles.fullDetail, wide && styles.fullDetailWide]}>
            <TrailDetailPanel key={selectedTrail.id} trailId={selectedTrail.id} embedded compactDetail={!wide}
              onTrailChanged={onTrailChanged} onTrailDeleted={onTrailDeleted} onDraftState={onDraftState} onClose={closeEmbedded}/>
          </View>
        ) : wide ? <View style={[styles.fullDetail, styles.fullDetailWide, styles.placeholderDetail]}>
          <Text style={styles.detailTitle}>Choose a trail</Text>
          <Text style={styles.emptyText}>Select a trail to view its stops, details and editing options.</Text>
        </View> : null}
        </View>
      </View>
      {creationAction}
    </View>
    </>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  materialFabPosition: {position:"absolute",right:16,bottom:16,zIndex:2},
  screenShell: {flex:1,width:"100%",minHeight:0},
  splitShell: {flex:1,width:"100%",minHeight:0},
  splitWide: {flexDirection:"row",gap:theme.platform === "web" ? 42 : 16},
  listColumn: {flex:1,minWidth:0},
  listColumnWide: {flexBasis:0,flexGrow:0.42,flexShrink:1},
  listColumnContent: {paddingBottom:16,gap:12},
  fullDetail: {flex:1,minWidth:0,backgroundColor:theme.background},
  fullDetailWide: {flexBasis:0,flexGrow:0.58,flexShrink:1,backgroundColor:theme.platform === "web" ? theme.background : theme.surface,borderRadius:theme.radius,borderColor:theme.border,borderWidth:theme.platform === "web" ? 0 : 1,overflow:"hidden"},
  hidden: {display:"none"},
  placeholderDetail: {padding:24,justifyContent:"center",alignItems:"center",gap:12},
  selectedTrail: { backgroundColor: theme.primaryContainer, borderColor: theme.primary },
  trailPreview: { padding: 18, borderRadius: theme.radius, backgroundColor: theme.surface, gap: 12 },
  detailTitle: { color: theme.text, fontSize: 29, fontWeight: theme.titleWeight },
  stopRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
  stopNumber: { fontSize: 16, color: theme.onPrimaryContainer, backgroundColor: theme.primaryContainer, borderRadius: 16, padding: 10, fontWeight: "600", overflow: "hidden" },
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  content: {
    padding: 16,
    paddingTop: 48,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.background,
    padding: 16,
  },
  kickerRow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: theme.surface,
    marginBottom: 12,
  },
  kicker: {
    color: theme.accent,
    fontWeight: theme.heavyWeight,
    fontSize: 12,
    textTransform: 'uppercase',
  },
  title: {
    flex: 1, minWidth: 0,
    color: theme.text,
    fontSize: theme.platform === "web" ? 44 : 32,
    lineHeight: theme.platform === "web" ? 52 : 38,
    fontWeight: theme.platform === "web" ? "400" : theme.heavyWeight,
    ...(theme.platform === "web" ? {fontFamily:"Georgia",letterSpacing:-1} : {}),
  },
  subtitle: {
    color: theme.secondaryText,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
  },
  adaptivePanes: { gap: 12 },
  adaptivePanesWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  mapPane: { flex: 1.15, minWidth: 0 },
  detailPane: { flex: 1, minWidth: 0 },
  screenHeader: {paddingBottom: 12},
  heroRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    marginBottom: 12,
  },
  metricCard: {
    flex: 1,
    borderRadius: theme.radius,
    backgroundColor: theme.surfaceRaised,
    padding: 12,
    alignItems: 'center',
  },
  metricValue: {
    color: theme.text,
    fontWeight: '700',
    fontSize: 18,
  },
  metricLabel: {
    marginTop: 4,
    color: theme.secondaryText,
  },
  sectionTitle: {
    color: theme.text,
    marginTop: 16,
    marginBottom: 8,
    fontWeight: theme.platform === 'web' ? '400' : '700',
    fontSize: theme.platform === 'web' ? 27 : 18,
    ...(theme.platform === 'web' ? {fontFamily:'Georgia'} : {}),
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 8,
  },
  sectionMeta: {
    color: theme.secondaryText,
  },
  chipRow: {
    gap: 8,
    paddingBottom: 8,
    minHeight: Platform.OS === 'android' ? 56 : 52,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: theme.primaryContainer,
    borderColor: theme.primary,
  },
  chipIdle: {
    backgroundColor: theme.surfaceRaised,
    borderColor: theme.border,
  },
  chipTextActive: {
    color: theme.onPrimaryContainer,
    fontWeight: '700',
  },
  chipTextIdle: {
    color: theme.text,
  },
  card: {
    backgroundColor: theme.platform === "web" ? theme.background : theme.surfaceRaised,
    borderRadius: theme.radius,
    padding: theme.platform === "web" ? 0 : 12,
    gap: 8,
  },
  mapCard: {
    padding: 6,
  },
  timelineCard: {
    borderRadius: theme.radius,
    backgroundColor: theme.surface,
    padding: 12,
    marginBottom: 8,
  },
  savedTrailCard: {
    borderRadius: theme.radius,
    backgroundColor: theme.platform === "web" ? theme.background : theme.surface,
    padding: theme.platform === "web" ? 10 : 12,
    marginBottom: 8,
  },
  timelineCardActive: {
    borderWidth: 1,
    borderColor: theme.borderStrong,
    backgroundColor: theme.linkContainer,
  },
  timelineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timelineCity: {
    color: theme.text,
    fontWeight: '700',
    fontSize: 16,
  },
  timelineCount: {
    color: theme.secondaryText,
    fontSize: 12,
  },
  timelineMeta: {
    marginTop: 4,
    color: theme.secondaryText,
    fontSize: 13,
  },
  saveTrailButton: {
    alignSelf: 'flex-start',
    marginTop: 10,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  saveTrailButtonText: {
    color: theme.link,
    fontWeight: theme.heavyWeight,
    fontSize: 12,
  },
  emptyTrailState: {
    alignItems: 'center',
    padding: 8,
  },
  emptyTrailTitle: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
    fontSize: 16,
  },
  emptyTrailAction: {
    marginTop: 4,
    borderRadius: theme.radius,
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  emptyTrailActionText: {
    color: theme.onPrimary,
    fontWeight: theme.heavyWeight,
  },
  emptyText: {
    color: theme.secondaryText,
    textAlign: 'center',
    marginVertical: 12,
  },
  visitorHeader: {
    color: theme.text,
    fontWeight: '700',
    marginBottom: 4,
  },
  visitorList: {
    gap: 8,
  },
  visitorItem: {
    backgroundColor: theme.surface,
    borderRadius: theme.radius,
    padding: 10,
  },
  visitorName: {
    color: theme.text,
    fontWeight: '700',
  },
  visitorHandle: {
    color: theme.secondaryText,
    marginTop: 2,
  },
  errorText: {
    color: theme.danger,
    marginBottom: 10,
    textAlign: 'center',
  },
});
