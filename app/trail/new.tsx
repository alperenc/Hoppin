import { countLabel } from '@/src/lib/countLabel';
import { experienceCapabilities, type ExperienceCapabilities } from '@/src/lib/experiences';
import { CategoryPicker, type CategoryFilter } from '@/src/components/CategoryPicker';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useAdaptiveScreen } from '@/src/components/useAdaptiveScreen';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppTouchable as TouchableOpacity } from '@/src/components/AppTouchable';
import { TaskCloseButton } from '@/src/components/TaskCloseButton';
import { useTaskDismiss } from '@/src/components/useTaskDismiss';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowDown, ArrowUp, MapPin, Plus, Route, Trash2 } from 'lucide-react-native';
import {
  checkinVisibilityLabel,
  createTrail,
  getCurrentProfile,
  getExperienceCapabilities,
  listProfileCheckins,
  listVenueOrCityHints,
} from '@/src/lib/hoppin';
import { resolveProtectedRoute, shouldRouteErrorToAuth } from '@/src/lib/sessionRouting';
import { Checkin, CreateTrailItemInput, LocationHint, PrivacyLevel, Profile, Venue } from '@/src/types/hoppin';

type DraftTrailItem = {
  key: string;
  input: CreateTrailItemInput;
  label: string;
  meta: string;
};

const privacyOptions: Array<{ value: PrivacyLevel; label: string; detail: string }> = [
  { value: 'private', label: 'Private', detail: 'Draft only you can see' },
  { value: 'followers', label: 'Followers', detail: 'Share with people following you' },
  { value: 'public', label: 'Public', detail: 'Eligible for Discover' },
];

function checkinPlace(checkin: Checkin): string {
  if (checkin.scope === 'venue' && checkin.venue) {
    return `${checkin.venue.name} - ${checkin.venue.city}`;
  }
  if (checkin.city) {
    return `${checkin.city.city}, ${checkin.city.country}`;
  }
  return 'Passport stamp';
}

function checkinDraft(checkin: Checkin): DraftTrailItem {
  return {
    key: `checkin-${checkin.id}`,
    input: { kind: 'checkin', checkinId: checkin.id },
    label: checkin.experience.name,
    meta: `${checkinPlace(checkin)} - ${checkinVisibilityLabel(checkin.privacy)}`,
  };
}

function hintDraft(hint: LocationHint): DraftTrailItem {
  const title = hint.venueName ?? (hint.city && hint.country ? `${hint.city}, ${hint.country}` : 'Planned stop');
  let venue: Venue | undefined;
  if (hint.venueName && hint.city && hint.country && hint.lat !== undefined && hint.lng !== undefined) {
    venue = {
      id: hint.externalId ?? `planned-${hint.venueName}-${hint.city}`,
      name: hint.venueName,
      city: hint.city,
      country: hint.country,
      provider: hint.provider ?? 'google',
      externalId: hint.externalId,
      lat: hint.lat,
      lng: hint.lng,
    };
  }

  return {
    key: `place-${hint.externalId ?? title}-${Date.now()}`,
    input: {

      kind: 'place',
      title,
      venue,
      city: !venue && hint.city && hint.country && hint.lat !== undefined && hint.lng !== undefined
        ? {
            city: hint.city,
            country: hint.country,
            lat: hint.lat,
            lng: hint.lng,
          }
        : undefined,
    },
    label: title,
    meta: hint.city && hint.country ? `${hint.city}, ${hint.country}` : 'Planned place',
  };
}

export default function NewTrail() {
  const { theme, styles } = useThemedStyles(makeStyles);
  const adaptive = useAdaptiveScreen('standalone', 760);
  const router = useRouter();
  const params = useLocalSearchParams<{ checkinId?: string }>();
  const checkinId = Array.isArray(params.checkinId) ? params.checkinId[0] : params.checkinId;
  const [me, setMe] = useState<Profile | null>(null);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [items, setItems] = useState<DraftTrailItem[]>([]);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [capabilities,setCapabilities]=useState<ExperienceCapabilities>(()=>experienceCapabilities());
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [privacy, setPrivacy] = useState<PrivacyLevel>('private');
  const [placeQuery, setPlaceQuery] = useState('');
  const [hints, setHints] = useState<LocationHint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isRouteReady, setIsRouteReady] = useState(false);
  const [routeError, setRouteError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const seededCheckinRef = useRef(false);
  const defaultTitle = useRef('');
  const task = useTaskDismiss('/passport', Boolean((title && title !== defaultTitle.current) || description.trim() || items.length || placeQuery.trim() || privacy !== 'private' || category !== 'all'), isSaving, 'Discard this trail?');

  useEffect(() => {
    let mounted = true;

    const resolve = async () => {
      setRouteError(false);
      try {
        const route = await resolveProtectedRoute();
        if (!mounted) return;

        if (route.status === 'redirect') {
          if (route.destination === '/onboarding') {
            router.replace({ pathname: '/onboarding', params: { returnTo: '/trail/new' } });
            return;
          }

          router.replace(route.destination === '/auth' ? { pathname: '/auth', params: { returnTo: '/trail/new' } } : route.destination);
          return;
        }

        setIsRouteReady(true);
      } catch {
        const shouldUseAuth = await shouldRouteErrorToAuth();
        if (!mounted) return;

        if (shouldUseAuth) {
          router.replace({ pathname: '/auth', params: { returnTo: '/trail/new' } });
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

  useEffect(() => {
    if (!isRouteReady) return;
    let mounted = true;

    const load = async () => {
      try {
        const profile = await getCurrentProfile();
        const [stamps,available]=await Promise.all([listProfileCheckins(profile.id),getExperienceCapabilities()]);
        if (!mounted) return;
        setMe(profile);
        setCheckins(stamps);
        setCapabilities(available);
        defaultTitle.current = stamps[0] ? `${stamps[0].experience.name} trail` : 'Untitled trail';
        setTitle((current) => current || defaultTitle.current);
      } catch {
        Alert.alert('Trail unavailable', 'Could not load your stamps for the composer.');
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    void load();
    return () => {
      mounted = false;
    };
  }, [isRouteReady]);

  useEffect(() => {
    if (!checkinId || seededCheckinRef.current || !checkins.length) return;
    const checkin = checkins.find((item) => item.id === checkinId);
    if (!checkin) return;
    seededCheckinRef.current = true;
    setItems([checkinDraft(checkin)]);
    setCategory(checkin.experience.category);
    setTitle((current) => current || `${checkin.experience.name} trail`);
  }, [checkinId, checkins]);

  useEffect(() => {
    const query = placeQuery.trim();
    if (query.length < 2) {
      setHints([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const handle = setTimeout(() => {
      listVenueOrCityHints(query)
        .then(setHints)
        .catch(() => setHints([]))
        .finally(() => setIsSearching(false));
    }, 250);

    return () => {
      clearTimeout(handle);
    };
  }, [placeQuery]);

  const canSave = useMemo(() => Boolean(title.trim()) && !isSaving && (category==='all'||capabilities[category]), [isSaving, title, category, capabilities]);
  const visibleCheckins=checkins.filter(stamp=>category==='all'||stamp.experience.category===category);

  const addCheckin = useCallback((checkin: Checkin) => {
    setItems((current) => {
      if (current.some((item) => item.input.kind === 'checkin' && item.input.checkinId === checkin.id)) {
        return current;
      }
      return [...current, checkinDraft(checkin)];
    });
  }, []);

  const addPlace = useCallback((hint: LocationHint) => {
    setItems((current) => [...current, hintDraft(hint)]);
    setPlaceQuery('');
    setHints([]);
  }, []);

  const addManualPlace = useCallback(() => {
    const value = placeQuery.trim();
    if (!value) return;
    setItems((current) => [
      ...current,
      {
        key: `manual-${Date.now()}`,
        input: { kind: 'place', title: value },
        label: value,
        meta: 'Planned stop',
      },
    ]);
    setPlaceQuery('');
    setHints([]);
  }, [placeQuery]);

  const moveItem = (index: number, direction: -1 | 1) => {
    setItems((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const removeItem = (key: string) => {
    setItems((current) => current.filter((item) => item.key !== key));
  };

  const saveTrail = async () => {
    if (!me || !canSave) return;
    setIsSaving(true);
    try {
      const trail = await createTrail({
        profileId: me.id,
        title,
        description,
        privacy,
        ...(category !== "all" ? { category } : {}),
        items: items.map((item, index) => ({ ...item.input, position: index })),
      });
      task.complete(() => router.replace(`/trail/${trail.id}`));
    } catch {
      Alert.alert('Trail not saved', 'Could not save this trail right now.');
      setIsSaving(false);
    }
  };

  if (routeError) {
    return (
      <View style={styles.loadingWrap}>
        <Text style={styles.errorTitle}>Could not load trail composer</Text>
        <Text style={styles.errorText}>Your session is active, but Hoppin could not load the profile state.</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => {
            setIsRouteReady(false);
            setRouteError(false);
            setAttempt((current) => current + 1);
          }}
        >
          <Text style={styles.retryText}>Retry</Text>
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

  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={styles.container} contentContainerStyle={[styles.content, adaptive.contentStyle]} onLayout={adaptive.onLayout}>
      <View style={styles.topRow}>
        <TaskCloseButton label="Close trail composer" onPress={task.close} disabled={isSaving} />
        <View style={styles.kickerRow}>
          <Route color={theme.accent} size={16} />
          <Text style={styles.kicker}>New trail</Text>
        </View>
      </View>

      <Text accessibilityRole="header" style={styles.title}>Create a trail</Text>
      <Text style={styles.subtitle}>Collect passport stamps and planned stops into a route you can keep private or share.</Text>

      <CategoryPicker scope="trail-composer" value={category} capabilities={capabilities} onChange={setCategory} />
      <View style={styles.card}>
        <Text style={styles.label}>Title</Text>
        <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
          accessibilityLabel="Trail title"
          value={title}
          onChangeText={setTitle}
          placeholder="A weekend in Naples"
          placeholderTextColor={theme.placeholder}
          style={styles.input}
        />
        <Text style={styles.label}>Description</Text>
        <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
          accessibilityLabel="Trail description"
          value={description}
          onChangeText={setDescription}
          placeholder="Why this route is worth saving"
          placeholderTextColor={theme.placeholder}
          style={[styles.input, styles.multilineInput]}
          multiline
        />
      </View>

      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Visibility</Text>
        <View style={styles.privacyRow}>
          {privacyOptions.map((option) => {
            const active = privacy === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                accessibilityState={{selected:active}}
                style={[styles.privacyButton, active ? styles.privacyButtonActive : undefined]}
                onPress={() => setPrivacy(option.value)}
              >
                <Text style={[styles.privacyLabel, active ? styles.privacyLabelActive : undefined]}>{option.label}</Text>
                <Text style={styles.privacyDetail}>{option.detail}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Trail items</Text>
          <Text style={styles.sectionMeta}>{countLabel(items.length, 'stop')}</Text>
        </View>
        {!items.length ? (
          <Text style={styles.emptyText}>Start empty, add a passport stamp, or add a planned place.</Text>
        ) : (
          items.map((item, index) => (
            <View key={item.key} style={styles.itemRow}>
              <View style={styles.itemIndex}>
                <Text style={styles.itemIndexText}>{index + 1}</Text>
              </View>
              <View style={styles.itemCopy}>
                <Text style={styles.itemTitle}>{item.label}</Text>
                <Text style={styles.itemMeta}>{item.meta}</Text>
              </View>
              <View style={[styles.itemActions, adaptive.narrow && styles.compactItemActions]}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Move stop up" disabled={index === 0} style={[styles.smallIconButton, index === 0 && { opacity: 0.35 }]} onPress={() => moveItem(index, -1)}>
                  <ArrowUp color={theme.secondaryText} size={16} />
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Move stop down" disabled={index === items.length - 1} style={[styles.smallIconButton, index === items.length - 1 && { opacity: 0.35 }]} onPress={() => moveItem(index, 1)}>
                  <ArrowDown color={theme.secondaryText} size={16} />
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Remove stop" style={styles.smallIconButton} onPress={() => removeItem(item.key)}>
                  <Trash2 color={theme.danger} size={16} />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Add a passport stamp</Text>
        {visibleCheckins.length ? (
          visibleCheckins.slice(0, 8).map((checkin) => (
            <TouchableOpacity key={checkin.id} style={styles.addRow} onPress={() => addCheckin(checkin)}>
              <Plus color={theme.onPrimaryContainer} size={18} />
              <View style={styles.addCopy}>
                <Text style={styles.addTitle}>{checkin.experience.name}</Text>
                <Text style={styles.addMeta}>{checkinPlace(checkin)}</Text>
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <Text style={styles.emptyText}>Collect a stamp first, or add a planned place below.</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Add planned place</Text>
        <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
          value={placeQuery}
          onChangeText={setPlaceQuery}
          accessibilityLabel="Search venue or city"
          placeholder="Search venue or city"
          placeholderTextColor={theme.placeholder}
          style={styles.input}
        />
        {isSearching ? <ActivityIndicator size="small" color={theme.link} /> : null}
        {hints.map((hint) => (
          <TouchableOpacity key={`${hint.externalId ?? hint.venueName ?? hint.city}-${hint.country}`} style={styles.addRow} onPress={() => addPlace(hint)}>
            <MapPin color={theme.link} size={18} />
            <View style={styles.addCopy}>
              <Text style={styles.addTitle}>{hint.venueName ?? hint.city}</Text>
              <Text style={styles.addMeta}>{hint.city && hint.country ? `${hint.city}, ${hint.country}` : 'Place result'}</Text>
            </View>
          </TouchableOpacity>
        ))}
        {placeQuery.trim() ? (
          <TouchableOpacity style={styles.manualButton} onPress={addManualPlace}>
            <Text style={styles.manualButtonText}>Add "{placeQuery.trim()}" as a planned stop</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <TouchableOpacity style={[styles.saveButton, !canSave ? styles.disabledButton : undefined]} onPress={saveTrail} disabled={!canSave}>
        <Text style={styles.saveButtonText}>{isSaving ? 'Saving...' : 'Save trail'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  content: {
    padding: 16,
    paddingTop: 48,
    paddingBottom: 32,
    gap: 12,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.background,
  },
  errorTitle: {
    color: theme.text,
    fontSize: 20,
    fontWeight: theme.heavyWeight,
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
    fontWeight: theme.heavyWeight,
  },
  topRow: {
    flexDirection: Platform.OS === 'ios' ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kickerRow: {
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
    fontSize: 12,
    fontWeight: theme.heavyWeight,
    textTransform: 'uppercase',
  },
  title: {
    color: theme.text,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: theme.heavyWeight,
  },
  subtitle: {
    color: theme.secondaryText,
    fontSize: 15,
    lineHeight: 22,
  },
  card: {
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surfaceRaised,
    borderRadius: theme.radius,
    padding: 12,
    gap: 10,
  },
  label: {
    color: theme.secondaryText,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  input: {
    fontSize: 16,
    minHeight: Platform.OS === 'android' ? 48 : 44,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.background,
    color: theme.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontWeight: '800',
  },
  multilineInput: {
    minHeight: 86,
    textAlignVertical: 'top',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: theme.text,
    fontSize: 17,
    fontWeight: theme.heavyWeight,
  },
  sectionMeta: {
    color: theme.secondaryText,
  },
  privacyRow: {
    gap: 8,
  },
  privacyButton: {
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 10,
    backgroundColor: theme.surface,
  },
  privacyButtonActive: {
    borderColor: theme.borderStrong,
    backgroundColor: theme.linkContainer,
  },
  privacyLabel: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
  },
  privacyLabelActive: {
    color: theme.link,
  },
  privacyDetail: {
    color: theme.secondaryText,
    marginTop: 3,
    fontSize: 12,
  },
  emptyText: {
    color: theme.secondaryText,
    lineHeight: 20,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: theme.radius,
    padding: 10,
    backgroundColor: theme.surface,
  },
  addCopy: {
    flex: 1,
  },
  addTitle: {
    color: theme.text,
    fontWeight: theme.heavyWeight,
  },
  addMeta: {
    color: theme.secondaryText,
    marginTop: 3,
    fontSize: 12,
  },
  manualButton: {
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    padding: 10,
  },
  manualButtonText: {
    color: theme.link,
    fontWeight: theme.heavyWeight,
    textAlign: 'center',
  },
  saveButton: {
    minHeight: 50,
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
});
