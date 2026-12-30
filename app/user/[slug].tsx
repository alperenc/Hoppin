import { countLabel } from '@/src/lib/countLabel';
import { ExperienceBadge } from '@/src/components/ExperienceBadge';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useAdaptiveScreen } from '@/src/components/useAdaptiveScreen';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image as RNImage, StyleSheet, Text, View } from 'react-native';
import { AppTouchable as TouchableOpacity } from '@/src/components/AppTouchable';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { checkinVisibilityLabel, followProfile, getCurrentProfile, getFollowCounts, getFollowedProfiles, getProfileByUsernameOrId, listMyTrails, listProfileTrails, listPublicProfileCheckins, unfollowProfile } from '@/src/lib/hoppin';
import { Checkin, Profile, Trail } from '@/src/types/hoppin';

export default function PublicProfile() {
  const { theme, styles } = useThemedStyles(makeStyles);
  const adaptive = useAdaptiveScreen('header', 760);
  const router = useRouter();
  const params = useLocalSearchParams<{ slug?: string }>();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [me, setMe] = useState<Profile | null>(null);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [trails, setTrails] = useState<Trail[]>([]);
  const [isFollowingProfile, setIsFollowingProfile] = useState(false);
  const [loading, setLoading] = useState(true);
  const [followBusy, setFollowBusy] = useState(false);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;

    const load = async () => {
      if (!slug) {
        throw new Error('Missing profile slug.');
      }

      const [targetProfile, currentProfile] = await Promise.all([getProfileByUsernameOrId(slug), getCurrentProfile()]);
      if (!targetProfile) {
        throw new Error('Profile not found.');
      }

      const [countSet, publicFeed, followed, profileTrails] = await Promise.all([
        getFollowCounts(targetProfile.id),
        listPublicProfileCheckins(targetProfile.id),
        targetProfile.id !== currentProfile.id ? getFollowedProfiles(currentProfile.id) : Promise.resolve([]),
        targetProfile.id === currentProfile.id
          ? listMyTrails(targetProfile.id)
          : listProfileTrails(targetProfile.id, currentProfile.id),
      ]);

      if (!isMounted.current) return;
      const nextIsFollowing = targetProfile.id !== currentProfile.id && followed.some((entry) => entry.id === targetProfile.id);

      setProfile(targetProfile);
      setMe(currentProfile);
      setFollowers(countSet.followers);
      setFollowing(countSet.following);
      setCheckins(publicFeed);
      setTrails(profileTrails);
      setIsFollowingProfile(nextIsFollowing);
      setLoading(false);
    };

    load().catch(() => {
      if (isMounted.current) {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      isMounted.current = false;
    };
  }, [slug, router]);

  const toggleFollow = async () => {
    if (!me || !profile || me.id === profile.id || followBusy) return;
    setFollowBusy(true);

    const nextFollowing = !isFollowingProfile;
    try {
      if (nextFollowing) {
        await followProfile(me.id, profile.id);
      } else {
        await unfollowProfile(me.id, profile.id);
      }

      const [updatedCounts, followed] = await Promise.all([
        getFollowCounts(profile.id),
        getFollowedProfiles(me.id),
      ]);
      const updatedTrails = await listProfileTrails(profile.id, me.id);
      if (isMounted.current) {
        setFollowers(updatedCounts.followers);
        setFollowing(updatedCounts.following);
        setTrails(updatedTrails);
        setIsFollowingProfile(followed.some((entry) => entry.id === profile.id));
      }
    } catch {
      Alert.alert('Follow failed', 'Please try again in a moment.');
    } finally { if (isMounted.current) setFollowBusy(false); }
  };

  if (loading) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={theme.link} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.loadingWrap}>
        <Text style={styles.empty}>Profile not found.</Text>
        <TouchableOpacity style={[styles.cta, styles.secondary]} onPress={() => router.canGoBack() ? router.back() : router.replace('/discover')}><Text style={[styles.ctaText,{color:theme.text}]}>Back to Discover</Text></TouchableOpacity>
      </View>
    );
  }

  const isOwnProfile = me?.id === profile.id;

  const renderProfileHeader = () => (
    <View>
      <View style={styles.headerContent}>
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            {profile.avatarUrl ? (
              <RNImage source={{ uri: profile.avatarUrl }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{profile.displayName.slice(0, 1).toUpperCase()}</Text>
            )}
          </View>
          <View style={styles.profileCopy}>
            <Text accessibilityRole="header" style={styles.title}>{profile.displayName}</Text>
            <Text style={styles.subtitle}>
              @{profile.username} · {profile.isCreator ? 'influencer profile' : 'explorer profile'}
            </Text>
          </View>
        </View>
        <View style={styles.metrics}>
          <Text style={styles.metricLabel}>Followers: {followers}</Text>
          <Text style={styles.metricLabel}>Following: {following}</Text>
          <Text style={styles.metricLabel}>Check-ins: {checkins.length}</Text>
        </View>

        {!isOwnProfile ? (
          <TouchableOpacity
            onPress={toggleFollow}
            accessibilityLabel={isFollowingProfile ? `Unfollow ${profile.displayName}` : `Follow ${profile.displayName}`} accessibilityState={{selected:isFollowingProfile,busy:followBusy}} disabled={followBusy}
            style={[styles.cta, isFollowingProfile ? styles.followingButton : styles.secondary]}
          >
            <Text style={[styles.ctaText, !isFollowingProfile && {color: theme.text}]}>{isFollowingProfile ? 'Following' : 'Follow'}</Text>
          </TouchableOpacity>
        ) : null}

        {trails.length ? (
          <View style={styles.trailList}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{isOwnProfile ? 'Trails' : 'Visible trails'}</Text>
            {trails.map((trail) => (
              <TouchableOpacity key={trail.id} style={styles.card} onPress={() => router.push(`/trail/${trail.id}`)}>
                <Text style={styles.cardHeader}>{trail.title}</Text>
                <Text style={styles.cardTag}>{checkinVisibilityLabel(trail.privacy)} · {countLabel(trail.itemCount, 'stop')}</Text>
                {trail.description ? <Text style={styles.note}>{trail.description}</Text> : null}
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        <Text accessibilityRole="header" style={styles.sectionTitle}>Public check-ins</Text>
      </View>
    </View>
  );

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      style={styles.container}
      contentContainerStyle={[styles.content, adaptive.contentStyle]} onLayout={adaptive.onLayout}
      data={checkins}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={renderProfileHeader}
      ListEmptyComponent={<Text style={styles.empty}>No public check-ins to show yet.</Text>}
      renderItem={({ item: checkin }) => (
        <View style={styles.card}>
          {checkin.media?.[0] ? <RNImage source={{ uri: checkin.media[0] }} style={styles.checkinPhoto} /> : null}
          <ExperienceBadge category={checkin.experience.category} compact />
          <Text style={styles.cardHeader}>{checkin.experience.name}</Text>
          <Text style={styles.cardTag}>
            {checkin.scope === 'venue' ? 'Venue' : 'City'} · {checkinVisibilityLabel(checkin.privacy)}
          </Text>
          <Text style={styles.cardMeta}>
            {checkin.scope === 'venue' && checkin.venue ? `${checkin.venue.name} · ${checkin.venue.city}` : `${checkin.city?.city}, ${checkin.city?.country}`}
          </Text>
          {!!checkin.rating ? <Text style={styles.cardMeta}>Rating: {checkin.rating}/5</Text> : null}
          {!!checkin.note ? <Text style={styles.note}>{checkin.note}</Text> : null}
        </View>
      )}
    />
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.background,
    padding: 16,
  },
  empty: {
    color: theme.secondaryText,
    textAlign: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  content: {
    padding: 16,
    paddingTop: 48,
    paddingBottom: 32,
  },
  headerContent: {
    marginBottom: 4,
  },
  profileHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  profileCopy: {
    flex: 1,
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: theme.accentContainer,
    borderRadius: theme.radius,
    height: 58,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 58,
  },
  avatarImage: {
    height: '100%',
    width: '100%',
  },
  avatarText: {
    color: theme.onAccent,
    fontSize: 24,
    fontWeight: theme.heavyWeight,
  },
  title: {
    color: theme.text,
    fontSize: 28,
    fontWeight: '700',
  },
  subtitle: {
    color: theme.secondaryText,
    marginTop: 8,
  },
  metrics: {
    marginTop: 16,
    gap: 4,
  },
  trailList: {
    gap: 10,
  },
  metricLabel: {
    color: theme.text,
    marginBottom: 4,
  },
  cta: {
    marginTop: 20,
    backgroundColor: theme.primary,
    borderRadius: theme.radius,
    alignItems: 'center',
    paddingVertical: 12,
  },
  secondary: {
    marginTop: 20,
    backgroundColor: theme.surfaceMuted,
  },
  followingButton: {
    backgroundColor: theme.primary,
  },
  ctaText: {
    color: theme.onPrimary,
    fontWeight: '700',
  },
  sectionTitle: {
    marginTop: 20,
    marginBottom: 6,
    color: theme.text,
    fontWeight: '700',
    fontSize: 18,
  },
  card: {
    backgroundColor: theme.surfaceRaised,
    borderRadius: theme.radius,
    padding: 14,
    marginBottom: 12,
  },
  checkinPhoto: {
    width: '100%',
    aspectRatio: 1.55,
    borderRadius: theme.radius,
    marginBottom: 10,
    backgroundColor: theme.background,
  },
  cardHeader: {
    color: theme.text,
    fontWeight: '700',
    fontSize: 18,
  },
  cardTag: {
    color: theme.link,
    marginTop: 6,
    marginBottom: 2,
  },
  cardMeta: {
    color: theme.secondaryText,
    marginTop: 4,
  },
  note: {
    color: theme.secondaryText,
    marginTop: 8,
  },
});
