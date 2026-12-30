import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useAdaptiveScreen } from '@/src/components/useAdaptiveScreen';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { View, StyleSheet, Text, Alert, Platform, Keyboard, Share, TextInput, ScrollView, ActivityIndicator, Image as RNImage } from 'react-native';
import { AppTouchable as TouchableOpacity } from '@/src/components/AppTouchable';
import { useRouter } from 'expo-router';
import { ImagePlus, X } from 'lucide-react-native';
import { useWebPullToRefresh } from '@/src/components/useWebPullToRefresh';
import { getCurrentProfile, getFollowCounts, getPassportSummary, setProfileCreatorRole, updateProfileIdentity } from '@/src/lib/hoppin';
import { getAuthState, isAuthAvailable, signOut as signOutUser } from '@/src/lib/auth';
import { uploadHoppinMediaUri } from '@/src/lib/media';
import type { Profile as HoppinProfile } from '@/src/types/hoppin';

export default function Profile() {
  const { theme, styles } = useThemedStyles(makeStyles);
  const adaptive = useAdaptiveScreen('tab', 720);
  const router = useRouter();
  const isMountedRef = useRef(false);
  const [me, setMe] = useState<HoppinProfile | null>(null);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);
  const [checkins, setCheckins] = useState(0);
  const [accountEmail, setAccountEmail] = useState<string>();
  const [savingRole, setSavingRole] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [isEditingIdentity, setIsEditingIdentity] = useState(false);
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const loadProfile = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    if (mode === 'refresh') {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setLoadError(undefined);

    try {
      const authState = await getAuthState();
      if (isMountedRef.current) {
        setAccountEmail(authState.user?.email ?? undefined);
        setIsSignedIn(Boolean(authState.session));
      }

      const current = await getCurrentProfile();
      const [counts, summary] = await Promise.all([
        getFollowCounts(current.id),
        getPassportSummary(current.id),
      ]);

      if (!isMountedRef.current) {
        return;
      }

      setMe(current);
      setFollowers(counts.followers);
      setFollowing(counts.following);
      setCheckins(summary.checkinsCount);
      setDisplayName(current.displayName);
      setUsername(current.username);
      setAvatarUrl(current.avatarUrl ?? '');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load profile data right now.';
      if (isMountedRef.current) {
        setLoadError(message);
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    void loadProfile();

    return () => {
      isMountedRef.current = false;
    };
  }, [loadProfile]);

  const refreshProfile = useCallback(() => {
    void loadProfile('refresh');
  }, [loadProfile]);
  const { refreshControl, webPullHandlers, webRefreshIndicator } = useWebPullToRefresh({
    enabled: !isEditingIdentity,
    onRefresh: refreshProfile,
    refreshing: isRefreshing,
    tintColor: theme.link,
  });

  const shareProfile = useCallback(async () => {
    if (!me) return;
    const profileLink = typeof window !== 'undefined' ? `${window.location.origin}/user/${me.username}` : `hoppin://user/${me.username}`;

    try {
      await Share.share({
        message: `Check out ${me.displayName} on Hoppin: ${profileLink}`,
      });
    } catch {
      Alert.alert('Share unavailable', 'Unable to open the share sheet right now.');
    }
  }, [me]);

  const toggleCreatorRole = async () => {
    if (!me) return;
    try {
      setSavingRole(true);
      const next = await setProfileCreatorRole(me.id, !me.isCreator);
      setMe(next);
    } catch {
      Alert.alert('Role update failed', 'Could not update your creator role right now.');
    } finally {
      setSavingRole(false);
    }
  };

  const saveIdentity = async () => {
    if (!me) return;
    if (!canSaveIdentity) {
      return;
    }

    if (!displayName.trim() || !username.trim()) {
      Alert.alert('Profile incomplete', 'Add both a display name and handle.');
      return;
    }

    try {
      setSavingIdentity(true);
      const uploadedAvatarUrl = avatarUrl.trim()
        ? await uploadHoppinMediaUri({ ownerId: me.id, kind: 'avatars', uri: avatarUrl })
        : null;
      const next = await updateProfileIdentity(me.id, { displayName, username, avatarUrl: uploadedAvatarUrl });
      setMe(next);
      setDisplayName(next.displayName);
      setUsername(next.username);
      setAvatarUrl(next.avatarUrl ?? '');
      setIsEditingIdentity(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save your profile right now.';
      Alert.alert('Profile update failed', message);
    } finally {
      setSavingIdentity(false);
    }
  };

  const pickAvatar = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.82,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      setAvatarUrl(result.assets[0].uri);
    }
  };

  const signOut = async () => {
    if (isSigningOut) {
      return;
    }

    try {
      setIsSigningOut(true);
      await signOutUser();
      router.replace('/');
    } catch {
      setIsSigningOut(false);
      Alert.alert('Sign out failed', 'Please try again.');
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.link} />
        <Text style={styles.loadingTitle}>Loading your profile</Text>
      </View>
    );
  }

  if (!me) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>Could not load your profile</Text>
        <Text style={styles.errorText}>{loadError ?? 'Profile data was unavailable.'}</Text>
        <TouchableOpacity style={styles.cta} onPress={() => void loadProfile()}>
          <Text style={styles.ctaText}>Retry</Text>
        </TouchableOpacity>
        {isSignedIn ? (
          <TouchableOpacity style={[styles.cta, styles.secondary, isSigningOut ? styles.disabled : undefined]} onPress={signOut} disabled={isSigningOut}>
            <Text style={[styles.ctaText, {color: theme.text}]}>{isSigningOut ? 'Signing out...' : 'Sign out'}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.cta, styles.secondary]} onPress={() => router.push('/auth')}>
            <Text style={[styles.ctaText, {color: theme.text}]}>Sign in</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const normalizedDisplayName = displayName.trim();
  const normalizedUsername = username.trim().replace(/^@+/, '').toLowerCase();
  const normalizedAvatarUrl = avatarUrl.trim();
  const hasIdentityChanges =
    normalizedDisplayName !== me.displayName ||
    normalizedUsername !== me.username.toLowerCase() ||
    normalizedAvatarUrl !== (me.avatarUrl ?? '');
  const canSaveIdentity = Boolean(normalizedDisplayName && normalizedUsername && hasIdentityChanges && !savingIdentity);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      style={styles.container}
      contentContainerStyle={[styles.content, adaptive.contentStyle]} onLayout={adaptive.onLayout}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={refreshControl}
      {...webPullHandlers}
    >
      {webRefreshIndicator}
      <View style={styles.header}>
        <View style={styles.avatar}>
          {me.avatarUrl ? (
            <RNImage source={{ uri: me.avatarUrl }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarText}>{me.displayName.slice(0, 1).toUpperCase()}</Text>
          )}
        </View>
        <View style={styles.headerCopy}>
          <Text accessibilityRole="header" style={[styles.title, Platform.OS === "ios" && {fontSize: 22, fontWeight: "600"}]}>{me.displayName}</Text>
          <Text style={styles.subtitle}>@{me.username} · {me.isCreator ? 'creator' : 'explorer'}</Text>
        </View>
      </View>

      {Platform.OS === "web" ? <Text style={styles.socialLine}>{checkins} stamps · {following} following · {followers} followers</Text> : <View style={styles.metrics}>
        <View style={styles.metricCard}>
          <Text style={styles.metricValue}>{checkins}</Text>
          <Text style={styles.metricLabel}>Check-ins</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricValue}>{following}</Text>
          <Text style={styles.metricLabel}>Following</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricValue}>{followers}</Text>
          <Text style={styles.metricLabel}>Followers</Text>
        </View>
      </View>}
      {loadError ? <Text style={styles.errorText}>{loadError}</Text> : null}

      <View style={styles.panel}>
        <View style={styles.panelHeader}>
          <Text style={styles.panelTitle}>{Platform.OS === "web" ? "Make it yours" : "Profile identity"}</Text>
          <TouchableOpacity
            style={styles.textButton}
            onPress={() => {
              if (!isEditingIdentity) { setIsEditingIdentity(true); return; }
              const discard = () => {
                Keyboard.dismiss();
                setDisplayName(me.displayName);
                setUsername(me.username);
                setAvatarUrl(me.avatarUrl ?? '');
                setIsEditingIdentity(false);
              };
              if (!hasIdentityChanges) { discard(); return; }
              if (Platform.OS === 'web') {
                if (window.confirm('Discard unsaved profile changes?')) discard();
                return;
              }
              Alert.alert('Discard profile changes?', 'Your unsaved edits will be lost.', [
                {text: 'Keep editing', style: 'cancel'},
                {text: 'Discard', style: 'destructive', onPress: discard},
              ], {cancelable: true});
            }}
            disabled={savingIdentity}
          >
            <Text style={styles.textButtonLabel}>{isEditingIdentity ? 'Cancel' : 'Edit'}</Text>
          </TouchableOpacity>
        </View>
        {isEditingIdentity ? (
          <View style={styles.identityForm}>
            <View style={styles.avatarEditRow}>
              <View style={styles.avatarPreview}>
                {avatarUrl ? (
                  <RNImage source={{ uri: avatarUrl }} style={styles.avatarImage} />
                ) : (
                  <Text style={styles.avatarText}>{displayName.trim().slice(0, 1).toUpperCase() || 'H'}</Text>
                )}
              </View>
              <View style={styles.avatarActions}>
                <TouchableOpacity style={styles.avatarButton} onPress={pickAvatar} disabled={savingIdentity}>
                  <ImagePlus color={theme.link} size={17} />
                  <Text style={styles.avatarButtonText}>{avatarUrl ? 'Change photo' : 'Add photo'}</Text>
                </TouchableOpacity>
                {avatarUrl ? (
                  <TouchableOpacity style={styles.avatarClearButton} onPress={() => setAvatarUrl('')} disabled={savingIdentity}>
                    <X color={theme.secondaryText} size={16} />
                    <Text style={styles.avatarClearText}>Remove</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
            <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
              autoCapitalize="words"
              editable={!savingIdentity}
              accessibilityLabel="Display name"
              placeholder="Display name"
              placeholderTextColor={theme.placeholder}
              style={styles.input}
              value={displayName}
              onChangeText={setDisplayName}
            />
            <View style={styles.handleRow}>
              <Text style={styles.handlePrefix}>@</Text>
              <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
                autoCapitalize="none"
                editable={!savingIdentity}
                accessibilityLabel="Profile handle"
                placeholder="handle"
                placeholderTextColor={theme.placeholder}
                style={[styles.input, styles.handleInput]}
                value={username}
                onChangeText={setUsername}
              />
            </View>
            <TouchableOpacity style={[styles.cta, !canSaveIdentity ? styles.disabled : undefined]} onPress={saveIdentity} disabled={!canSaveIdentity}>
              <Text style={styles.ctaText}>{savingIdentity ? 'Saving…' : 'Save profile'}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.identitySummary}>
            {Platform.OS === "web" ? <Text style={styles.identityMuted}>Your name and photo accompany your shared trails and stamps.</Text> : <><Text style={styles.identityText}>{me.displayName}</Text><Text style={styles.identityMuted}>@{me.username}</Text></>}
          </View>
        )}
      </View>

      <TouchableOpacity style={styles.cta} onPress={shareProfile}>
        <Text style={styles.ctaText}>Share public profile</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.cta, styles.secondary, savingRole ? styles.disabled : undefined]}
        onPress={toggleCreatorRole}
        disabled={savingRole}
      >
        <Text style={[styles.ctaText, {color: theme.text}]}>
          {savingRole ? 'Saving…' : me.isCreator ? 'Set as explorer profile' : 'Set as creator profile'}
        </Text>
      </TouchableOpacity>
      {isAuthAvailable ? (
        <>
          <Text style={styles.emailText}>
            {isSignedIn
              ? accountEmail
                ? `Synced as ${accountEmail}`
                : 'Synced with your Hoppin account'
              : 'Sign in to sync shared profile data'}
          </Text>
          {!isSignedIn ? (
            <TouchableOpacity style={[styles.cta, styles.secondary]} onPress={() => router.push('/auth')}>
              <Text style={[styles.ctaText, {color: theme.text}]}>Sign in to sync</Text>
            </TouchableOpacity>
          ) : null}
        </>
      ) : (
        <>
          <Text style={styles.emailText}>Sample passport. Sign-in is not available in this preview.</Text>
          <TouchableOpacity style={[styles.cta, styles.secondary]} onPress={() => router.push('/auth')}>
            <Text style={[styles.ctaText, {color: theme.text}]}>Sign in or create account</Text>
          </TouchableOpacity>
        </>
      )}
      {isAuthAvailable && isSignedIn ? (
        <>
          <TouchableOpacity style={[styles.cta, styles.secondary, isSigningOut ? styles.disabled : undefined]} onPress={signOut} disabled={isSigningOut}>
            <Text style={[styles.ctaText, {color: theme.text}]}>{isSigningOut ? 'Signing out...' : 'Sign out'}</Text>
          </TouchableOpacity>
        </>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.background,
    padding: 24,
  },
  loadingTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: theme.heavyWeight,
    marginTop: 12,
  },
  errorTitle: {
    color: theme.text,
    fontSize: 20,
    fontWeight: theme.heavyWeight,
    textAlign: 'center',
  },
  errorText: {
    color: theme.secondaryText,
    lineHeight: 20,
    marginTop: 8,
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
  socialLine: {fontSize:16,color:theme.secondaryText,marginTop:18,marginBottom:16},
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: theme.accentContainer,
    borderRadius: theme.platform === "web" ? 48 : theme.radius,
    height: theme.platform === "web" ? 96 : 58,
    justifyContent: 'center',
    overflow: 'hidden',
    width: theme.platform === "web" ? 96 : 58,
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
  headerCopy: {
    flex: 1,
  },
  title: {
    color: theme.text,
    fontSize: theme.platform === 'web' ? 42 : 28,
    fontWeight: theme.platform === 'web' ? '400' : '800',
    ...(theme.platform === 'web' ? {fontFamily:'Georgia',letterSpacing:-1} : {}),
  },
  subtitle: {
    color: theme.secondaryText,
    marginTop: 8,
  },
  metrics: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  metricCard: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: 1,
    flex: 1,
    minHeight: 72,
    padding: 10,
  },
  metricValue: {
    color: theme.text,
    fontSize: 24,
    fontWeight: theme.heavyWeight,
  },
  metricLabel: {
    color: theme.secondaryText,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
  },
  panel: {
    backgroundColor: theme.platform === "web" ? theme.background : theme.surface,
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: theme.platform === "web" ? 0 : 1,
    marginTop: 18,
    padding: theme.platform === "web" ? 0 : 12,
  },
  panelHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  panelTitle: {
    color: theme.text,
    fontSize: 16,
    fontWeight: '800',
  },
  textButton: {
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: 1,
    minWidth: 72,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  textButtonLabel: {
    color: theme.link,
    fontWeight: '800',
    textAlign: 'center',
  },
  identityForm: {
    gap: 10,
    marginTop: 12,
  },
  avatarEditRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  avatarPreview: {
    alignItems: 'center',
    backgroundColor: theme.accentContainer,
    borderRadius: theme.radius,
    height: 64,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 64,
  },
  avatarActions: {
    flex: 1,
    gap: 8,
  },
  avatarButton: {
    alignItems: 'center',
    borderColor: theme.borderStrong,
    borderRadius: theme.radius,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    padding: 10,
  },
  avatarButtonText: {
    color: theme.link,
    fontWeight: '800',
  },
  avatarClearButton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    padding: 8,
  },
  avatarClearText: {
    color: theme.secondaryText,
    fontWeight: '800',
  },
  identitySummary: {
    gap: 4,
    marginTop: 12,
  },
  identityText: {
    color: theme.text,
    fontSize: 16,
    fontWeight: '800',
  },
  identityMuted: {
    color: theme.secondaryText,
  },
  input: {
    fontSize: 16,
    backgroundColor: theme.surfaceRaised,
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: 1,
    color: theme.text,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  handleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  handlePrefix: {
    color: theme.link,
    fontSize: 18,
    fontWeight: theme.heavyWeight,
    width: 18,
  },
  handleInput: {
    flex: 1,
  },
  cta: {
    backgroundColor: theme.primary,
    borderRadius: theme.radius,
    alignItems: 'center',
    marginTop: 16,
    paddingVertical: 12,
  },
  ctaText: {
    color: theme.onPrimary,
    fontWeight: '700',
  },
  secondary: {
    marginTop: 12,
    backgroundColor: theme.surfaceMuted,
  },
  emailText: {
    marginTop: 16,
    color: theme.secondaryText,
    textAlign: 'center',
  },
  disabled: {
    opacity: 0.6,
  },
});
