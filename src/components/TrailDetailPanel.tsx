import { TrailCover } from '@/src/components/EditorialCover';
import { ExperienceIcon } from '@/src/components/ExperienceIcon';
import { ExperienceBadge } from '@/src/components/ExperienceBadge';
import { useTaskDismiss } from "@/src/components/useTaskDismiss";
import { dismissTask } from '@/src/lib/taskNavigation';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useAdaptiveScreen } from '@/src/components/useAdaptiveScreen';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppTouchable as TouchableOpacity } from '@/src/components/AppTouchable';
import { Stack, useRouter } from 'expo-router';
import { ArrowDown, ArrowLeft, ArrowUp, MapPin, Pencil, Trash2 } from 'lucide-react-native';
import {
  checkinVisibilityLabel,
  deleteTrail,
  getCurrentProfile,
  getTrail,
  removeTrailItem,
  reorderTrailItems,
  updateTrail,
} from '@/src/lib/hoppin';
import { resolveProtectedRoute, shouldRouteErrorToAuth } from '@/src/lib/sessionRouting';
import { PrivacyLevel, Profile, Trail } from '@/src/types/hoppin';

const privacyOptions: PrivacyLevel[] = ['private', 'followers', 'public'];

function itemTitle(item: Trail['items'][number]): string {
  if (item.kind === 'checkin') return item.checkin?.experience.name ?? item.title ?? 'Stamped experience';
  return item.title ?? item.venue?.name ?? item.city?.city ?? 'Planned stop';
}

function itemMeta(item: Trail['items'][number]): string {
  if (item.kind === 'checkin') {
    const checkin = item.checkin;
    if (!checkin) {
      if (item.city) return `${item.city.city}, ${item.city.country}`;
      return item.checkedAt ? 'Stamped experience' : 'Stamp';
    }
    if (checkin.scope === 'venue' && checkin.venue) {
      return `${checkin.venue.name} - ${checkin.venue.city}`;
    }
    if (checkin.city) {
      return `${checkin.city.city}, ${checkin.city.country}`;
    }
    return 'Passport stamp';
  }

  if (item.venue) return `${item.venue.city}, ${item.venue.country}`;
  if (item.city) return `${item.city.city}, ${item.city.country}`;
  return 'Planned place';
}

export function TrailDetailPanel({ trailId, embedded = false, compactDetail = false, onTrailChanged, onTrailDeleted, onDraftState, onClose }: {
  trailId?: string; embedded?: boolean; compactDetail?: boolean;
  onTrailChanged?: (trail: Trail) => void; onTrailDeleted?: (id: string) => void;
  onDraftState?: (dirty: boolean, busy: boolean) => void; onClose?: () => void;
}) {
  const { theme, styles } = useThemedStyles(makeStyles);
  const adaptive = useAdaptiveScreen('header', 760);
  const router = useRouter();
  const isMountedRef = useRef(false);
  const [trail, setTrail] = useState<Trail | null>(null);
  const [me, setMe] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftPrivacy, setDraftPrivacy] = useState<PrivacyLevel>('private');
  const [isRouteReady, setIsRouteReady] = useState(false);
  const [routeError, setRouteError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async (preserveDraft = false) => {
    if (!trailId || !isRouteReady) return;
    setIsLoading(true);
    try {
      const [profile, nextTrail] = await Promise.all([getCurrentProfile(), getTrail(trailId)]);
      if (!isMountedRef.current) return;
      setMe(profile);
      setTrail(nextTrail);
      if (preserveDraft && nextTrail) onTrailChanged?.(nextTrail);
      if (!preserveDraft) {
        setDraftTitle(nextTrail?.title ?? '');
        setDraftDescription(nextTrail?.description ?? '');
        setDraftPrivacy(nextTrail?.privacy ?? 'private');
      }
    } catch {
      if (isMountedRef.current) {
        setTrail(null);
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [isRouteReady, trailId, onTrailChanged]);

  useEffect(() => {
    isMountedRef.current = true;
    void load();
    return () => {
      isMountedRef.current = false;
    };
  }, [load]);

  useEffect(() => {
    let mounted = true;

    const resolve = async () => {
      setRouteError(false);
      try {
        const route = await resolveProtectedRoute();
        if (!mounted) return;

        if (route.status === 'redirect') {
          const returnTo = trailId ? `/trail/${trailId}` : '/passport';
          if (route.destination === '/onboarding') {
            router.replace({ pathname: '/onboarding', params: { returnTo } });
            return;
          }

          router.replace(route.destination === '/auth' ? { pathname: '/auth', params: { returnTo } } : route.destination);
          return;
        }

        setIsRouteReady(true);
      } catch {
        const shouldUseAuth = await shouldRouteErrorToAuth();
        if (!mounted) return;

        if (shouldUseAuth) {
          router.replace({ pathname: '/auth', params: { returnTo: trailId ? `/trail/${trailId}` : '/passport' } });
          return;
        }

        setRouteError(true);
        setIsLoading(false);
      }
    };

    void resolve();

    return () => {
      mounted = false;
    };
  }, [attempt, router, trailId]);

  const isOwner = Boolean(me && trail && me.id === trail.profileId);
  const hasChanges = useMemo(() => {
    if (!trail) return false;
    return (
      draftTitle.trim() !== trail.title ||
      draftDescription.trim() !== (trail.description ?? '') ||
      draftPrivacy !== trail.privacy
    );
  }, [draftDescription, draftPrivacy, draftTitle, trail]);

  const task = useTaskDismiss('/passport', isEditing && hasChanges, isSaving, 'Discard trail edits?');
  useLayoutEffect(() => { onDraftState?.(isEditing && hasChanges, isSaving); }, [isEditing, hasChanges, isSaving, onDraftState]);
  useLayoutEffect(() => () => onDraftState?.(false, false), [onDraftState]);
  const toggleEdit = () => {
    if (isSaving) return;
    if (!isEditing) { setIsEditing(true); return; }
    const discard = () => {
      Keyboard.dismiss();
      setDraftTitle(trail?.title ?? '');
      setDraftDescription(trail?.description ?? '');
      setDraftPrivacy(trail?.privacy ?? 'private');
      setIsEditing(false);
    };
    if (!hasChanges) { discard(); return; }
    if (Platform.OS === 'web') {
      if (window.confirm('Discard unsaved trail edits?')) discard();
      return;
    }
    Alert.alert('Discard trail edits?', 'Your unsaved title, description and visibility edits will be lost.', [
      {text: 'Keep editing', style: 'cancel'},
      {text: 'Discard', style: 'destructive', onPress: discard},
    ], {cancelable: true});
  };

  const saveEdits = async () => {
    if (!trail || !isOwner || !hasChanges || isSaving) return;
    setIsSaving(true);
    try {
      const updated = await updateTrail(trail.id, {
        title: draftTitle,
        description: draftDescription,
        privacy: draftPrivacy,
      });
      setTrail(updated);
      onTrailChanged?.(updated);
      setDraftTitle(updated.title);
      setDraftDescription(updated.description ?? '');
      setDraftPrivacy(updated.privacy);
      Keyboard.dismiss();
      setIsEditing(false);
    } catch {
      Alert.alert('Trail not updated', 'Could not save trail changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteCurrentTrail = async () => {
    if (!trail || !isOwner) return;
    Alert.alert('Delete trail?', 'This removes the trail but keeps the original stamps.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setIsSaving(true);
          void deleteTrail(trail.id)
            .then(() => task.complete(() => embedded ? onTrailDeleted?.(trail.id) : dismissTask(router, '/passport')))
            .catch(() => Alert.alert('Trail not deleted', 'Could not delete this trail.')).finally(() => setIsSaving(false));
        },
      },
    ]);
  };

  const removeItem = async (itemId: string) => {
    if (!trail || !isOwner || isSaving) return;
    setIsSaving(true);
    try {
      await removeTrailItem(trail.id, itemId);
      await load(true);
    } catch {
      Alert.alert('Item not removed', 'Could not remove this trail stop.');
    } finally { setIsSaving(false); }
  };

  const moveItem = async (index: number, direction: -1 | 1) => {
    if (!trail || !isOwner || isSaving) return;
    const next = [...trail.items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setIsSaving(true);
    try {
      const updated = await reorderTrailItems(trail.id, next.map((item) => item.id));
      setTrail(updated);
      onTrailChanged?.(updated);
    } catch {
      Alert.alert('Order not saved', 'Could not reorder this trail.');
    } finally { setIsSaving(false); }
  };

  if (routeError) {
    return (
      <View style={styles.loadingWrap}>
        <Text style={styles.errorTitle}>Could not load trail</Text>
        <Text style={styles.errorText}>Your session is active, but Hoppin could not load the trail state.</Text>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => {
            setIsRouteReady(false);
            setRouteError(false);
            setIsLoading(true);
            setAttempt((current) => current + 1);
          }}
        >
          <Text style={styles.secondaryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!isRouteReady || isLoading) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={theme.link} />
      </View>
    );
  }

  if (!trail) {
    return (
      <View style={styles.loadingWrap}>
        <Text style={styles.emptyTitle}>Trail not found.</Text>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => embedded && !compactDetail ? void load() : embedded ? onClose?.() : router.replace('/passport')}>
          <Text style={styles.secondaryButtonText}>{embedded && !compactDetail ? 'Retry' : 'Back to Trails'}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior={embedded ? "never" : "automatic"} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={styles.container} contentContainerStyle={embedded ? [styles.embeddedContent] : [styles.content, adaptive.contentStyle]} onLayout={adaptive.onLayout}>
      {!embedded && adaptive.native && <Stack.Screen options={{ title: Platform.OS === "ios" ? trail.title : "Trail", headerLargeTitle: Platform.OS === "ios", ...(router.canGoBack() ? {} : { headerLeft: () => <TouchableOpacity accessibilityLabel="Back to Trails" onPress={() => dismissTask(router, "/passport")} style={{justifyContent:"center",alignItems:"center"}}><ArrowLeft color={theme.text} size={22}/></TouchableOpacity> }), headerRight: isOwner ? () => <TouchableOpacity accessibilityLabel={isEditing ? "Cancel editing" : "Edit trail"} style={{ paddingHorizontal: 8, justifyContent: "center", alignItems: "center" }} onPress={toggleEdit} disabled={isSaving}><Text style={{ fontSize: 16, color: theme.primary, fontWeight: "600" }}>{isEditing ? "Cancel" : "Edit"}</Text></TouchableOpacity> : undefined }} />}
      {embedded ? (
        <View style={styles.inlineHeader}>
          {compactDetail ? <TouchableOpacity accessibilityLabel="Back to Trails" style={styles.iconButton} onPress={onClose}>
            <ArrowLeft color={theme.text} size={22}/>
          </TouchableOpacity> : null}
          <Text accessibilityRole="header" style={[styles.title, styles.inlineTitle]}>{trail.title}</Text>
          {isOwner ? <TouchableOpacity accessibilityLabel={isEditing ? "Cancel editing" : "Edit trail"} onPress={toggleEdit} disabled={isSaving} style={styles.inlineEdit}>
            <Text style={styles.inlineEditText}>{isEditing ? "Cancel" : "Edit"}</Text>
          </TouchableOpacity> : null}
        </View>
      ) : (
        <View style={[styles.topRow, adaptive.native && !isEditing && {display: "none"}]}>
          {!adaptive.native ? (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" style={styles.iconButton} onPress={() => dismissTask(router, '/passport')}>
              <ArrowLeft color={theme.secondaryText} size={20} />
            </TouchableOpacity>
          ) : <View />}
          {isOwner && (!adaptive.native || isEditing) ? (
            <View style={styles.ownerActions}>
              {!adaptive.native ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Edit trail" style={styles.iconButton} onPress={toggleEdit} disabled={isSaving}>
                <Pencil color={theme.link} size={18} />
              </TouchableOpacity> : null}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Delete trail" style={styles.iconButton} onPress={deleteCurrentTrail} disabled={isSaving}>
                <Trash2 color={theme.danger} size={18} />
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      )}
      <View style={styles.hero}>
        {Platform.OS === "web" && !isEditing ? <TrailCover trail={trail} style={{height:220,marginBottom:14}}/> : null}
        <View style={{flexDirection:"row", alignItems:"center", gap:8}}><ExperienceBadge category={trail.category} /><Text style={styles.kicker}>{checkinVisibilityLabel(trail.privacy)}</Text></View>
        {isEditing ? (
          <>
            <TextInput accessibilityLabel="Trail title" keyboardAppearance={theme.isDark ? "dark" : "light"} value={draftTitle} onChangeText={setDraftTitle} style={styles.titleInput} />
            <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
              value={draftDescription}
              onChangeText={setDraftDescription}
              accessibilityLabel="Trail description"
              placeholder="Description"
              placeholderTextColor={theme.placeholder}
              style={[styles.input, styles.descriptionInput]}
              multiline
            />
            <View style={styles.privacyRow}>
              {privacyOptions.map((option) => {
                const active = draftPrivacy === option;
                return (
                  <TouchableOpacity
                    key={option}
                    accessibilityState={{selected:active}}
                    style={[styles.privacyChip, active ? styles.privacyChipActive : undefined]}
                    onPress={() => setDraftPrivacy(option)}
                  >
                    <Text style={[styles.privacyChipText, active ? styles.privacyChipTextActive : undefined]}>
                      {checkinVisibilityLabel(option)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity style={[styles.saveButton, !hasChanges ? styles.disabledButton : undefined]} onPress={saveEdits} disabled={!hasChanges || isSaving}>
              <Text style={styles.saveButtonText}>{isSaving ? 'Saving...' : 'Save changes'}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            {!embedded && Platform.OS !== "ios" ? <Text accessibilityRole="header" style={styles.title}>{trail.title}</Text> : null}
            {trail.description ? <Text style={styles.subtitle}>{trail.description}</Text> : null}
          </>
        )}
        <Text style={styles.ownerText}>
          {trail.owner?.displayName ?? (isOwner ? me?.displayName : 'Hoppin creator')} - {trail.itemCount} {trail.itemCount === 1 ? 'stop' : 'stops'}
        </Text>
      </View>

      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Stops</Text>
        {!trail.items.length ? (
          <Text style={styles.emptyText}>This trail is an empty private draft.</Text>
        ) : (
          trail.items.map((item, index) => (
            <View key={item.id} style={[styles.itemCard, adaptive.narrow && styles.compactItem]}>
              <View style={styles.itemIndex}>
                <Text style={styles.itemIndexText}>{index + 1}</Text>
              </View>
              <View style={styles.itemIcon}>
                {item.kind === 'checkin' ? <ExperienceIcon category={item.checkin?.experience.category ?? item.experience?.category} color={theme.accent} size={17}/> : <MapPin color={theme.link} size={17} />}
              </View>
              <View style={styles.itemCopy}>
                <Text style={styles.itemTitle}>{itemTitle(item)}</Text>
                <Text style={styles.itemMeta}>{itemMeta(item)}</Text>
                {item.note ? <Text style={styles.itemNote}>{item.note}</Text> : null}
              </View>
              {isOwner && isEditing ? (
                <View style={[styles.itemActions, adaptive.narrow && styles.compactItemActions]}>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Move stop up" disabled={isSaving || index === 0} style={[styles.smallIconButton, index === 0 && { opacity: 0.35 }]} onPress={() => moveItem(index, -1)}>
                    <ArrowUp color={theme.secondaryText} size={15} />
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Move stop down" disabled={isSaving || index === trail.items.length - 1} style={[styles.smallIconButton, index === trail.items.length - 1 && { opacity: 0.35 }]} onPress={() => moveItem(index, 1)}>
                    <ArrowDown color={theme.secondaryText} size={15} />
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Remove stop" style={styles.smallIconButton} onPress={() => removeItem(item.id)} disabled={isSaving}>
                    <Trash2 color={theme.danger} size={15} />
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          ))
        )}
      </View>
      {embedded && isOwner && isEditing ? <TouchableOpacity accessibilityLabel="Delete trail" onPress={deleteCurrentTrail} disabled={isSaving} style={styles.inlineDelete}>
        <Trash2 color={theme.danger} size={19}/><Text style={styles.inlineDeleteText}>Delete trail</Text>
      </TouchableOpacity> : null}
    </ScrollView>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  embeddedContent: { paddingHorizontal: 16, paddingVertical: 12, gap: 16, width: '100%' },
  inlineHeader: {flexDirection:'row',alignItems:'flex-start',gap:12},
  inlineTitle: {flex:1,minWidth:0,fontSize:30},
  inlineEdit: {alignItems:'center',justifyContent:'center',paddingHorizontal:14,borderRadius:24,backgroundColor:theme.primaryContainer},
  inlineEditText: {color:theme.onPrimaryContainer,fontWeight:'600'},
  inlineDelete: {flexDirection:'row',gap:8,alignSelf:'flex-start',alignItems:'center',paddingHorizontal:12},
  inlineDeleteText: {color:theme.danger,fontWeight:'600'},
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  content: {
    padding: 16,
    paddingTop: 48,
    paddingBottom: 32,
    gap: 14,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: theme.background,
    padding: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ownerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.surface,
  },
  hero: {
    gap: 9,
  },
  kicker: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    borderRadius: 999,
    backgroundColor: theme.linkContainer,
    color: theme.link,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 12,
    fontWeight: theme.heavyWeight,
    textTransform: 'uppercase',
  },
  title: {
    ...(theme.platform === "web" ? {fontFamily:"Georgia"} : {}),
    color: theme.text,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: theme.platform === "web" ? "400" : theme.heavyWeight,
  },
  subtitle: {
    color: theme.secondaryText,
    fontSize: 15,
    lineHeight: 22,
  },
  ownerText: {
    color: theme.secondaryText,
    fontWeight: '700',
  },
  card: {
    borderWidth: theme.platform === "web" ? 0 : 1,
    borderColor: theme.border,
    backgroundColor: theme.platform === "web" ? theme.background : theme.surfaceRaised,
    borderRadius: theme.radius,
    padding: theme.platform === "web" ? 0 : 12,
    gap: 10,
  },
  sectionTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: theme.heavyWeight,
  },
  emptyTitle: {
    color: theme.text,
    fontSize: 20,
    fontWeight: theme.heavyWeight,
  },
  errorTitle: {
    color: theme.text,
    fontSize: 20,
    fontWeight: theme.heavyWeight,
  },
  errorText: {
    color: theme.secondaryText,
    lineHeight: 20,
    textAlign: 'center',
  },
  emptyText: {
    color: theme.secondaryText,
    lineHeight: 20,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: theme.radius,
    backgroundColor: theme.surface,
    padding: 10,
  },
  itemIndex: {
    width: 28,
    height: 28,
    borderRadius: theme.radius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.linkContainer,
  },
  itemIndexText: {
    color: theme.link,
    fontWeight: theme.heavyWeight,
  },
  itemIcon: {
    width: 28,
    alignItems: 'center',
  },
  itemCopy: {
    flex: 1,
  },
  itemTitle: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
  },
  itemMeta: {
    color: theme.secondaryText,
    marginTop: 3,
    fontSize: 12,
  },
  itemNote: {
    color: theme.secondaryText,
    marginTop: 6,
    lineHeight: 18,
  },
  itemActions: {
    flexDirection: 'row',
    gap: 4,
  },
  compactItem: { flexWrap: 'wrap' },
  compactItemActions: { width: '100%', justifyContent: 'flex-end' },
  smallIconButton: {
    width: 48,
    height: 48,
    borderRadius: theme.radius,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  input: {
    fontSize: 16,
    minHeight: 44,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.background,
    color: theme.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontWeight: '800',
  },
  titleInput: {
    minHeight: 52,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    backgroundColor: theme.background,
    color: theme.text,
    paddingHorizontal: 12,
    fontSize: 24,
    fontWeight: theme.heavyWeight,
  },
  descriptionInput: {
    minHeight: 82,
    textAlignVertical: 'top',
  },
  privacyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  privacyChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  privacyChipActive: {
    backgroundColor: theme.primaryContainer,
    borderColor: theme.primary,
  },
  privacyChipText: {
    color: theme.secondaryText,
    fontWeight: theme.heavyWeight,
  },
  privacyChipTextActive: {
    color: theme.onPrimaryContainer,
  },
  saveButton: {
    minHeight: 46,
    borderRadius: theme.radius,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: theme.onPrimary,
    fontWeight: theme.heavyWeight,
  },
  disabledButton: {
    opacity: 0.55,
  },
  secondaryButton: {
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  secondaryButtonText: {
    color: theme.link,
    fontWeight: theme.heavyWeight,
  },
});
