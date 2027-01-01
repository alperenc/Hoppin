import { EditorialCover, TrailCover } from '@/src/components/EditorialCover';
import { countLabel } from '@/src/lib/countLabel';
import { CategoryPicker, type CategoryFilter } from '@/src/components/CategoryPicker';
import { ExperienceBadge } from '@/src/components/ExperienceBadge';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useAdaptiveScreen } from '@/src/components/useAdaptiveScreen';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppTouchable as TouchableOpacity, AppControl } from '@/src/components/AppTouchable';
import { Link, useFocusEffect } from 'expo-router';
import { BadgeCheck, Beer, ChevronRight, Compass, MapPin, Search, Sparkles, UserPlus, UsersRound } from 'lucide-react-native';
import { useWebPullToRefresh } from '@/src/components/useWebPullToRefresh';
import {
  followProfile,
  getCurrentProfile,
  getFollowedProfiles,
  getFollowers,
  listDiscoverTrails,
  listForYouFeed,
  listProfiles,
  unfollowProfile,
} from '@/src/lib/hoppin';
import { FollowFeedItem, Profile, Trail } from '@/src/types/hoppin';

type PersonCardProps = {
  busy?: boolean;
  followedIds: string[];
  followerIds: string[];
  onToggleFollow: (id: string) => void;
  profile: Profile;
};

function relationshipLabel(profile: Profile, followedIds: string[], followerIds: string[]): string {
  const followed = followedIds.includes(profile.id);
  const follower = followerIds.includes(profile.id);
  if (followed && follower) return 'Mutual trail';
  if (followed) return 'In your crew';
  if (follower) return 'Follows you';
  return profile.isCreator ? 'Creator pick' : 'Explorer pick';
}

function PersonCard({ followedIds, followerIds, onToggleFollow, profile, busy }: PersonCardProps) {
  const { theme, styles } = useThemedStyles(makeStyles);
  const followed = followedIds.includes(profile.id);
  const follower = followerIds.includes(profile.id);
  const mutual = followed && follower;

  return (
    <View style={styles.personCard}>
      <Link href={`/user/${profile.username}`} asChild>
        <TouchableOpacity style={styles.personInfo}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{profile.displayName.slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={styles.personCopy}>
            <View style={styles.personNameRow}>
              <Text style={styles.personName}>{profile.displayName}</Text>
              {profile.isCreator ? <BadgeCheck color={theme.link} size={16} /> : null}
            </View>
            <Text style={styles.personHandle}>@{profile.username}</Text>
            <Text style={styles.relationship}>{relationshipLabel(profile, followedIds, followerIds)}</Text>
          </View>
        </TouchableOpacity>
      </Link>
      <AppControl
        accessibilityLabel={followed ? `Unfollow ${profile.displayName}` : `Follow ${profile.displayName}`} accessibilityState={{selected:followed,busy}} disabled={busy}
        onPress={() => onToggleFollow(profile.id)}
        style={[styles.followButton, followed ? styles.followingButton : undefined]}
      >
        <Text style={[styles.followButtonText, followed ? styles.followingButtonText : undefined]}>
          {mutual ? 'Mutual' : followed ? 'Following' : follower ? 'Follow back' : 'Follow'}
        </Text>
      </AppControl>
    </View>
  );
}

function formatStyle(style: string): string {
  if (style === 'ipa') return 'IPA';
  return style.slice(0, 1).toUpperCase() + style.slice(1);
}

function stampLocationLabel(item: FollowFeedItem): string {
  const { checkin } = item;
  if (checkin.scope === 'venue' && checkin.venue) {
    return `${checkin.venue.name} - ${checkin.venue.city}`;
  }
  if (checkin.city) {
    return `${checkin.city.city}, ${checkin.city.country}`;
  }
  return 'Passport stamp';
}

export default function Discover() {
  const { theme, styles } = useThemedStyles(makeStyles);
  const adaptive = useAdaptiveScreen('tab', Platform.OS === 'web' ? 1200 : 1000);
  const isMountedRef = useRef(false);
  const requestIdRef = useRef(0);
  const [me, setMe] = useState<Profile | null>(null);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [categoryTrails,setCategoryTrails]=useState<{category:CategoryFilter;items:Trail[]}|null>(null);
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Profile[]>([]);
  const [feed, setFeed] = useState<FollowFeedItem[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [followedIds, setFollowedIds] = useState<string[]>([]);
  const [followerIds, setFollowerIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyProfileId, setBusyProfileId] = useState<string>();
  const [errorMessage, setErrorMessage] = useState<string>();

  const load = useCallback(async (mode: 'screen' | 'refresh' | 'mutation' = 'screen') => {
    const requestId = ++requestIdRef.current;

    if (mode === 'refresh') {
      setIsRefreshing(true);
    }

    try {
      const [currentProfile, allProfiles] = await Promise.all([getCurrentProfile(), listProfiles()]);
      const [followed, followers] = await Promise.all([
        getFollowedProfiles(currentProfile.id),
        getFollowers(currentProfile.id),
      ]);
      const [discoveryFeed, discoverTrails] = await Promise.all([
        listForYouFeed(currentProfile.id),
        listDiscoverTrails(currentProfile.id, { privacy: 'public', limit: 50 }),
      ]);

      if (!isMountedRef.current || requestId !== requestIdRef.current) {
        return;
      }

      setMe(currentProfile);
      setPeople(allProfiles.filter((profile) => profile.id !== currentProfile.id));
      setFeed(
        discoveryFeed
          .filter((item) => item.checkin.profileId !== currentProfile.id && item.checkin.privacy === 'public')
      );
      setTrails(discoverTrails);
      setFollowedIds(followed.map((profile) => profile.id));
      setFollowerIds(followers.map((profile) => profile.id));
      setErrorMessage(undefined);
    } catch {
      if (isMountedRef.current && requestId === requestIdRef.current) {
        setErrorMessage('Could not refresh discovery right now.');
      }
      if (mode === 'mutation') {
        throw new Error('Could not refresh discovery right now.');
      }
    } finally {
      if (isMountedRef.current && requestId === requestIdRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      isMountedRef.current = true;
      void load();

      return () => {
        isMountedRef.current = false;
      };
    }, [load])
  );

  useEffect(()=>{
    if(!me||category==='all'){setCategoryTrails(null);return;}
    let active=true;
    listDiscoverTrails(me.id,{privacy:'public',category,limit:24}).then(items=>{
      if(active) setCategoryTrails({category,items});
    }).catch(()=>{if(active) setCategoryTrails({category,items:[]});});
    return ()=>{active=false;};
  },[me,category,trails]);
  const creators = useMemo(() => people.filter((profile) => profile.isCreator), [people]);
  const explorers = useMemo(() => people.filter((profile) => !profile.isCreator), [people]);
  const trailMakerCount = creators.length;
  const refreshDiscover = useCallback(() => {
    void load('refresh');
  }, [load]);
  const { refreshControl, webPullHandlers, webRefreshIndicator } = useWebPullToRefresh({
    onRefresh: refreshDiscover,
    refreshing: isRefreshing,
    tintColor: theme.link,
  });

  const toggleFollow = async (id: string) => {
    if (!me || busyProfileId) return;

    let didUpdateFollow = false;
    try {
      setBusyProfileId(id);
      if (followedIds.includes(id)) {
        await unfollowProfile(me.id, id);
      } else {
        await followProfile(me.id, id);
      }
      didUpdateFollow = true;
      await load('mutation');
      setErrorMessage(undefined);
    } catch {
      setErrorMessage(
        didUpdateFollow
          ? 'Follow updated, but discovery could not refresh right now.'
          : 'Could not update this follow yet.'
      );
    } finally {
      setBusyProfileId(undefined);
    }
  };

  const renderPerson = (profile: Profile) => (
    <PersonCard
      key={profile.id}
      followedIds={followedIds}
      followerIds={followerIds}
      busy={Boolean(busyProfileId)} onToggleFollow={toggleFollow}
      profile={profile}
    />
  );

  const q = query.trim().toLowerCase();
  const filteredFeed = feed.filter(item => (category === "all" || item.checkin.experience.category === category) && (!q || [item.checkin.experience.name, item.checkin.experience.detail, stampLocationLabel(item), item.author.displayName].join(" ").toLowerCase().includes(q))).slice(0,category==='all'&&!q?6:24);
  const filteredTrails = (category==='all'?trails:categoryTrails?.category===category?categoryTrails.items:trails).filter(item => (category === "all" || item.category === category || item.category === "mixed" && item.items.some(stop => stop.experience?.category === category)) && (!q || [item.title,item.description,item.owner?.displayName, item.items.map(stop=>stop.experience?.name??stop.title).join(' ')].join(" ").toLowerCase().includes(q))).slice(0,category==='all'&&!q?6:24);
  if (isLoading) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={theme.link} />
        <Text style={styles.loadingText}>Finding people to follow...</Text>
      </View>
    );
  }

  const feedSection = filteredFeed.length ? (
        <>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Public stamps</Text>
            <Text style={styles.sectionMeta}>{countLabel(filteredFeed.length, 'stamp')}</Text>
          </View>
          <View style={[styles.stampGrid, adaptive.twoPane && styles.wideGrid]}>
            {filteredFeed.map((item) => (
              <Link href={`/user/${item.author.username}`} key={item.checkin.id} asChild>
                <TouchableOpacity accessibilityHint="Opens the explorer profile" style={StyleSheet.flatten([styles.stampCard, adaptive.twoPane && styles.wideCard])}>
                  <ChevronRight accessible={false} size={18} color={theme.tertiaryText} style={styles.cardChevron}/>
                  {Platform.OS === "web" ? <EditorialCover category={item.checkin.experience.category} photo={item.checkin.media?.[0]} place={item.checkin.city?.city ?? item.checkin.venue?.city} style={{height:170}}/> : null}
                  <Text style={styles.stampAuthor}>{item.author.displayName}</Text>
                  <Text style={styles.stampBeer}>{item.checkin.experience.name}</Text>
                  <View style={styles.stampMetaRow}>
                    <ExperienceBadge category={item.checkin.experience.category} compact />
                    {item.checkin.experience.detail ? <Text style={styles.stampMeta}>{item.checkin.experience.detail}</Text> : null}
                  </View>
                  <View style={styles.stampMetaRow}>
                    <MapPin color={theme.onPrimaryContainer} size={15} />
                    <Text style={styles.stampMeta}>{stampLocationLabel(item)}</Text>
                  </View>
                </TouchableOpacity>
              </Link>
            ))}
          </View>
        </>
      ) : null;
  const trailSection = filteredTrails.length ? (
        <>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Public trails</Text>
            <Text style={styles.sectionMeta}>{countLabel(filteredTrails.length, 'route')}</Text>
          </View>
          <View style={[styles.trailGrid, adaptive.twoPane && styles.wideGrid]}>
            {filteredTrails.map((trail) => (
              <Link href={`/trail/${trail.id}`} key={trail.id} asChild>
                <TouchableOpacity accessibilityHint="Opens trail details" style={StyleSheet.flatten([styles.trailCard, adaptive.twoPane && styles.wideCard,Platform.OS === "web" && adaptive.twoPane && filteredTrails.length === 1 && styles.spotlight])}>
                  <ChevronRight accessible={false} size={18} color={theme.tertiaryText} style={styles.cardChevron}/>
                  {Platform.OS === "web" ? <TrailCover trail={trail} style={{height:212,...(adaptive.twoPane && filteredTrails.length === 1 ? {width:"51%"} : {})}}/> : null}
                  <View style={Platform.OS === "web" ? {flex:1,minWidth:0,gap:7,justifyContent:"center"} : {gap:6}}>
                  <Text style={styles.trailAuthor}>{trail.owner?.displayName ?? trail.author?.displayName ?? 'Hoppin creator'}</Text>
                  <ExperienceBadge category={trail.category} compact />
                  <Text style={styles.trailTitle}>{trail.title}</Text>
                  <Text style={styles.trailMeta}>{trail.itemCount} {trail.itemCount === 1 ? 'stop' : 'stops'}</Text>
                  {trail.description ? <Text style={styles.trailDescription}>{trail.description}</Text> : null}
                  </View>
                </TouchableOpacity>
              </Link>
            ))}
          </View>
        </>
      ) : null;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      style={styles.container}
      contentContainerStyle={[styles.content, adaptive.contentStyle]} onLayout={adaptive.onLayout}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={refreshControl}
      {...webPullHandlers}
    >
      {webRefreshIndicator}
      <View style={[styles.hero, Platform.OS === "web" && styles.editorialHero, Platform.OS === "web" && adaptive.twoPane && styles.editorialHeroWide]}>
        <View style={Platform.OS === "web" ? styles.editorialHeroCopy : {gap:12}}>
        {Platform.OS !== "ios" ? <Text accessibilityRole="header" style={[styles.title, Platform.OS === "web" && !adaptive.twoPane && {fontSize:40,lineHeight:44}]}>{Platform.OS === "web" ? "Find your next adventure." : "Discover"}</Text> : null}
        <Text style={styles.subtitle}>{Platform.OS === "web" ? "Follow your curiosity, one delicious stop at a time." : "Find your next favorite place."}</Text>
        <View style={styles.searchField}>
          <Search size={20} color={theme.secondaryText} />
          <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"} accessibilityLabel="Search stamps and trails" placeholder="Search experiences or cities" placeholderTextColor={theme.placeholder} value={query} onChangeText={setQuery} returnKeyType="search" style={styles.searchInput} />
        </View>
        <CategoryPicker scope="discover" value={category} onChange={setCategory} />
        </View>
        {Platform.OS === "web" ? <Image source={require('@/assets/editorial/city-walk.jpg')} accessibilityLabel="Illustrative city street at golden hour" style={[styles.editorialHeroImage,adaptive.twoPane && {flex:1,height:300}]}/> : null}
      </View>

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      {Platform.OS === "web" ? <>{trailSection}{feedSection}</> : <>{feedSection}{trailSection}</>}

      {category === "all" && !q && creators.length ? (
        <>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Trail makers</Text>
            <Text style={styles.sectionMeta}>{countLabel(creators.length, 'person', 'people')}</Text>
          </View>
          {creators.map(renderPerson)}
        </>
      ) : null}

      {category === "all" && !q && explorers.length ? (
        <>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>People with overlap</Text>
            <Text style={styles.sectionMeta}>{countLabel(explorers.length, 'person', 'people')}</Text>
          </View>
          {explorers.map(renderPerson)}
        </>
      ) : null}

      {!filteredFeed.length && !filteredTrails.length && (q || category !== "all" || !people.length) ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No stamps or trails to discover yet.</Text>
          <Text style={styles.emptyText}>Try another category or search, or create a trail of your own.</Text>
          <Link href="/trail/new" asChild>
            <AppControl style={styles.emptyTrailAction} testID="discover-empty-create-trail">
              <Text style={styles.emptyTrailActionText}>Create trail</Text>
            </AppControl>
          </Link>
        </View>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  editorialHero: {paddingVertical:8,gap:24},
  editorialHeroWide: {flexDirection:'row',alignItems:'center',gap:36},
  editorialHeroCopy: {flex:1,minWidth:0,gap:16},
  editorialHeroImage: {width:'100%',height:210,borderRadius:18},
  searchField: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, borderRadius: 999, minHeight: 52, backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 },
  searchInput: { flex: 1, fontSize: 17, color: theme.text, paddingVertical: 12 },
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  content: {
    padding: 16,
    paddingTop: 48,
    paddingBottom: 32,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.background,
    padding: 24,
  },
  loadingText: {
    color: theme.secondaryText,
    marginTop: 10,
  },
  hero: {
    gap: 12,
    marginBottom: theme.platform === "web" ? 36 : 14,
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
  title: {
    color: theme.text,
    fontSize: theme.platform === "web" ? 54 : 32,
    lineHeight: theme.platform === "web" ? 60 : 38,
    fontWeight: theme.platform === "web" ? "400" : theme.heavyWeight,
    ...(theme.platform === "web" ? {fontFamily:"Georgia",letterSpacing:-2} : {}),
  },
  subtitle: {
    color: theme.secondaryText,
    fontSize: 15,
    lineHeight: 22,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    padding: 12,
    backgroundColor: theme.surfaceRaised,
    gap: 6,
  },
  statValue: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
    fontSize: 20,
  },
  statLabel: {
    color: theme.secondaryText,
    fontSize: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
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
  spotlight: {flexBasis:"100%",flexDirection:"row",gap:28,alignItems:"center",paddingBottom:18,borderBottomWidth:1,borderBottomColor:theme.border,borderRadius:0},
  wideGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' },
  wideCard: { flexBasis: '47%', flexGrow: 1, minWidth: 0 },
  stampGrid: {
    gap: theme.platform === "web" ? 24 : 10,
    marginBottom: theme.platform === "web" ? 40 : 14,
  },
  trailGrid: {
    gap: theme.platform === "web" ? 24 : 10,
    marginBottom: theme.platform === "web" ? 40 : 14,
  },
  cardChevron: { ...(theme.platform === "web" ? {display:"none" as const} : {}), position: "absolute", right: 12, top: 14 },
  stampCard: {
    borderWidth: theme.platform === "web" ? 0 : 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    padding: theme.platform === "web" ? 0 : 12,
    paddingRight: theme.platform === "web" ? 0 : 38,
    backgroundColor: theme.platform === "web" ? theme.background : theme.surface,
    gap: 8,
  },
  stampAuthor: {
    color: theme.link,
    fontWeight: theme.heavyWeight,
    fontSize: 12,
    textTransform: 'uppercase',
  },
  stampBeer: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
    fontSize: 18,
    lineHeight: 22,
  },
  stampMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  stampMeta: {
    color: theme.secondaryText,
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  trailCard: {
    borderWidth: theme.platform === "web" ? 0 : 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    backgroundColor: theme.platform === "web" ? theme.background : theme.surfaceRaised,
    padding: theme.platform === "web" ? 0 : 14,
    paddingRight: theme.platform === "web" ? 0 : 38,
    gap: 6,
  },
  trailAuthor: {
    color: theme.link,
    fontSize: 12,
    fontWeight: theme.heavyWeight,
    textTransform: 'uppercase',
  },
  trailTitle: {
    color: theme.text,
    fontSize: theme.platform === "web" ? 25 : 18,
    fontWeight: theme.platform === "web" ? "400" : theme.heavyWeight,
    ...(theme.platform === "web" ? {fontFamily:"Georgia"} : {}),
  },
  trailMeta: {
    color: theme.secondaryText,
    fontWeight: '800',
  },
  trailDescription: {
    color: theme.secondaryText,
    lineHeight: 20,
  },
  personCard: {
    borderWidth: theme.platform === "web" ? 0 : 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    padding: 12,
    marginBottom: 10,
    backgroundColor: theme.platform === "web" ? theme.background : theme.surfaceRaised,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  personInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: theme.radius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accentContainer,
  },
  avatarText: {
    color: theme.onAccent,
    fontWeight: theme.heavyWeight,
  },
  personCopy: {
    flex: 1,
  },
  personNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  personName: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
  },
  personHandle: {
    color: theme.secondaryText,
    marginTop: 2,
    fontSize: 12,
  },
  relationship: {
    color: theme.link,
    marginTop: 4,
    fontWeight: '800',
    fontSize: 12,
  },
  followButton: {
    borderRadius: theme.radius,
    backgroundColor: theme.primary,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  followingButton: {
    backgroundColor: theme.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.border,
  },
  followButtonText: {
    color: theme.onPrimary,
    fontWeight: theme.heavyWeight,
  },
  followingButtonText: {
    color: theme.link,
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
    textAlign: 'center',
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
});
