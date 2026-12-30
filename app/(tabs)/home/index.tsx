import { EditorialCover, TrailCover } from '@/src/components/EditorialCover';
import { IosCreateAction, useIosCreatePlacement } from '@/src/components/IosCreateAction';
import { MaterialAddFab } from '@/src/components/MaterialAddFab';
import { addActionIcons } from '@/src/components/addActionIcons';
import { countLabel } from '@/src/lib/countLabel';
import { CategoryPicker, type CategoryFilter } from '@/src/components/CategoryPicker';
import { ExperienceBadge } from '@/src/components/ExperienceBadge';
import { StampAction } from '@/src/components/StampAction';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useAdaptiveScreen } from '@/src/components/useAdaptiveScreen';
import { useWebHeader } from '@/src/components/useWebHeader';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, Image as RNImage, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppTouchable as TouchableOpacity } from '@/src/components/AppTouchable';
import { Link, Stack, useFocusEffect, useRouter } from 'expo-router';
import { Beer, Map as MapIcon, MapPin, Plus, Sparkles, Star } from 'lucide-react-native';
import { PassportMapPanel } from '@/src/components/PassportMapPanel';
import { useWebPullToRefresh } from '@/src/components/useWebPullToRefresh';
import {
  checkinVisibilityLabel,
  createTrailFromCityVisit,
  getCurrentProfile,
  getPassportSummary,
  listCityTrips,
  listForYouFeed,
  listMyTrails,
  listPassportStamps,
} from '@/src/lib/hoppin';
import { CityStamp, CityVisit, FollowFeedItem, PassportSummary, Profile, Trail } from '@/src/types/hoppin';

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
});

function formatStyle(style: string): string {
  if (style === 'ipa') return 'IPA';
  return style.slice(0, 1).toUpperCase() + style.slice(1);
}

function formatDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return dateFormatter.format(parsed);
}

function locationLabel(item: FollowFeedItem): string {
  const { checkin } = item;
  if (checkin.scope === 'venue' && checkin.venue) {
    return `${checkin.venue.name} - ${checkin.venue.city}`;
  }
  if (checkin.city) {
    return `${checkin.city.city}, ${checkin.city.country}`;
  }
  return 'Passport stamp';
}

const cityKey = (city: string, country: string) => `${city.toLowerCase()}-${country.toLowerCase()}`;

function reasonLabel(item: FollowFeedItem, me?: Profile | null): string {
  if (item.checkin.profileId === me?.id) return 'Your latest stamp';
  return 'Saved stamp';
}

function ratingLabel(rating?: number): string {
  if (!rating) return 'Unrated';
  return `${rating}/5`;
}

function stampCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'stamp' : 'stamps'}`;
}

function sortOwnLatestFeed(items: FollowFeedItem[], profileId: string): FollowFeedItem[] {
  return items
    .filter((item) => item.checkin.profileId === profileId)
    .sort((a, b) => b.checkin.checkedAt.localeCompare(a.checkin.checkedAt));
}

type LeadRecommendation =
  | {
      kind: 'trail';
      trail: Trail;
    }
  | {
      kind: 'suggestion';
      trip: CityVisit;
    }
  | {
      kind: 'stamp';
      item: FollowFeedItem;
    };

export default function Home() {
  const { theme, styles } = useThemedStyles(makeStyles);
  const adaptive = useAdaptiveScreen('tab', Platform.OS === 'web' ? 1200 : 960);
  const iosPlacement = useIosCreatePlacement();
  const webHeader = useWebHeader();
  const router = useRouter();
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [feed, setFeed] = useState<FollowFeedItem[]>([]);
  const [categoryMap, setCategoryMap] = useState<{category: CategoryFilter; stamps: CityStamp[]; trips: CityVisit[]} | null>(null);
  const [categoryMapError, setCategoryMapError] = useState<CategoryFilter | null>(null);
  const [mapRetry, setMapRetry] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [me, setMe] = useState<Profile | null>(null);
  const [summary, setSummary] = useState<PassportSummary | null>(null);
  const [stamps, setStamps] = useState<CityStamp[]>([]);
  const [trips, setTrips] = useState<CityVisit[]>([]);
  const [savedTrails, setSavedTrails] = useState<Trail[]>([]);
  const [selectedVisit, setSelectedVisit] = useState<CityVisit | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>();

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    if (mode === 'refresh') {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      const profile = await getCurrentProfile();
      const [nextFeed, passportSummary, passportStamps, cityTrips, explicitTrails] = await Promise.all([
        listForYouFeed(profile.id),
        getPassportSummary(profile.id),
        listPassportStamps(profile.id),
        listCityTrips(profile.id),
        listMyTrails(profile.id),
      ]);
      setMe(profile);
      setFeed(sortOwnLatestFeed(nextFeed, profile.id));
      setSummary(passportSummary);
      setStamps(passportStamps);
      setTrips(cityTrips);
      setSavedTrails(explicitTrails);
      setSelectedVisit((current) => {
        if (current && cityTrips.some((trip) => trip.city === current.city && trip.country === current.country)) {
          return current;
        }
        return cityTrips[0] ?? null;
      });
      setErrorMessage(undefined);
    } catch {
      setErrorMessage('Could not refresh your passport.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const refresh = async () => {
        try {
          const profile = await getCurrentProfile();
          const [nextFeed, passportSummary, passportStamps, cityTrips, explicitTrails] = await Promise.all([
            listForYouFeed(profile.id),
            getPassportSummary(profile.id),
            listPassportStamps(profile.id),
            listCityTrips(profile.id),
            listMyTrails(profile.id),
          ]);
          if (!active) return;
          setMe(profile);
          setFeed(sortOwnLatestFeed(nextFeed, profile.id));
          setSummary(passportSummary);
          setStamps(passportStamps);
          setTrips(cityTrips);
          setSavedTrails(explicitTrails);
          setSelectedVisit((current) => {
            if (current && cityTrips.some((trip) => trip.city === current.city && trip.country === current.country)) {
              return current;
            }
            return cityTrips[0] ?? null;
          });
          setErrorMessage(undefined);
        } catch {
          if (active) {
            setErrorMessage('Could not refresh your passport.');
          }
        } finally {
          if (active) {
            setIsLoading(false);
            setIsRefreshing(false);
          }
        }
      };

      void refresh();

      return () => {
        active = false;
      };
    }, [])
  );

  useEffect(() => {
    if (category === 'all' || !me) { setCategoryMap(null); setCategoryMapError(null); return; }
    let active = true;
    setCategoryMapError(null);
    Promise.all([listPassportStamps(me.id, category), listCityTrips(me.id, category)])
      .then(([filteredStamps, filteredTrips]) => { if (active) setCategoryMap({ category, stamps: filteredStamps, trips: filteredTrips }); })
      .catch(() => { if (active) { setCategoryMap(null); setCategoryMapError(category); } });
    return () => { active = false; };
  }, [category, me?.id, summary?.checkinsCount, mapRetry]);
  const categoryMapPending = category !== 'all' && categoryMap?.category !== category;
  const visibleTrips = category === 'all' ? trips : categoryMap?.category === category ? categoryMap.trips : [];
  const visibleStamps = category === 'all' ? stamps : categoryMap?.category === category ? categoryMap.stamps : [];
  const cityMapByKey = useMemo(() => {
    const index = new Map<string, CityVisit>();
    for (const trip of visibleTrips) {
      index.set(cityKey(trip.city, trip.country), trip);
    }
    return index;
  }, [visibleTrips]);

  const mapReadyStamps = useMemo<CityStamp[]>(() => {
    return visibleStamps.filter((stamp) => Number.isFinite(stamp.lat) && Number.isFinite(stamp.lng));
  }, [visibleStamps]);

  const refreshFeed = useCallback(() => {
    void load('refresh');
  }, [load]);
  const { refreshControl, webPullHandlers, webRefreshIndicator } = useWebPullToRefresh({
    onRefresh: refreshFeed,
    refreshing: isRefreshing,
    tintColor: theme.onPrimaryContainer,
  });

  const visibleFeed = category === 'all' ? feed : feed.filter(item => item.checkin.experience.category === category);
  const visibleTrails = category === "all" ? savedTrails : savedTrails.filter(trail => trail.category === category || trail.category === "mixed" && trail.items.some(item => item.experience?.category === category));
  const leadItem = visibleFeed[0];
  const leadRecommendation = useMemo<LeadRecommendation | null>(() => {
    const savedTrail = savedTrails.find(trail => category === "all" || trail.category === category || trail.category === "mixed" && trail.items.some(item => item.experience?.category === category));
    if (savedTrail) {
      return { kind: 'trail', trail: savedTrail };
    }
    const trail = visibleTrips.find((trip) => trip.checkinCount > 1);
    if (trail) {
      return { kind: 'suggestion', trip: trail };
    }
    if (leadItem) {
      return { kind: 'stamp', item: leadItem };
    }
    return null;
  }, [leadItem, savedTrails, visibleTrips, category]);
  const suggestedTrails = useMemo(() => visibleTrips.slice(0, 3), [visibleTrips]);

  const saveSuggestedTrail = async (trip: CityVisit) => {
    if (!me) return;
    try {
      const trail = await createTrailFromCityVisit(me.id, trip.city, trip.country, category === "all" ? undefined : category);
      router.push(`/trail/${trail.id}`);
    } catch {
      Alert.alert('Trail not saved', 'Could not turn this passport suggestion into a trail.');
    }
  };

  const renderStamp = ({ item }: { item: FollowFeedItem }) => {
    const { checkin, author } = item;
    return (
      <View style={[styles.card, Platform.OS === "web" && styles.journalEntry]}>
        <View style={styles.cardHeader}>
          <View style={styles.authorRow}>
            <View style={styles.avatar}>
              {author.avatarUrl ? (
                <RNImage source={{ uri: author.avatarUrl }} style={styles.avatarImage} />
              ) : (
                <Text style={styles.avatarText}>{author.displayName.slice(0, 1).toUpperCase()}</Text>
              )}
            </View>
            <View style={styles.authorCopy}>
              <Text style={styles.authorName}>{author.displayName}</Text>
              <Text style={styles.authorMeta}>@{author.username} - {formatDate(checkin.checkedAt)}</Text>
            </View>
          </View>
          <Text style={[styles.reasonPill, item.followed ? styles.reasonPillCrew : styles.reasonPillOpen]}>
            {reasonLabel(item, me)}
          </Text>
        </View>

        {checkin.media?.[0] ? <RNImage source={{ uri: checkin.media[0] }} style={styles.checkinPhoto} /> : Platform.OS === "web" ? <EditorialCover category={checkin.experience.category} place={checkin.city?.city ?? checkin.venue?.city} style={{height:170}} /> : null}
        <Text style={styles.beerName}>{checkin.experience.name}</Text>
        <View style={styles.metaRow}>
          <ExperienceBadge category={checkin.experience.category} compact />
          {checkin.experience.detail ? <Text style={styles.metaText}>{checkin.experience.detail}</Text> : null}
        </View>
        <View style={styles.metaRow}>
          <MapPin color={theme.onPrimaryContainer} size={16} />
          <Text style={styles.metaText}>{locationLabel(item)}</Text>
        </View>
        <View style={styles.cardFooter}>
          <View style={styles.footerMetric}>
            <Star color={theme.accent} fill={checkin.rating ? theme.accent : 'transparent'} size={16} />
            <Text style={styles.footerMetricText}>{ratingLabel(checkin.rating)}</Text>
          </View>
          <Text style={styles.visibility}>{checkinVisibilityLabel(checkin.privacy)}</Text>
        </View>
        {!!checkin.note ? <Text style={styles.note}>{checkin.note}</Text> : null}
      </View>
    );
  };

  const nativeToolbar = Platform.OS === "ios";
  const androidCompactFab = Platform.OS === "android" && !adaptive.rail;
  const header = (
    <View>
      {webRefreshIndicator}
      <View style={styles.hero}>
        <View style={styles.headingRow}>
          <View style={styles.headingCopy}>
            {!nativeToolbar ? <Text accessibilityRole="header" style={[styles.title, Platform.OS === "web" && !adaptive.twoPane && {fontSize:40}]}>{Platform.OS === "web" ? "Your passport" : "Passport"}</Text> : null}
            <Text style={styles.subtitle}>{Platform.OS === "web" ? "A little piece of everywhere you’ve been." : "Every place has a story."}</Text>
          </View>
          {Platform.OS === "web" && !webHeader ? <StampAction onPress={() => router.push('/checkin')} /> : null}
        </View>
      </View>

      {Platform.OS === "web" ? <Text style={styles.journeySummary} accessibilityLabel="Your passport totals">{countLabel(summary?.countriesCount ?? 0, "country", "countries")} · {countLabel(summary?.citiesCount ?? 0, "city", "cities")} · {countLabel(summary?.checkinsCount ?? 0, "stamp")}</Text> : null}
      <CategoryPicker scope="passport" value={category} onChange={setCategory} counts={summary?.categoryCounts} />
      <View style={[styles.mapAndStats, adaptive.twoPane && Platform.OS !== "web" && styles.mapAndStatsWide]}>
        <View style={adaptive.twoPane && Platform.OS !== "web" ? styles.wideMapPane : undefined}>
          <View style={[styles.card, styles.mapCard]}>
            {categoryMapPending ? <View style={styles.categoryMapPlaceholder} accessibilityLiveRegion="polite">
              {categoryMapError === category ? <>
                <Text style={styles.loadingText}>Could not load this category’s places.</Text>
                <TouchableOpacity onPress={() => setMapRetry(value => value + 1)} accessibilityLabel="Retry category map" style={styles.mapRetry}><Text style={styles.mapRetryText}>Try again</Text></TouchableOpacity>
              </> : <><ActivityIndicator color={theme.primary}/><Text style={styles.loadingText}>Loading places…</Text></>}
            </View> : <PassportMapPanel
              cityMapByKey={cityMapByKey}
              selectedVisit={selectedVisit}
              storageScopeId={me?.id ?? 'anonymous'}
              stamps={mapReadyStamps}
              onSelectVisit={setSelectedVisit}
            />}
          </View>
        </View>
        {Platform.OS !== "web" ? <View style={adaptive.twoPane ? styles.wideStatPane : undefined}>
          <Text style={styles.mapCaption}>Your passport totals</Text>
          <View style={[styles.statsRow, adaptive.twoPane && styles.wideStats]}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{summary?.countriesCount ?? 0}</Text>
              <Text style={styles.statLabel}>countries</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{summary?.citiesCount ?? 0}</Text>
              <Text style={styles.statLabel}>cities</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{summary?.checkinsCount ?? 0}</Text>
              <Text style={styles.statLabel}>stamps</Text>
            </View>
          </View>
        </View> : null}
      </View>

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      {leadRecommendation ? (
        <View style={styles.lead}>
          <View style={styles.leadTopRow}>
            <Text style={styles.leadKicker}>Continue exploring</Text>
            <Text style={styles.leadType}>
              {leadRecommendation.kind === 'trail' ? 'Trail' : leadRecommendation.kind === 'suggestion' ? 'Idea' : 'Stamp'}
            </Text>
        </View>
        <Text style={styles.leadTitle}>
          {leadRecommendation.kind === 'trail'
              ? leadRecommendation.trail.title
              : leadRecommendation.kind === 'suggestion'
                ? `${leadRecommendation.trip.city} trail idea`
              : leadRecommendation.item.checkin.experience.name}
        </Text>
        <Text style={styles.leadMeta}>
          {leadRecommendation.kind === 'trail'
              ? `${leadRecommendation.trail.itemCount} ${leadRecommendation.trail.itemCount === 1 ? 'stop' : 'stops'} - ${checkinVisibilityLabel(leadRecommendation.trail.privacy)}`
              : leadRecommendation.kind === 'suggestion'
                ? `${stampCountLabel(leadRecommendation.trip.checkinCount)} in ${leadRecommendation.trip.country}`
              : `${locationLabel(leadRecommendation.item)} - ${reasonLabel(leadRecommendation.item, me)}`}
        </Text>
          {leadRecommendation.kind === 'trail' ? (
            <Link href={`/trail/${leadRecommendation.trail.id}`} asChild>
              <TouchableOpacity style={styles.leadAction}>
                <Text style={styles.leadActionText}>Open trail</Text>
              </TouchableOpacity>
            </Link>
          ) : leadRecommendation.kind === 'suggestion' ? (
            <TouchableOpacity style={styles.leadAction} onPress={() => saveSuggestedTrail(leadRecommendation.trip)}>
              <Text style={styles.leadActionText}>Save as trail</Text>
            </TouchableOpacity>
          ) : null}
      </View>
      ) : null}

      <View style={styles.trailsBlock}>
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Your trails</Text>
          <Text style={styles.sectionMeta}>{visibleTrails.length} saved</Text>
        </View>
        {visibleTrails.length ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.trailRow}
          >
            {visibleTrails.slice(0, 6).map((trail) => (
              <Link href={`/trail/${trail.id}`} key={trail.id} asChild>
                <TouchableOpacity style={styles.trailCard}>
                  {Platform.OS === "web" ? <TrailCover trail={trail} style={{height:156,marginBottom:12}}/> : <Text style={styles.trailLabel}>{checkinVisibilityLabel(trail.privacy)}</Text>}
                  <ExperienceBadge category={trail.category} compact />
                  <Text style={styles.trailTitle}>{trail.title}</Text>
                  <Text style={styles.trailMeta}>{trail.itemCount} {trail.itemCount === 1 ? 'stop' : 'stops'}</Text>
                  <Text style={styles.trailDate}>Updated {formatDate(trail.updatedAt)}</Text>
                </TouchableOpacity>
              </Link>
            ))}
          </ScrollView>
        ) : (
          <View style={[styles.card, styles.emptyTrailCard]}>
            <Text style={styles.emptyTrailTitle}>Create your first trail.</Text>
            <Text style={styles.emptyTrailText}>Start with an empty private draft or save a passport suggestion below.</Text>
            <Link href="/trail/new" asChild>
              <TouchableOpacity style={styles.emptyTrailAction}>
                <Text style={styles.emptyTrailActionText}>Create trail</Text>
              </TouchableOpacity>
            </Link>
          </View>
        )}
      </View>

      {suggestedTrails.length ? (
        <View style={styles.trailsBlock}>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Suggested from your passport</Text>
            <Text style={styles.sectionMeta}>{countLabel(suggestedTrails.length, 'idea')}</Text>
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.trailRow}
          >
            {suggestedTrails.map((trail) => (
              <View key={`${trail.city}-${trail.country}`} style={styles.trailCard}>
                {Platform.OS === "web" ? <EditorialCover place={trail.city} style={{height:146,marginBottom:12}}/> : <Text style={styles.trailLabel}>Suggestion</Text>}
                <Text style={styles.trailTitle}>{trail.city}</Text>
                <Text style={styles.trailMeta}>{stampCountLabel(trail.checkinCount)} - {trail.country}</Text>
                <Text style={styles.trailDate}>Updated {formatDate(trail.lastVisitedAt)}</Text>
                <TouchableOpacity style={styles.saveTrailButton} onPress={() => saveSuggestedTrail(trail)}>
                  <Text style={styles.saveTrailButtonText}>Save as trail</Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{Platform.OS === "web" ? "Pages from your journal" : "Your latest stamps"}</Text>
        <Text style={styles.sectionMeta}>{countLabel(visibleFeed.length, 'stamp')}</Text>
      </View>
    </View>
  );

  if (isLoading) {
    return (
      <View style={styles.loadingWrap}>
        <Sparkles color={theme.accent} size={22} />
        <Text style={styles.loadingTitle}>Opening your passport…</Text>
        <Text style={styles.loadingText}>Loading your map and memories.</Text>
      </View>
    );
  }

  return (
    <>
    {nativeToolbar ? <Stack.Screen options={{title: "Passport", headerBackVisible: false}} /> : null}
    {nativeToolbar && iosPlacement.sideControls ? <Stack.Toolbar placement="right"><Stack.Toolbar.Button icon={addActionIcons.stamp} iconRenderingMode="template" tintColor={theme.text} accessibilityLabel="Create a new passport stamp" separateBackground onPress={() => router.push('/checkin')}>New stamp</Stack.Toolbar.Button></Stack.Toolbar> : null}
    <View style={{flex:1}}>
    <FlatList
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      style={styles.list}
      contentContainerStyle={[styles.content, adaptive.contentStyle, (androidCompactFab || iosPlacement.floating) && {paddingBottom:100}]} onLayout={adaptive.onLayout}
      contentInsetAdjustmentBehavior="automatic"
      data={visibleFeed}
      keyExtractor={(item) => item.checkin.id}
      renderItem={renderStamp}
      ListHeaderComponent={header}
      refreshControl={refreshControl}
      {...webPullHandlers}
      ListEmptyComponent={
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No stamps here yet.</Text>
          <Text style={styles.emptyText}>Add an experience to start filling your map.</Text>
          <View style={styles.emptyActions}>
            {!webHeader ? <Link href="/checkin" asChild>
              <TouchableOpacity style={styles.emptyAction}>
                <Plus color={theme.onPrimary} size={18} />
                <Text style={styles.emptyActionText}>Add a stamp</Text>
              </TouchableOpacity>
            </Link> : null}
            <Link href="/discover" asChild>
              <TouchableOpacity style={styles.emptySecondaryAction}>
                <MapIcon color={theme.link} size={18} />
                <Text style={styles.emptySecondaryActionText}>Discover trails</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
      }
    />
    {iosPlacement.floating ? <IosCreateAction kind="stamp" onPress={() => router.push('/checkin')} /> : null}
    {androidCompactFab ? <MaterialAddFab kind="stamp" onPress={() => router.push('/checkin')} style={styles.materialFabPosition} /> : null}
    </View>
    </>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  journeySummary: {fontSize:16,color:theme.secondaryText,marginBottom:20,textAlign:'left',letterSpacing:.25},
  journalEntry: {paddingVertical:22,paddingHorizontal:0,borderWidth:0,borderBottomWidth:1,borderRadius:0,backgroundColor:theme.background,maxWidth:720,width:'100%',alignSelf:'center',gap:12},
  materialFabPosition: {position:"absolute",right:16,bottom:16,zIndex:2},
  list: {
    flex: 1,
    backgroundColor: theme.background,
  },
  content: {
    flexGrow: 1,
    padding: 16,
    paddingTop: 48,
    paddingBottom: 32,
    backgroundColor: theme.background,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: theme.background,
  },
  loadingTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: theme.heavyWeight,
    marginTop: 10,
  },
  loadingText: {
    color: theme.secondaryText,
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 20,
  },
  categoryMapPlaceholder: { minHeight: 320, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 },
  mapRetry: { justifyContent: "center", alignItems: "center", paddingHorizontal: 14, paddingVertical: 8 },
  mapRetryText: { color: theme.primary, fontWeight: "700" },
  mapAndStats: { gap: 12 },
  mapAndStatsWide: { flexDirection: 'row', alignItems: 'stretch', gap: 16 },
  wideMapPane: { flex: 2, minWidth: 0 },
  wideStatPane: { flex: 1, minWidth: 0 },
  wideStats: { flexDirection: 'column', marginTop: 0, marginBottom: 0, flex: 1 },
  hero: {
    gap: 12,
    marginBottom: theme.platform === "web" ? 24 : 14,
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
  },
  kicker: {
    color: theme.accent,
    fontWeight: theme.heavyWeight,
    fontSize: 12,
    textTransform: 'uppercase',
  },
  headingRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 },
  headingCopy: { flexShrink: 1, minWidth: 120 },
  mapCaption: { color: theme.secondaryText, fontSize: 15, marginVertical: 10, fontWeight: "500" },
  title: {
    color: theme.text,
    fontSize: theme.platform === "web" ? 52 : theme.platform === "android" ? 32 : 36,
    ...(theme.platform === "web" ? {fontFamily:"Georgia",fontWeight:"400" as const,letterSpacing:-1.8} : {}),
    fontWeight: theme.platform === "web" ? "400" : theme.titleWeight,
  },
  subtitle: {
    color: theme.secondaryText,
    fontSize: 15,
    lineHeight: 22,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    borderRadius: theme.radius,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  primaryActionText: {
    color: theme.onPrimary,
    fontWeight: theme.heavyWeight,
  },
  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: theme.surfaceMuted,
  },
  secondaryActionText: {
    color: theme.link,
    fontWeight: theme.heavyWeight,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  statCard: {
    flex: 1,
    padding: 10,
    backgroundColor: theme.background,
  },
  statValue: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
    fontSize: 29,
  },
  statLabel: {
    color: theme.secondaryText,
    marginTop: 2,
    fontSize: 14,
  },
  lead: {
    borderWidth: theme.platform === "web" ? 0 : 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    padding: theme.platform === "web" ? 24 : 14,
    marginBottom: theme.platform === "web" ? 32 : 16,
    backgroundColor: theme.primaryContainer,
  },
  leadTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  leadKicker: {
    color: theme.onPrimaryContainer,
    fontWeight: theme.heavyWeight,
    fontSize: 12,
    textTransform: 'uppercase',
  },
  leadType: {
    color: theme.onPrimaryContainer,
    backgroundColor: theme.primaryContainer,
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 9,
    paddingVertical: 4,
    fontSize: 12,
    fontWeight: theme.heavyWeight,
  },
  leadTitle: {
    color: theme.text,
    fontSize: theme.platform === "web" ? 34 : 20,
    fontWeight: theme.platform === "web" ? "400" : theme.heavyWeight,
    ...(theme.platform === "web" ? {fontFamily:"Georgia"} : {}),
    marginTop: 6,
  },
  leadMeta: {
    color: theme.onPrimaryContainer,
    marginTop: 6,
    lineHeight: 20,
  },
  leadAction: {
    alignSelf: 'flex-start',
    marginTop: 12,
    borderRadius: theme.radius,
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  leadActionText: {
    color: theme.onPrimary,
    fontWeight: theme.heavyWeight,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: {
    color: theme.text,
    fontWeight: theme.platform === "web" ? "400" : theme.heavyWeight,
    fontSize: theme.platform === "web" ? 30 : 18,
    ...(theme.platform === "web" ? {fontFamily:"Georgia"} : {}),
  },
  sectionMeta: {
    color: theme.secondaryText,
  },
  trailsBlock: {
    marginBottom: theme.platform === "web" ? 34 : 16,
  },
  trailRow: {
    gap: theme.platform === "web" ? 20 : 10,
    paddingRight: 4,
  },
  trailCard: {
    width: theme.platform === "web" ? 260 : 164,
    minHeight: 118,
    borderRadius: theme.radius,
    borderWidth: theme.platform === "web" ? 0 : 1,
    borderColor: theme.border,
    backgroundColor: theme.platform === "web" ? theme.background : theme.surfaceRaised,
    padding: theme.platform === "web" ? 0 : 12,
  },
  trailLabel: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: theme.linkContainer,
    color: theme.link,
    fontSize: 11,
    fontWeight: theme.heavyWeight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    textTransform: 'uppercase',
  },
  trailTitle: {
    color: theme.text,
    fontSize: 17,
    fontWeight: theme.heavyWeight,
    marginTop: 10,
  },
  trailMeta: {
    color: theme.secondaryText,
    marginTop: 5,
    fontSize: 12,
  },
  trailDate: {
    color: theme.link,
    marginTop: 10,
    fontSize: 12,
    fontWeight: '800',
  },
  saveTrailButton: {
    marginTop: 10,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  saveTrailButtonText: {
    color: theme.link,
    fontSize: 12,
    fontWeight: theme.heavyWeight,
    textAlign: 'center',
  },
  emptyTrailCard: {
    alignItems: 'center',
  },
  emptyTrailTitle: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
    fontSize: 16,
  },
  emptyTrailText: {
    color: theme.secondaryText,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 20,
  },
  emptyTrailAction: {
    marginTop: 10,
    borderRadius: theme.radius,
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  emptyTrailActionText: {
    color: theme.onPrimary,
    fontWeight: theme.heavyWeight,
  },
  errorText: {
    color: theme.danger,
    borderWidth: 1,
    borderColor: theme.dangerBorder,
    borderRadius: theme.radius,
    padding: 10,
    marginBottom: 12,
    backgroundColor: theme.dangerContainer,
    textAlign: 'center',
  },
  card: {
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surfaceRaised,
    borderRadius: theme.radius,
    padding: 14,
    marginBottom: 12,
    gap: 9,
  },
  mapCard: {
    padding: 0, overflow: "hidden",
    marginBottom: theme.platform === "web" ? 26 : 10,
    ...(theme.platform === "web" ? {borderWidth:0,backgroundColor:theme.background} : {}),
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  authorRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: theme.radius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accentContainer,
    overflow: 'hidden',
  },
  avatarImage: {
    height: '100%',
    width: '100%',
  },
  avatarText: {
    color: theme.onAccent,
    fontWeight: theme.heavyWeight,
  },
  authorCopy: {
    flex: 1,
  },
  authorName: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
  },
  authorMeta: {
    color: theme.secondaryText,
    marginTop: 2,
    fontSize: 12,
  },
  reasonPill: {
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 12,
    fontWeight: theme.heavyWeight,
  },
  reasonPillCrew: {
    color: theme.onPrimaryContainer,
    backgroundColor: theme.primaryContainer,
  },
  reasonPillOpen: {
    color: theme.onLinkContainer,
    backgroundColor: theme.linkContainer,
  },
  beerName: {
    color: theme.text,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: theme.heavyWeight,
  },
  checkinPhoto: {
    width: '100%',
    aspectRatio: 1.55,
    borderRadius: theme.radius,
    backgroundColor: theme.background,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  metaText: {
    color: theme.secondaryText,
    flex: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  footerMetric: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerMetricText: {
    color: theme.text,
    fontWeight: '800',
  },
  visibility: {
    color: theme.secondaryText,
    fontSize: 12,
  },
  note: {
    color: theme.secondaryText,
    lineHeight: 20,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingTop: 9,
  },
  emptyCard: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    padding: 16,
    backgroundColor: theme.primaryContainer,
    alignItems: 'center',
  },
  emptyTitle: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
    fontSize: 18,
  },
  emptyText: {
    color: theme.onPrimaryContainer,
    marginTop: 6,
    marginBottom: 12,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  emptyAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: theme.radius,
    backgroundColor: theme.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  emptyActionText: {
    color: theme.onPrimary,
    fontWeight: theme.heavyWeight,
  },
  emptySecondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  emptySecondaryActionText: {
    color: theme.onPrimaryContainer,
    fontWeight: theme.heavyWeight,
  },
});
