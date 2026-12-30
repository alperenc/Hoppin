import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryPicker } from '@/src/components/CategoryPicker';
import { ExperienceIcon } from '@/src/components/ExperienceIcon';
import { EXPERIENCE_DEFINITIONS, experienceCapabilities, type ExperienceCapabilities } from '@/src/lib/experiences';
import { ExperienceBadge } from '@/src/components/ExperienceBadge';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useAdaptiveScreen } from '@/src/components/useAdaptiveScreen';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, Alert, View, Platform, Keyboard, KeyboardAvoidingView, Image as RNImage, useWindowDimensions } from 'react-native';
import { AppTouchable as TouchableOpacity } from '@/src/components/AppTouchable';
import { TaskCloseButton } from '@/src/components/TaskCloseButton';
import { useTaskDismiss } from '@/src/components/useTaskDismiss';
import { dismissTask } from '@/src/lib/taskNavigation';
import { Stack, useRouter } from 'expo-router';
import { useDuoSideControls } from '@/src/components/IosCreateAction';
import { Beer, Camera, ImagePlus, MapPin, ScanBarcode, Sparkles, Star, UsersRound, X } from 'lucide-react-native';
import { BeerStyle, ExperienceCategory, NonBeerCategory, LocationHint, PrivacyLevel } from '@/src/types/hoppin';
import { createCheckin, getExperienceCapabilities, getCurrentProfile, listNearbyVenueHints, listVenueOrCityHints, lookupBeerByBarcode, lookupBeerByName } from '@/src/lib/hoppin';
import { prepareVirtualPour, type PourBeer } from '@/src/lib/beerPourPresentation';
import { matchingHint, cityCoordinatesForVisit, lookupWithDeadline } from '@/src/lib/stampLocation';
import { uploadHoppinMediaUri } from '@/src/lib/media';
import { resolveProtectedRoute, shouldRouteErrorToAuth } from '@/src/lib/sessionRouting';

const styleChoices: BeerStyle[] = ['ipa', 'lager', 'pilsner', 'wheat', 'stout', 'porter', 'amber', 'sour', 'experimental', 'other'];
const audienceOptions: Array<{ value: PrivacyLevel; label: string; caption: string }> = [
  { value: 'followers', label: 'Followers', caption: 'Followers see it' },
  { value: 'public', label: 'Public', caption: 'Anyone can discover it' },
  { value: 'private', label: 'Private', caption: 'Only you see it' },
];

const formatStyle = (style: BeerStyle) => {
  if (style === 'ipa') return 'IPA';
  return style.slice(0, 1).toUpperCase() + style.slice(1);
};

const samePlaceText = (left: string | undefined, right: string) =>
  left?.trim().toLowerCase() === right.trim().toLowerCase();

const normalizeScannedCode = (value: string) => value.replace(/[^0-9A-Za-z]/g, '').trim();
const normalizeBeerNameForStyle = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const normalizeBeerNameForMatch = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

const shouldKeepManualStyle = (pickedForName: string, nextName: string) => {
  const pickedFor = normalizeBeerNameForStyle(pickedForName);
  const next = normalizeBeerNameForStyle(nextName);
  if (!next) return false;
  if (!pickedFor) return true;
  return pickedFor.includes(next) || next.includes(pickedFor);
};

function inferBeerStyle(value: string): { style: BeerStyle; confident: boolean } {
  const normalized = normalizeBeerNameForStyle(value);
  if (/\b(ipa|i p a|pale ale|hazy|neipa|double ipa|dip[ao])\b/.test(normalized)) return { style: 'ipa', confident: true };
  if (/\b(pils|pilsner)\b/.test(normalized)) return { style: 'pilsner', confident: true };
  if (/\b(lager|helles|bock|maerzen|marzen|dunkel)\b/.test(normalized)) return { style: 'lager', confident: true };
  if (/\b(stout|imperial stout|milk stout|oatmeal stout)\b/.test(normalized)) return { style: 'stout', confident: true };
  if (/\b(porter)\b/.test(normalized)) return { style: 'porter', confident: true };
  if (/\b(wheat|weiss|weizen|wit|witbier|white|blanche|belgian white|hefe)\b/.test(normalized)) return { style: 'wheat', confident: true };
  if (/\b(amber|red ale)\b/.test(normalized)) return { style: 'amber', confident: true };
  if (/\b(sour|gose|lambic|berliner)\b/.test(normalized)) return { style: 'sour', confident: true };
  return { style: 'other', confident: false };
}

export default function Checkin() {
  const { theme, styles } = useThemedStyles(makeStyles);
  const duoSide = useDuoSideControls();
  const adaptive = useAdaptiveScreen(duoSide ? 'header' : 'standalone', duoSide ? 1024 : 760);
  const wideComposer = duoSide && adaptive.twoPane;
  const { fontScale } = useWindowDimensions();
  const inlineSave = fontScale > 1.3;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const venueInput = useRef<ComponentRef<typeof TextInput>>(null);
  const cityInput = useRef<ComponentRef<typeof TextInput>>(null);
  const countryInput = useRef<ComponentRef<typeof TextInput>>(null);
  const beerEditVersion = useRef(0);
  const locationEditVersion = useRef(0);
  const autoFilledVenue = useRef(false);
  const styleEditedManually = useRef(false);
  const stylePickedForBeerName = useRef('');
  const breweryEditedManually = useRef(false);
  const matchedLookupBeerName = useRef('');
  const autoFilledBreweryForBeerName = useRef('');
  const scanLookupInFlight = useRef(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [category, setCategory] = useState<ExperienceCategory>('beer');
  const [capabilities, setCapabilities] = useState<ExperienceCapabilities>(() => experienceCapabilities());
  const [drafts, setDrafts] = useState<Partial<Record<NonBeerCategory,{name:string;detail:string}>>>({});
  const definition = EXPERIENCE_DEFINITIONS[category];
  const genericDraft = category === 'beer' ? {name:'',detail:''} : drafts[category] ?? {name:'',detail:''};
  const changeGenericDraft=(patch:Partial<{name:string;detail:string}>)=>{
    if(category !== 'beer') setDrafts(current=>({...current,[category]:{...(current[category]??{name:'',detail:''}),...patch}}));
  };
  const [beerName, setBeerName] = useState('');
  const [breweryName, setBreweryName] = useState('');
  const [privacy, setPrivacy] = useState<PrivacyLevel>('followers');
  const [style, setStyle] = useState<BeerStyle>('other');
  const [styleInferredConfidently, setStyleInferredConfidently] = useState(false);
  const [beerNameMatchedFromLookup, setBeerNameMatchedFromLookup] = useState(false);
  const [venueName, setVenueName] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [note, setNote] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [cityLatitude, setCityLatitude] = useState('');
  const [cityLongitude, setCityLongitude] = useState('');
  const [rating, setRating] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const submissionInFlight=useRef(false);
  const [savePhase,setSavePhase]=useState('Saving stamp…');
  const [savedCheckinId, setSavedCheckinId] = useState<string>();
  const [savedBeer,setSavedBeer]=useState<PourBeer>();
  const [locationHints, setLocationHints] = useState<LocationHint[]>([]);
  const [isLoadingHints, setIsLoadingHints] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showStyles, setShowStyles] = useState(false);
  const [isRouteReady, setIsRouteReady] = useState(false);
  const [routeError, setRouteError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedVenueProvider, setSelectedVenueProvider] = useState<LocationHint['provider']>();
  const [selectedVenueExternalId, setSelectedVenueExternalId] = useState<string>();
  const [scannedBarcode, setScannedBarcode] = useState('');
  const [scannedBarcodeMatchedBeer, setScannedBarcodeMatchedBeer] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isResolvingBarcode, setIsResolvingBarcode] = useState(false);
  const [photoUris, setPhotoUris] = useState<string[]>([]);

  const hasDraft = !savedCheckinId && Boolean(beerName.trim() || breweryName.trim() || Object.values(drafts).some(d=>d.name.trim() || d.detail) || note.trim() || rating.trim() || scannedBarcode || photoUris.length || privacy !== 'followers' || styleEditedManually.current || locationEditVersion.current > 0);
  const task = useTaskDismiss('/home', hasDraft, isSaving, 'Discard this stamp?');

  const clearSavedCoordinates = () => {
    setLatitude('');
    setLongitude('');
    setCityLatitude('');
    setCityLongitude('');
  };

  const clearSelectedVenueReference = () => {
    setSelectedVenueProvider(undefined);
    setSelectedVenueExternalId(undefined);
  };

  const clearScannedBeerReference = () => {
    if (scannedBarcode && scannedBarcodeMatchedBeer) {
      setScannedBarcode('');
      setScannedBarcodeMatchedBeer(false);
    }
  };

  const clearLookupBeerReference = () => {
    matchedLookupBeerName.current = '';
    autoFilledBreweryForBeerName.current = '';
    setBeerNameMatchedFromLookup(false);
  };

  const markBeerFieldsEdited = () => {
    beerEditVersion.current += 1;
    clearScannedBeerReference();
  };

  const bumpLocationEditVersion = () => {
    locationEditVersion.current += 1;
  };

  const markLocationFieldsEdited = () => {
    autoFilledVenue.current = false;
    bumpLocationEditVersion();
  };

  const openScanner = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Use the mobile app camera', 'Barcode scanning is available on iOS and Android builds.');
      return;
    }

    if (cameraPermission?.granted) {
      setIsScannerOpen(true);
      return;
    }

    const permission = await requestCameraPermission();
    if (permission.granted) {
      setIsScannerOpen(true);
      return;
    }

    Alert.alert('Camera blocked', 'Enable camera permission to scan a can or label.');
  };

  const addPhoto = async (camera = false) => {
    if (camera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) { Alert.alert("Camera access", "You can also choose an existing photo."); return; }
    }
    const picker = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const result = await picker({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.85,
    });

    if (result.canceled || !result.assets[0]?.uri) {
      return;
    }

    setPhotoUris((current) => [result.assets[0].uri, ...current.filter((uri) => uri !== result.assets[0].uri)].slice(0, 4));
  };

  const applyScannedBarcode = async (result: BarcodeScanningResult) => {
    if (isResolvingBarcode || scanLookupInFlight.current) {
      return;
    }

    const barcode = normalizeScannedCode(result.data);
    if (!barcode) {
      return;
    }

    scanLookupInFlight.current = true;
    setScannedBarcode(barcode);
    setScannedBarcodeMatchedBeer(false);
    setIsScannerOpen(false);
    setIsResolvingBarcode(true);
    const lookupEditVersion = beerEditVersion.current;
    const shouldClearPriorMatchedBeer = scannedBarcodeMatchedBeer;

    try {
      const matchedBeer = await lookupBeerByBarcode(barcode);
      if (beerEditVersion.current !== lookupEditVersion) {
        return;
      }

      if (matchedBeer) {
        beerEditVersion.current += 1;
        setScannedBarcodeMatchedBeer(true);
        setBeerName(matchedBeer.name);
        setStyle(matchedBeer.style);
        setStyleInferredConfidently(false);
        clearLookupBeerReference();
        styleEditedManually.current = false;
        stylePickedForBeerName.current = '';
        if (matchedBeer.brewery?.name) {
          breweryEditedManually.current = false;
          autoFilledBreweryForBeerName.current = '';
          setBreweryName(matchedBeer.brewery.name);
        }
      } else if (shouldClearPriorMatchedBeer) {
        beerEditVersion.current += 1;
        setBeerName('');
        setBreweryName('');
        setStyle('other');
        setStyleInferredConfidently(false);
        clearLookupBeerReference();
        styleEditedManually.current = false;
        stylePickedForBeerName.current = '';
      }
    } catch {
      // A failed lookup should not block saving a new beer with the scanned code.
      if (beerEditVersion.current === lookupEditVersion && shouldClearPriorMatchedBeer) {
        beerEditVersion.current += 1;
        setBeerName('');
        setBreweryName('');
        setStyle('other');
        setStyleInferredConfidently(false);
        clearLookupBeerReference();
        styleEditedManually.current = false;
        stylePickedForBeerName.current = '';
      }
    } finally {
      scanLookupInFlight.current = false;
      setIsResolvingBarcode(false);
    }
  };

  const applyHint = (hint: LocationHint) => {
    markLocationFieldsEdited();
    if (hint.venueName) {
      setVenueName(hint.venueName);
      setSelectedVenueProvider(hint.provider);
      setSelectedVenueExternalId(hint.externalId);
    } else {
      setVenueName('');
      clearSelectedVenueReference();
    }
    if (hint.city) {
      setCity(hint.city);
    }
    if (hint.country) {
      setCountry(hint.country);
    }
    if (hint.lat !== undefined && hint.lng !== undefined) {
      setLatitude(String(hint.lat));
      setLongitude(String(hint.lng));
      if (!hint.venueName) {
        setCityLatitude(String(hint.lat));
        setCityLongitude(String(hint.lng));
      } else {
        setCityLatitude('');
        setCityLongitude('');
      }
    } else {
      clearSavedCoordinates();
    }
    setLocationHints([]);
  };

  const applyCurrentLocation = useCallback(async (mode: 'manual' | 'silent' = 'manual') => {
    let locationEditSnapshot = locationEditVersion.current;

    try {
      setIsLocating(true);

      if (mode === 'silent') {
        const existingPermission = await Location.getForegroundPermissionsAsync();
        if (existingPermission.status !== 'granted') {
          return;
        }
      } else {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Location blocked', 'Enable location permissions to use your current city.');
          return;
        }
        bumpLocationEditVersion();
        locationEditSnapshot = locationEditVersion.current;
      }

      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;

      if (locationEditVersion.current !== locationEditSnapshot) {
        return;
      }

      setLatitude(lat.toFixed(6));
      setLongitude(lng.toFixed(6));
      setCityLatitude(lat.toFixed(6));
      setCityLongitude(lng.toFixed(6));

      const nearbyHints = await listNearbyVenueHints(lat, lng);
      if (locationEditVersion.current !== locationEditSnapshot) {
        return;
      }

      if (nearbyHints.length) {
        setLocationHints(nearbyHints);
      }

      const bestVenue = nearbyHints.find((hint) => hint.venueName && hint.city && hint.country);
      const shouldApplyBestVenue = !venueName.trim() || autoFilledVenue.current;
      if (bestVenue && shouldApplyBestVenue) {
        autoFilledVenue.current = true;
        setVenueName(bestVenue.venueName ?? '');
        setSelectedVenueProvider(bestVenue.provider);
        setSelectedVenueExternalId(bestVenue.externalId);
        if (bestVenue.city) {
          setCity(bestVenue.city);
        }
        if (bestVenue.country) {
          setCountry(bestVenue.country);
        }
        if (bestVenue.lat !== undefined && bestVenue.lng !== undefined) {
          setLatitude(String(bestVenue.lat));
          setLongitude(String(bestVenue.lng));
        }
        return;
      }

      try {
        const places = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        if (locationEditVersion.current !== locationEditSnapshot) {
          return;
        }

        const first = places?.[0];
        if (first) {
          if (first.city && !city) {
            setCity(first.city);
          }
          if (first.country && !country) {
            setCountry(first.country);
          }
        }
      } catch {
        // Keep the successful GPS coordinates even when reverse geocoding is unavailable.
      }
    } catch (error) {
      if (mode === 'manual') {
        const message = error instanceof Error ? error.message : 'Could not read location.';
        Alert.alert('Location failed', message);
      }
    } finally {
      setIsLocating(false);
    }
  }, [city, country, venueName]);

  useEffect(() => {
    let mounted = true;

    const resolve = async () => {
      setRouteError(false);
      try {
        const route = await resolveProtectedRoute();
        if (!mounted) return;

        if (route.status === 'redirect') {
          if (route.destination === '/onboarding') {
            router.replace({ pathname: '/onboarding', params: { returnTo: '/checkin' } });
            return;
          }

          router.replace({ pathname: '/auth', params: { returnTo: '/checkin' } });
          return;
        }

        setIsRouteReady(true);
      } catch {
        const shouldUseAuth = await shouldRouteErrorToAuth();
        if (!mounted) return;

        if (shouldUseAuth) {
          router.replace({ pathname: '/auth', params: { returnTo: '/checkin' } });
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
    if (!isRouteReady || city || country) {
      return;
    }

    void applyCurrentLocation('silent');
  }, [applyCurrentLocation, city, country, isRouteReady]);

  useEffect(() => {
    const lookupName = beerName.trim();
    if (category !== "beer" || !isRouteReady || styleEditedManually.current || scannedBarcodeMatchedBeer || lookupName.length < 3) {
      setBeerNameMatchedFromLookup(false);
      return;
    }

    const lookupEditVersion = beerEditVersion.current;
    const handle = setTimeout(async () => {
      try {
        const matchedBeer = await lookupBeerByName(lookupName);
        if (styleEditedManually.current || beerEditVersion.current !== lookupEditVersion || beerName.trim() !== lookupName) {
          return;
        }

        if (!matchedBeer) {
          clearLookupBeerReference();
          return;
        }

        setStyle(matchedBeer.style);
        setStyleInferredConfidently(false);
        setBeerNameMatchedFromLookup(true);
        matchedLookupBeerName.current = lookupName;
        autoFilledBreweryForBeerName.current = '';
        if (matchedBeer.brewery?.name && !breweryName.trim() && !breweryEditedManually.current) {
          autoFilledBreweryForBeerName.current = lookupName;
          setBreweryName(matchedBeer.brewery.name);
        }
      } catch {
        if (styleEditedManually.current || beerEditVersion.current !== lookupEditVersion || beerName.trim() !== lookupName) {
          return;
        }
        clearLookupBeerReference();
      }
    }, 350);

    return () => {
      clearTimeout(handle);
    };
  }, [category, beerName, breweryName, isRouteReady, scannedBarcodeMatchedBeer]);

  useEffect(() => {
    if (!isRouteReady) {
      return;
    }

    const query = `${venueName} ${city} ${country}`.trim();
    if (query.length < 2) {
      setLocationHints([]);
      return;
    }

    const handle = setTimeout(async () => {
      setIsLoadingHints(true);
      try {
        const hints = await listVenueOrCityHints(query);
        setLocationHints(hints);
      } catch {
        setLocationHints([]);
      } finally {
        setIsLoadingHints(false);
      }
    }, 250);

    return () => {
      clearTimeout(handle);
    };
  }, [city, country, isRouteReady, venueName]);

  useEffect(() => {
    if (!isRouteReady) return;
    let active = true;
    getExperienceCapabilities().then(value => { if (active) setCapabilities(value); }).catch(() => { if (active) setCapabilities(experienceCapabilities()); });
    return () => { active = false; };
  }, [isRouteReady]);

  const handleSubmit = async () => {
    if (submissionInFlight.current || isSaving) {
      return;
    }

    const normalizedCity = city.trim();
    const normalizedCountry = country.trim();
    const normalizedVenue = venueName.trim();
    const hasVenue = Boolean(normalizedVenue);

    if (!capabilities[category]) { Alert.alert("Category not available yet", "This category needs a service upgrade. You can still add a beer stamp."); return; }
    if (!(category !== "beer" ? genericDraft.name : beerName).trim() || !normalizedCity || !normalizedCountry) {
      Alert.alert('Missing stamp details', 'Add the experience name plus a city and country.');
      return;
    }

    const rawRating = rating.trim();
    let parsedRating: number | undefined = undefined;

    if (rawRating) {
      parsedRating = Number(rawRating);
      if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
        Alert.alert('Invalid rating', 'Rating must be a number between 1 and 5.');
        return;
      }
    }

    const rawLatitude = latitude.trim();
    const rawLongitude = longitude.trim();
    const rawCityLatitude = cityLatitude.trim();
    const rawCityLongitude = cityLongitude.trim();
    let parsedLatitude: number | undefined;
    let parsedLongitude: number | undefined;
    let parsedCityLatitude: number | undefined;
    let parsedCityLongitude: number | undefined;

    if (rawLatitude || rawLongitude) {
      if (!rawLatitude || !rawLongitude) {
        Alert.alert('Invalid location', 'Use current location again or clear the saved coordinates.');
        return;
      }

      parsedLatitude = Number(rawLatitude);
      parsedLongitude = Number(rawLongitude);

      if (Number.isNaN(parsedLatitude) || Number.isNaN(parsedLongitude)) {
        Alert.alert('Invalid location', 'Saved coordinates are not valid numbers.');
        return;
      }

      if (parsedLatitude < -90 || parsedLatitude > 90 || parsedLongitude < -180 || parsedLongitude > 180) {
        Alert.alert('Invalid location', 'Saved coordinates are outside the supported range.');
        return;
      }
    }

    if (hasVenue && (rawCityLatitude || rawCityLongitude)) {
      if (!rawCityLatitude || !rawCityLongitude) {
        Alert.alert('Invalid city location', 'Use your current place again or choose a city hint.');
        return;
      }

      parsedCityLatitude = Number(rawCityLatitude);
      parsedCityLongitude = Number(rawCityLongitude);

      if (Number.isNaN(parsedCityLatitude) || Number.isNaN(parsedCityLongitude)) {
        Alert.alert('Invalid city location', 'Saved city coordinates are not valid numbers.');
        return;
      }

      if (parsedCityLatitude < -90 || parsedCityLatitude > 90 || parsedCityLongitude < -180 || parsedCityLongitude > 180) {
        Alert.alert('Invalid city location', 'Saved city coordinates are outside the supported range.');
        return;
      }
    }

    if (!hasVenue) {
      parsedCityLatitude = parsedLatitude;
      parsedCityLongitude = parsedLongitude;
    }

    submissionInFlight.current=true;
    setIsSaving(true);
    setSavePhase('Finding place…');
    Keyboard.dismiss();
    try {
      const placeCoords = parsedLatitude!==undefined&&parsedLongitude!==undefined ? {lat:parsedLatitude,lng:parsedLongitude}:undefined;
      const cityCoords = parsedCityLatitude!==undefined&&parsedCityLongitude!==undefined ? {lat:parsedCityLatitude,lng:parsedCityLongitude}:undefined;
      let resolvedPlace=placeCoords;
      let resolvedCity=cityCoords;
      let verifiedVenue=Boolean(hasVenue&&selectedVenueProvider&&placeCoords);
      // Reuse a selected or already-returned hint before doing fresh network or native geocoding.
      if(!resolvedPlace) {
        resolvedPlace=matchingHint(locationHints,normalizedCity,normalizedCountry,hasVenue?normalizedVenue:undefined);
        if(resolvedPlace&&hasVenue) verifiedVenue=true;
      }
      if(!resolvedCity) resolvedCity=matchingHint(locationHints,normalizedCity,normalizedCountry);
      if(!resolvedPlace) {
        const query=hasVenue?`${normalizedVenue}, ${normalizedCity}, ${normalizedCountry}`:`${normalizedCity}, ${normalizedCountry}`;
        const hints=await lookupWithDeadline(()=>listVenueOrCityHints(query));
        resolvedPlace=matchingHint(hints??[],normalizedCity,normalizedCountry,hasVenue?normalizedVenue:undefined);
        if(resolvedPlace&&hasVenue) verifiedVenue=true;
      }
      if(!resolvedPlace) {
        // A manually chosen map result does not need location permission.
        // Native geocoding is a fallback; on Android it may require permission.
        const permission=Platform.OS==='android'?await lookupWithDeadline(()=>Location.getForegroundPermissionsAsync()):{status:'granted'};
        if(permission?.status==='granted') {
          const query=hasVenue?`${normalizedVenue}, ${normalizedCity}, ${normalizedCountry}`:`${normalizedCity}, ${normalizedCountry}`;
          const result=await lookupWithDeadline(()=>Location.geocodeAsync(query));
          const match=result?.[0];
          if(match)resolvedPlace={lat:match.latitude,lng:match.longitude};
        }
      }
      if(!resolvedPlace) {
        Alert.alert('Choose a place','Select a matching city or venue from the search results, or use your current place. Your stamp is still here.');
        return;
      }
      if(hasVenue&&!resolvedCity) {
        // The stored map location of a confirmed venue is an honest fallback for a
        // new city. The backend retains any existing city centre instead.
        const hints=await lookupWithDeadline(()=>listVenueOrCityHints(normalizedCity));
        resolvedCity=cityCoordinatesForVisit(matchingHint(hints??[],normalizedCity,normalizedCountry),resolvedPlace,verifiedVenue);
        if(!resolvedCity) {
          const permission=Platform.OS==='android'?await lookupWithDeadline(()=>Location.getForegroundPermissionsAsync()):{status:'granted'};
          if(permission?.status==='granted') {
            const result=await lookupWithDeadline(()=>Location.geocodeAsync(`${normalizedCity}, ${normalizedCountry}`));
            const match=result?.[0];
            if(match)resolvedCity={lat:match.latitude,lng:match.longitude};
          }
        }
      }
      if(hasVenue&&!resolvedCity) {
        Alert.alert('Choose a city','Select a matching venue or city so Hoppin can accurately map your stamp. Your draft is still here.');
        return;
      }
      parsedLatitude=resolvedPlace.lat;parsedLongitude=resolvedPlace.lng;
      parsedCityLatitude=resolvedCity?.lat;parsedCityLongitude=resolvedCity?.lng;
      setSavePhase(photoUris.length?'Uploading photos…':'Saving stamp…');
      const currentProfile = await getCurrentProfile();
      const media = await Promise.all(
        photoUris.map((uri) => uploadHoppinMediaUri({ ownerId: currentProfile.id, kind: 'checkins', uri })),
      );

      setSavePhase('Saving stamp…');
      const savedCheckin = await createCheckin({
        ...(category !== 'beer' ? { category, experienceName: genericDraft.name, experienceDetail: genericDraft.detail } : { beerName, style, breweryName, barcode: scannedBarcode }),
        scope: hasVenue ? 'venue' : 'city',
        privacy,
        note,
        rating: parsedRating,
        lat: parsedLatitude,
        lng: parsedLongitude,
        cityLat: hasVenue ? parsedCityLatitude : undefined,
        cityLng: hasVenue ? parsedCityLongitude : undefined,
        venueName: hasVenue ? normalizedVenue : undefined,
        city: normalizedCity,
        country: normalizedCountry,
        venueProvider: hasVenue ? selectedVenueProvider : undefined,
        venueExternalId: hasVenue ? selectedVenueExternalId : undefined,
        media,
      }, currentProfile.id);
      if(savedCheckin.beer)setSavedBeer({name:savedCheckin.beer.name,style:savedCheckin.beer.style});
      setSavedCheckinId(savedCheckin.id);
    } catch (error) {
      const message=error instanceof Error?error.message:'Your memory could not be saved.';
      Alert.alert('Could not save your stamp', /bucket not found/i.test(message)?'Photo storage is temporarily unavailable. Your draft is still here; retry or remove the photo.':message);
    } finally {
      submissionInFlight.current=false;
      setIsSaving(false);
    }
  };

  const experienceName = (category !== "beer" ? genericDraft.name : beerName).trim();
  const readyToSave = Boolean(experienceName && city.trim() && country.trim() && capabilities[category]);
  const closeRef = useRef(task.close);
  closeRef.current = task.close;
  const submitRef = useRef(handleSubmit);
  submitRef.current = handleSubmit;
  const duoToolbar = useMemo(() => duoSide ? <Stack.Toolbar placement="right">
    <Stack.Toolbar.Button icon="xmark" separateBackground accessibilityLabel="Close check-in" disabled={isSaving} onPress={() => closeRef.current()}>Close</Stack.Toolbar.Button>
    <Stack.Toolbar.Button icon="checkmark" separateBackground variant="prominent" accessibilityLabel={isSaving?savePhase:'Save stamp'} disabled={isSaving || !readyToSave} onPress={() => submitRef.current()}>Save stamp</Stack.Toolbar.Button>
  </Stack.Toolbar> : null, [duoSide, isSaving, readyToSave,savePhase]);
  const trimmedVenueName = venueName.trim();
  const placePreview = city.trim() && country.trim() ? `${city.trim()}, ${country.trim()}` : 'Somewhere worth mapping';
  const audienceLabel = audienceOptions.find((option) => option.value === privacy)?.label ?? 'Followers';
  const typeHint = styleEditedManually.current
    ? 'Picked by you'
    : scannedBarcodeMatchedBeer
      ? 'Matched from scan'
    : beerNameMatchedFromLookup
      ? 'Matched from saved beers'
    : styleInferredConfidently
      ? 'Inferred from style words'
      : 'No confident match';
  const locationStatus = trimmedVenueName && city && country
    ? `${trimmedVenueName} - ${city}, ${country}`
    : city && country
      ? `${city}, ${country}`
      : 'Use location for a best-guess venue, then edit if needed.';

  if (routeError) {
    return (
      <View style={styles.loadingWrap}>
        <Text style={styles.errorTitle}>Could not load check-in</Text>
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

  if (!isRouteReady) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={theme.link} />
      </View>
    );
  }

  if (savedCheckinId) {
    return (
      <>
      {Platform.OS === 'ios' ? <Stack.Screen options={{headerShown: false}} /> : null}
      <ScrollView testID="saved-checkin-scroll" style={[styles.screen, Platform.OS==='android'&&{marginTop:insets.top}]} contentContainerStyle={[styles.savedWrap, adaptive.contentStyle,Platform.OS==='android'&&{paddingTop:16}]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.kickerRow}>
          <Sparkles color={theme.accent} size={15} />
          <Text style={styles.kicker}>Stamp saved</Text>
        </View>
        <ExperienceBadge category={category} />
        <Text accessibilityRole="header" style={styles.savedTitle}>{definition.celebration}</Text>
        <Text style={styles.savedText}>Your passport stamp is saved. {category === "beer" ? "Celebrate with a virtual pour, or add it to a trail." : "Another delicious stop on your map."}</Text>
        {category === "beer" ? <TouchableOpacity style={styles.savedPrimary} onPress={() => {prepareVirtualPour(savedBeer);router.push('/pour-preview');}}>
          <Text style={styles.savedPrimaryText}>Celebrate with a virtual pour</Text>
        </TouchableOpacity> : null}
        <TouchableOpacity
          style={styles.savedSecondary}
          onPress={() => router.replace({ pathname: '/trail/new', params: { checkinId: savedCheckinId } })}
        >
          <Text style={styles.savedSecondaryText}>Add to trail</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.savedSecondary} onPress={() => dismissTask(router, '/home')}>
          <Text style={styles.savedSecondaryText}>Back to Passport</Text>
        </TouchableOpacity>
      </ScrollView>
      </>
    );
  }

  const saveFooter = (
    <View style={[styles.footer, {paddingLeft: inlineSave ? 0 : adaptive.contentStyle.paddingLeft, paddingRight: inlineSave ? 0 : adaptive.contentStyle.paddingRight, paddingBottom: Math.max(12, insets.bottom)}]}>
      {!readyToSave && !isSaving ? <Text accessibilityLiveRegion="polite" style={styles.requiredHint}>Add a name, city and country to save.</Text> : null}
      <TouchableOpacity style={[styles.save, isSaving || !readyToSave ? styles.disabled : undefined]} onPress={handleSubmit} disabled={isSaving || !readyToSave}>
        <Text style={styles.saveText}>{isSaving ? savePhase : 'Save stamp'}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <>
    {duoToolbar}
    <KeyboardAvoidingView style={[styles.screen,Platform.OS==='android'&&{paddingTop:insets.top}]} behavior={Platform.OS === "ios" && !duoSide ? "padding" : undefined}>
    <ScrollView testID="checkin-scroll" automaticallyAdjustKeyboardInsets={duoSide} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.container, adaptive.contentStyle,Platform.OS==='android'&&{paddingTop:16}]} onLayout={adaptive.onLayout}>
      {!duoSide ? <View style={styles.topBar}>
        <Text accessibilityRole="header" style={styles.title}>New stamp</Text>
        <TaskCloseButton label="Close check-in" onPress={task.close} disabled={isSaving} />
      </View> : null}
      <Text style={styles.subtitle}>What are you exploring today?</Text>
      {duoSide && !readyToSave && !isSaving ? <Text accessibilityLiveRegion="polite" style={styles.duoRequiredHint}>Add a name, city and country to save.</Text> : null}
      <View style={[styles.composerTools, wideComposer && styles.composerToolsWide]}>
      <View style={wideComposer && styles.toolsCategory}>
      <CategoryPicker scope="checkin" value={category} includeAll={false} capabilities={capabilities} onChange={value => { if (value !== "all") { setCategory(value); setIsScannerOpen(false); setShowStyles(false); beerEditVersion.current += 1; } }} />
      {Object.values(capabilities).some(x=>!x) ? <Text style={styles.panelMeta}>More categories will be available after the service upgrade.</Text> : null}
      </View>
      <View style={[styles.mediaPanel, wideComposer && styles.mediaPanelWide]}>
        {photoUris.length ? (
          <View style={styles.photoGrid}>
            {photoUris.map((uri) => (
              <View style={styles.photoTile} key={uri}>
                <RNImage source={{ uri }} style={styles.photoThumb} />
                <TouchableOpacity
                  accessibilityLabel="Remove photo"
                  style={styles.photoRemove}
                  onPress={() => setPhotoUris((current) => current.filter((item) => item !== uri))}
                >
                  <X color={theme.white} size={14} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.photoActions}>
          {Platform.OS !== "web" ? <TouchableOpacity style={styles.photoButton} onPress={() => addPhoto(true)}><Camera size={20} color={theme.link} /><Text style={styles.photoButtonText}>Take photo</Text></TouchableOpacity> : null}
          <TouchableOpacity style={styles.photoButton} onPress={() => addPhoto()}><ImagePlus size={20} color={theme.link}/><Text style={styles.photoButtonText}>Photo library</Text></TouchableOpacity>
        </View>
      </View>
      </View>

      <View style={[styles.formColumns, wideComposer && styles.formColumnsWide]}>
      <View style={[styles.formColumn, wideComposer && styles.formColumnWide]}>
      {category === "beer" ? (
      <View style={styles.panel}>
        <View style={styles.panelHeader}>
          <Beer color={theme.accent} size={22} />
          <View style={styles.panelHeaderCopy}>
            <Text style={styles.panelTitle}>What are you drinking?</Text>
            <Text style={styles.panelMeta}>We infer the style, but you can override it.</Text>
          </View>
        </View>
        <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
          accessibilityLabel="Beer name"
          returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => venueInput.current?.focus()}
          placeholder="e.g. Cloud Lift IPA"
          placeholderTextColor={theme.placeholder}
          style={[styles.heroInput,!beerName&&styles.heroInputEmpty]}
          value={beerName}
          onChangeText={(value) => {
            const isDifferentBeer = !shouldKeepManualStyle(beerName, value);
            const nextLookupName = normalizeBeerNameForMatch(value);
            const exactSavedBeerChanged = matchedLookupBeerName.current
              ? normalizeBeerNameForMatch(matchedLookupBeerName.current) !== nextLookupName
              : false;
            if (styleEditedManually.current && !shouldKeepManualStyle(stylePickedForBeerName.current, value)) {
              styleEditedManually.current = false;
              stylePickedForBeerName.current = '';
            }
            if ((isDifferentBeer || exactSavedBeerChanged) && !breweryEditedManually.current) {
              setBreweryName('');
              autoFilledBreweryForBeerName.current = '';
            }
            if (isDifferentBeer) {
              breweryEditedManually.current = false;
            }
            if (exactSavedBeerChanged) {
              matchedLookupBeerName.current = '';
            }
            setBeerName(value);
            setBeerNameMatchedFromLookup(false);
            if (!styleEditedManually.current) {
              const inferred = inferBeerStyle(value);
              setStyle(inferred.style);
              setStyleInferredConfidently(inferred.confident);
            }
            markBeerFieldsEdited();
          }}
        />
        <TouchableOpacity accessibilityState={{expanded: showStyles}} style={styles.typeHeader} onPress={() => setShowStyles(current => !current)}>
          <Text style={styles.sectionLabel}>Style: {formatStyle(style)}</Text>
          <Text style={styles.detailsAction}>{showStyles ? "Done" : "Change"}</Text>
        </TouchableOpacity>
        {showStyles ? <View style={styles.chipRow}>
          {styleChoices.map((choice) => (
            <TouchableOpacity
              key={choice}
              accessibilityState={{selected:style === choice}}
              style={[styles.chip, style === choice ? styles.chipActive : undefined]}
              onPress={() => {
                styleEditedManually.current = true;
                stylePickedForBeerName.current = beerName;
                setStyleInferredConfidently(false);
                setBeerNameMatchedFromLookup(false);
                setStyle(choice);
                if (choice !== style) {
                  markBeerFieldsEdited();
                }
              }}
            >
              <Text style={[styles.chipText, style === choice ? styles.chipTextActive : undefined]}>{formatStyle(choice)}</Text>
            </TouchableOpacity>
          ))}
        </View> : null}
        <View style={styles.scanStrip}>
          <TouchableOpacity style={styles.scanButton} onPress={openScanner} disabled={isResolvingBarcode}>
            <ScanBarcode color={theme.link} size={18} />
            <Text style={styles.scanButtonText}>{isResolvingBarcode ? 'Checking code...' : 'Scan can or label'}</Text>
          </TouchableOpacity>
          {scannedBarcode ? (
            <View style={styles.barcodePill}>
              <Text style={styles.barcodeText}>{scannedBarcode}</Text>
              <TouchableOpacity
                accessibilityLabel="Clear scanned barcode"
                onPress={() => {
                  beerEditVersion.current += 1;
                  setScannedBarcode('');
                  setScannedBarcodeMatchedBeer(false);
                  setStyleInferredConfidently(false);
                }}
              >
                <X color={theme.link} size={15} />
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
        {isScannerOpen ? (
          <View style={styles.scannerPanel}>
            <CameraView
              style={styles.cameraView}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'] }}
              onBarcodeScanned={applyScannedBarcode}
            />
            <View style={styles.scannerOverlay}>
              <Text style={styles.scannerText}>Center the can code</Text>
              <TouchableOpacity style={styles.scannerClose} onPress={() => setIsScannerOpen(false)}>
                <Text style={styles.scannerCloseText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>

      ) : (
      <View style={styles.panel}>
        <View style={styles.panelHeader}><ExperienceIcon category={category} color={theme.primary} size={24}/><View style={styles.panelHeaderCopy}><Text style={styles.panelTitle}>{definition.prompt}</Text><Text style={styles.panelMeta}>Give this memory a name.</Text></View></View>
        <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"} accessibilityLabel={definition.nameLabel} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => venueInput.current?.focus()} placeholder={`e.g. ${definition.example}`} placeholderTextColor={theme.placeholder} value={genericDraft.name} onChangeText={name=>changeGenericDraft({name})} style={[styles.heroInput,!genericDraft.name&&styles.heroInputEmpty]} />
        <TouchableOpacity accessibilityState={{expanded: showStyles}} style={styles.typeHeader} onPress={() => setShowStyles(current => !current)}><Text style={styles.sectionLabel}>{genericDraft.detail || definition.detailLabel + " (optional)"}</Text><Text style={styles.detailsAction}>{showStyles ? "Done" : "Choose"}</Text></TouchableOpacity>
        {showStyles ? <View style={styles.chipRow}>
          {definition.choices.map(choice => <TouchableOpacity key={choice} accessibilityState={{ selected: genericDraft.detail === choice }} onPress={() => changeGenericDraft({detail:genericDraft.detail === choice ? '' : choice})} style={[styles.chip, genericDraft.detail === choice && styles.chipActive]}><Text style={[styles.chipText,genericDraft.detail === choice && styles.chipTextActive]}>{choice}</Text></TouchableOpacity>)}
        </View> : null}
      </View>
      )}
      </View>
      <View style={[styles.formColumn, wideComposer && styles.formColumnWide]}>
      <View style={styles.panel}>
        <View style={styles.panelHeader}>
          <MapPin color={theme.primary} size={22} />
          <View style={styles.panelHeaderCopy}>
            <Text style={styles.panelTitle}>Where did it happen?</Text>
            <Text style={styles.panelMeta}>{locationStatus}</Text>
          </View>
        </View>
        <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
          ref={venueInput} accessibilityLabel="Venue"
          returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => cityInput.current?.focus()}
          placeholder="Venue (optional)"
          placeholderTextColor={theme.placeholder}
          style={styles.input}
          value={venueName}
          onChangeText={(value) => {
            markLocationFieldsEdited();
            setVenueName(value);
            clearSavedCoordinates();
            clearSelectedVenueReference();
          }}
        />
        <View style={styles.inlineFields}>
          <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
            ref={cityInput} accessibilityLabel="City"
            returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => countryInput.current?.focus()}
            placeholder="City"
            placeholderTextColor={theme.placeholder}
            style={[styles.input, styles.inlineInput]}
            value={city}
            onChangeText={(value) => {
              markLocationFieldsEdited();
              setCity(value);
              clearSavedCoordinates();
              clearSelectedVenueReference();
            }}
          />
          <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
            ref={countryInput} accessibilityLabel="Country"
            returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()}
            placeholder="Country"
            placeholderTextColor={theme.placeholder}
            style={[styles.input, styles.inlineInput]}
            value={country}
            onChangeText={(value) => {
              markLocationFieldsEdited();
              setCountry(value);
              clearSavedCoordinates();
              clearSelectedVenueReference();
            }}
          />
        </View>
        {!!locationHints.length || isLoadingHints ? (
          <View style={styles.hintContainer}>
            {isLoadingHints ? <Text style={styles.hintLoading}>Finding matching places...</Text> : null}
            {!isLoadingHints &&
              locationHints.map((hint) => {
                const key = `${hint.provider ?? 'user'}-${hint.externalId ?? ''}-${hint.venueName ?? ''}-${hint.city ?? ''}-${hint.country ?? ''}`;
                const label = hint.venueName ? `${hint.venueName} - ${hint.city}, ${hint.country}` : `${hint.city}, ${hint.country}`;
                return (
                  <TouchableOpacity key={key} style={styles.hintItem} onPress={() => applyHint(hint)}>
                    <Text style={styles.hintItemText}>{label}</Text>
                    {hint.provider === 'google' ? <Text style={styles.hintSource}>Google Places</Text> : null}
                  </TouchableOpacity>
                );
              })}
          </View>
        ) : null}
        <TouchableOpacity
          style={styles.ghostButton}
          onPress={() => applyCurrentLocation('manual')}
          disabled={isLocating}
        >
          <Text style={styles.ghostButtonText}>{isLocating ? 'Finding nearby places...' : 'Use my current place'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.preview}>
        <View style={styles.previewTop}>
          <Text style={styles.previewKicker}>Stamp preview</Text>
          <Text style={styles.previewBadge}>{trimmedVenueName ? 'Venue' : 'City'}</Text>
        </View>
        <Text style={styles.previewTitle}>{experienceName || 'Your next experience'}</Text>
        <View style={styles.previewPlaceRow}>
          <MapPin color={theme.onPrimaryContainer} size={16} />
          <Text style={styles.previewPlace}>{trimmedVenueName ? `${trimmedVenueName} - ${placePreview}` : placePreview}</Text>
        </View>
        <Text style={styles.previewMeta}>{category === "beer" ? formatStyle(style) : genericDraft.detail || definition.label} · {audienceLabel}</Text>
        {photoUris[0] ? <RNImage source={{ uri: photoUris[0] }} style={styles.previewPhoto} /> : null}
      </View>

      </View>
      </View>
      <TouchableOpacity accessibilityState={{expanded: showDetails}} style={styles.detailsToggle} onPress={() => setShowDetails((current) => !current)}>
        <View style={styles.detailsCopy}>
          <Text style={styles.detailsTitle}>More details</Text>
          <Text style={styles.detailsMeta}>Visibility, rating, and a note.</Text>
        </View>
        <Text style={styles.detailsAction}>{showDetails ? 'Hide' : 'Add'}</Text>
      </TouchableOpacity>

      {showDetails ? (
        <View style={styles.panel}>
          {category === "beer" ? <>
          <Text style={styles.sectionLabel}>Brewery (optional)</Text>
          <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
            accessibilityLabel="Brewery or maker"
            placeholder="Brewery, maker, or taproom"
            placeholderTextColor={theme.placeholder}
            style={styles.input}
            value={breweryName}
            onChangeText={(value) => {
              breweryEditedManually.current = true;
              autoFilledBreweryForBeerName.current = '';
              setBreweryName(value);
              markBeerFieldsEdited();
            }}
          />

          </> : null}
          <Text style={styles.sectionLabel}>Visibility</Text>
          <View style={styles.audienceList}>
            {audienceOptions.map((option) => {
              const active = privacy === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  accessibilityState={{selected:active}}
                  style={[styles.audienceRow, active ? styles.audienceRowActive : undefined]}
                  onPress={() => setPrivacy(option.value)}
                >
                  <UsersRound color={active ? theme.onLinkContainer : theme.link} size={18} />
                  <View style={styles.audienceCopy}>
                    <Text style={[styles.audienceLabel, active ? styles.audienceLabelActive : undefined]}>{option.label}</Text>
                    <Text style={[styles.audienceCaption, active ? styles.audienceCaptionActive : undefined]}>{option.caption}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.sectionLabel}>Rating (optional)</Text>
          <View style={styles.ratingRow}>
            {[1, 2, 3, 4, 5].map((value) => {
              const selected = rating === String(value);
              const filled = Number(rating) >= value;
              return (
                <TouchableOpacity key={value} testID={`rating-star-${value}`} accessibilityLabel={`Rate ${value} out of 5`} accessibilityState={{selected}} {...(Platform.OS==='web'?{'aria-pressed':selected}:{})} style={styles.starButton} onPress={() => setRating(selected ? '' : String(value))}>
                  <Star color={filled ? theme.accent : theme.tertiaryText} fill={filled ? theme.accent : 'transparent'} size={26} />
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
            accessibilityLabel="Note"
            placeholder="What made this worth remembering?"
            placeholderTextColor={theme.placeholder}
            style={[styles.input, styles.noteInput]}
            value={note}
            onChangeText={setNote}
            multiline
            numberOfLines={4}
          />
        </View>
      ) : null}

      {inlineSave && !duoSide ? saveFooter : null}
    </ScrollView>
    {!inlineSave && !duoSide ? saveFooter : null}
    </KeyboardAvoidingView>
    </>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  screen: {flex: 1, backgroundColor: theme.background},
  composerTools: {flexDirection: 'column'},
  composerToolsWide: {flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between', marginBottom: 12},
  toolsCategory: {flexShrink: 0},
  mediaPanelWide: {marginBottom: 0, flexShrink: 1, alignItems: 'flex-end'},
  formColumns: {flexDirection: 'column'},
  formColumnsWide: {flexDirection: 'row', alignItems: 'flex-start', gap: 16},
  formColumn: {minWidth: 0},
  formColumnWide: {flex: 1},
  duoRequiredHint: {fontSize: 13, color: theme.secondaryText, marginBottom: 12},
  footer: {backgroundColor: theme.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border, paddingHorizontal: 16, paddingTop: 8, width: "100%", maxWidth: 760, alignSelf: "center"},
  photoActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  container: {
    flexGrow: 1,
    padding: 16,
    paddingTop: 22,
    paddingBottom: 32,
    backgroundColor: theme.background,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  topBar: {
    alignItems: 'center',
    flexDirection: Platform.OS === 'android' ? 'row-reverse' : 'row',
    justifyContent: Platform.OS === 'android' ? 'flex-end' : 'space-between',
    gap: 12, marginBottom: 14,
  },
  requiredHint: { color: theme.secondaryText, textAlign: "center", fontSize: 13, marginBottom: 6 },
  closeButton: {
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  hero: {
    marginBottom: 18,
    gap: 10,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.background,
    padding: 16,
  },
  savedWrap: {
    flexGrow: 1,
    justifyContent: 'center',
    backgroundColor: theme.background,
    padding: 24,
    gap: 14,
  },
  savedTitle: {
    color: theme.text,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: theme.heavyWeight,
  },
  savedText: {
    color: theme.secondaryText,
    fontSize: 15,
    lineHeight: 22,
  },
  savedPrimary: {
    paddingHorizontal: 16, paddingVertical: 12,
    minHeight: 50,
    borderRadius: theme.radius,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedPrimaryText: {
    textAlign: "center",
    color: theme.onPrimary,
    fontWeight: theme.heavyWeight,
  },
  savedSecondary: {
    paddingHorizontal: 16, paddingVertical: 12,
    minHeight: 48,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedSecondaryText: {
    textAlign: "center",
    color: theme.text,
    fontWeight: theme.heavyWeight,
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
    fontWeight: '800',
    fontSize: 12,
    textTransform: 'uppercase',
  },
  title: {
    color: theme.text,
    fontSize: 30,
    lineHeight: 35,
    fontWeight: theme.heavyWeight,
  },
  subtitle: {
    color: theme.secondaryText,
    lineHeight: 22,
    fontSize: 15,
    marginBottom: 16,
  },
  preview: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    padding: 16,
    marginBottom: 14,
    gap: 9,
    backgroundColor: theme.primaryContainer,
  },
  previewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  previewKicker: {
    color: theme.onPrimaryContainer,
    fontSize: 12,
    fontWeight: theme.heavyWeight,
    textTransform: 'uppercase',
  },
  previewBadge: {
    color: theme.onAccent,
    backgroundColor: theme.accentContainer,
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 12,
    fontWeight: theme.heavyWeight,
  },
  previewTitle: {
    color: theme.text,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: theme.heavyWeight,
  },
  previewPlaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewPlace: {
    color: theme.onPrimaryContainer,
    flex: 1,
    fontWeight: '800',
  },
  previewMeta: {
    color: theme.onPrimaryContainer,
    lineHeight: 20,
  },
  previewPhoto: {
    width: '100%',
    aspectRatio: 1.7,
    borderRadius: theme.radius,
    marginTop: 4,
    backgroundColor: theme.background,
  },
  panel: {
    backgroundColor: theme.surfaceRaised,
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
    gap: 10,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 2,
  },
  panelHeaderCopy: {
    flex: 1,
    minWidth: 0,
  },
  panelTitle: {
    color: theme.text,
    fontSize: 17,
    fontWeight: '800',
  },
  panelMeta: {
    color: theme.secondaryText,
    lineHeight: 18,
    marginTop: 2,
  },
  heroInput: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    color: theme.text,
    padding: 14,
    backgroundColor: theme.surface,
    fontSize: 18,
    fontWeight: '600',
  },
  heroInputEmpty: {fontWeight:'400'},
  scanStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  scanButton: {
    borderWidth: 1,
    borderColor: theme.borderStrong,
    borderRadius: theme.radius,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: theme.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scanButtonText: {
    color: theme.link,
    fontWeight: '800',
  },
  barcodePill: {
    borderWidth: 1,
    borderColor: theme.borderStrong,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: theme.linkContainer,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  barcodeText: {
    color: theme.onLinkContainer,
    fontSize: 12,
    fontWeight: theme.heavyWeight,
  },
  scannerPanel: {
    height: 260,
    borderRadius: theme.radius,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.camera,
  },
  cameraView: {
    flex: 1,
  },
  scannerOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    borderRadius: theme.radius,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  scannerText: {
    color: theme.text,
    fontWeight: '800',
  },
  scannerClose: {
    borderRadius: theme.radius,
    backgroundColor: theme.linkContainer,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  scannerCloseText: {
    color: theme.onLinkContainer,
    fontWeight: theme.heavyWeight,
  },
  input: {
    fontSize: 16,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    color: theme.text,
    padding: 12,
    backgroundColor: theme.surface,
  },
  inlineFields: {
    flexDirection: 'row',
    gap: 8,
  },
  inlineInput: {
    flex: 1,
    minWidth: 0,
  },
  typeHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  typeHint: {
    color: theme.secondaryText,
    fontSize: 12,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: theme.surface,
  },
  chipActive: {
    borderColor: theme.borderStrong,
    backgroundColor: theme.accentContainer,
  },
  chipText: {
    color: theme.text,
    fontWeight: '700',
  },
  chipTextActive: {
    color: theme.onAccent,
  },
  ghostButton: {
    borderWidth: 1,
    borderColor: theme.borderStrong,
    borderRadius: theme.radius,
    padding: 12,
    alignItems: 'center',
  },
  ghostButtonText: {
    color: theme.onPrimaryContainer,
    fontWeight: '800',
  },
  mediaPanel: { gap: 8, marginBottom: 12 },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  photoTile: {
    position: 'relative',
    width: 84,
    height: 84,
    borderRadius: theme.radius,
    overflow: 'hidden',
    backgroundColor: theme.camera,
  },
  photoThumb: {
    width: '100%',
    height: '100%',
  },
  photoRemove: {
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    borderRadius: 999,
    height: 24,
    justifyContent: 'center',
    position: 'absolute',
    right: 6,
    top: 6,
    width: 24,
  },
  photoButton: {
    flexDirection: "row", gap: 8, alignItems: "center",
    borderColor: theme.borderStrong,
    borderRadius: theme.radius,
    borderWidth: 1,
    padding: 12,
  },
  photoButtonText: {
    color: theme.link,
    fontWeight: theme.heavyWeight,
  },
  detailsToggle: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    padding: 14,
    marginBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.surface,
  },
  detailsTitle: {
    color: theme.text,
    fontWeight: '800',
    fontSize: 16,
  },
  detailsMeta: {
    color: theme.secondaryText,
    marginTop: 4,
  },
  detailsCopy: {
    flex: 1,
  },
  detailsAction: {
    color: theme.link,
    fontWeight: '800',
    flexShrink: 0,
  },
  sectionLabel: {
    color: theme.secondaryText,
    fontWeight: '800',
  },
  audienceList: {
    gap: 8,
  },
  audienceRow: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surface,
  },
  audienceRowActive: {
    backgroundColor: theme.linkContainer,
    borderColor: theme.border,
  },
  audienceCopy: {
    flex: 1,
  },
  audienceLabel: {
    color: theme.text,
    fontWeight: '800',
  },
  audienceLabelActive: {
    color: theme.onLinkContainer,
  },
  audienceCaption: {
    color: theme.secondaryText,
    marginTop: 2,
  },
  audienceCaptionActive: {
    color: theme.secondaryText,
  },
  ratingRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  starButton: {
    minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',
  },
  noteInput: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  save: {
    backgroundColor: theme.primary,
    borderRadius: theme.radius,
    padding: 14,
    alignItems: 'center',
  },
  saveText: {
    color: theme.onPrimary,
    fontWeight: theme.heavyWeight,
  },
  disabled: {
    opacity: 0.6,
  },
  hintContainer: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: theme.radius,
    overflow: 'hidden',
  },
  hintLoading: {
    color: theme.secondaryText,
    padding: 10,
    textAlign: 'center',
  },
  hintItem: {
    padding: 10,
    backgroundColor: theme.surface,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  hintItemText: {
    color: theme.secondaryText,
    fontWeight: '700',
  },
  hintSource: {
    color: theme.link,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 4,
  },
});
