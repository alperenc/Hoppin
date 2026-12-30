import { PassportAtlas } from '@/src/components/PassportAtlas.web';
import { countLabel } from '@/src/lib/countLabel';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { createElement, type ComponentType, type ComponentProps, type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppTouchable } from '@/src/components/AppTouchable';
import { MapPin } from 'lucide-react-native';
import { CityStamp, CityVisit } from '@/src/types/hoppin';

const CityButton = AppTouchable as ComponentType<ComponentProps<typeof AppTouchable> & {'aria-pressed'?: boolean}>;

export type MapRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

type CityPassportMapProps = {
  cityMapByKey: Map<string, CityVisit>;
  emptyMapMeta?: string;
  emptyMapTitle?: string;
  region: MapRegion;
  selectedVisit: CityVisit | null;
  stamps: CityStamp[];
  onSelectVisit: (visit: CityVisit) => void;
};

type GoogleLatLngLiteral = {
  lat: number;
  lng: number;
};

type GoogleMapsNamespace = {
  ControlPosition?: {
    RIGHT_BOTTOM?: number;
  };
  LatLngBounds: new () => {
    extend(position: GoogleLatLngLiteral): void;
  };
  Map: new (
    element: HTMLElement,
    options: {
      center: GoogleLatLngLiteral;
      clickableIcons?: boolean;
      controlSize?: number;
      disableDefaultUI?: boolean;
      fullscreenControl?: boolean;
      gestureHandling?: string;
      mapTypeControl?: boolean;
      restriction?: {
        latLngBounds: {
          north: number;
          south: number;
          east: number;
          west: number;
        };
        strictBounds: boolean;
      };
      streetViewControl?: boolean;
      styles?: unknown[];
      zoom: number;
      zoomControl?: boolean;
      zoomControlOptions?: {
        position: number;
      };
    }
  ) => {
    fitBounds(bounds: unknown, padding?: number): void;
    panTo(position: GoogleLatLngLiteral): void;
    setCenter(position: GoogleLatLngLiteral): void;
    setZoom(zoom: number): void;
  };
  Marker: new (options: {
    clickable?: boolean;
    icon?: unknown;
    label?: {
      color: string;
      fontSize: string;
      fontWeight: string;
      text: string;
    };
    map: unknown;
    position: GoogleLatLngLiteral;
    title?: string;
    zIndex?: number;
  }) => {
    addListener(eventName: string, callback: () => void): void;
    setMap(map: unknown | null): void;
  };
  SymbolPath: {
    CIRCLE: number;
  };
};

type GoogleMapsWindow = Window & {
  google?: {
    maps?: Partial<GoogleMapsNamespace>;
  };
  __hoppinGoogleMapsLoaded?: () => void;
  __hoppinGoogleMapsPromise?: Promise<GoogleMapsNamespace>;
};

const googleMapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY?.trim();
const cityKey = (city: string, country: string) => `${city.toLowerCase()}-${country.toLowerCase()}`;
const scriptId = 'hoppin-google-maps-js';
const googleMapsCallbackName = '__hoppinGoogleMapsLoaded';
type MapLoadFailure = 'missing-key' | 'script-failed' | 'initialize-failed';
const mapCanvasStyle: CSSProperties = {
  height: 258,
  minHeight: 258,
  width: '100%',
};

const zoomFromRegion = (region: MapRegion) => {
  const delta = Math.max(region.latitudeDelta, region.longitudeDelta);
  if (delta <= 0.08) return 13;
  if (delta <= 0.2) return 12;
  if (delta <= 0.5) return 11;
  if (delta <= 1) return 10;
  if (delta <= 4) return 8;
  if (delta <= 12) return 6;
  if (delta <= 45) return 4;
  return 2;
};

const markerIcon = (maps: GoogleMapsNamespace, selected: boolean, theme: HoppinTheme) => ({
  path: maps.SymbolPath.CIRCLE,
  scale: selected ? 16 : 13,
  fillColor: selected ? theme.accent : theme.primary,
  fillOpacity: 1,
  strokeColor: selected ? '#fef3c7' : theme.onPrimaryContainer,
  strokeWeight: 3,
});

const resolveVisit = (cityMapByKey: Map<string, CityVisit>, stamp: CityStamp): CityVisit =>
  cityMapByKey.get(cityKey(stamp.city, stamp.country)) ?? {
    city: stamp.city,
    country: stamp.country,
    firstVisitedAt: stamp.lastVisitedAt,
    lastVisitedAt: stamp.lastVisitedAt,
    checkinCount: stamp.count,
  };

const getReadyGoogleMaps = (targetWindow: GoogleMapsWindow): GoogleMapsNamespace | null => {
  const maps = targetWindow.google?.maps;

  if (
    maps &&
    typeof maps.Map === 'function' &&
    typeof maps.Marker === 'function' &&
    typeof maps.LatLngBounds === 'function' &&
    maps.SymbolPath
  ) {
    return maps as GoogleMapsNamespace;
  }

  return null;
};

const loadGoogleMaps = () => {
  if (!googleMapsKey || typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Maps key is not configured.'));
  }

  const targetWindow = window as GoogleMapsWindow;
  const readyMaps = getReadyGoogleMaps(targetWindow);
  if (readyMaps) {
    return Promise.resolve(readyMaps);
  }

  if (targetWindow.__hoppinGoogleMapsPromise) {
    return targetWindow.__hoppinGoogleMapsPromise;
  }

  targetWindow.__hoppinGoogleMapsPromise = new Promise((resolve, reject) => {
    const existingScript = document.getElementById(scriptId) as HTMLScriptElement | null;

    const settleIfReady = () => {
      const loadedMaps = getReadyGoogleMaps(targetWindow);

      if (loadedMaps) {
        resolve(loadedMaps);
        return true;
      }

      return false;
    };

    if (settleIfReady()) {
      return;
    }

    targetWindow.__hoppinGoogleMapsLoaded = () => {
      if (!settleIfReady()) {
        reject(new Error('Google Maps did not initialize.'));
      }
    };

    const script =
      existingScript ??
      Object.assign(document.createElement('script'), {
        async: true,
        defer: true,
        id: scriptId,
        src: `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(googleMapsKey)}&v=weekly&loading=async&callback=${googleMapsCallbackName}`,
      });

    script.addEventListener('load', () => {
      settleIfReady();
    });
    script.addEventListener('error', () => {
      reject(new Error('Google Maps failed to load.'));
    });

    if (!existingScript) {
      document.head.appendChild(script);
    }
  });

  return targetWindow.__hoppinGoogleMapsPromise;
};

export function CityPassportMap({
  cityMapByKey,
  emptyMapMeta,
  emptyMapTitle,
  region,
  selectedVisit,
  stamps,
  onSelectVisit,
}: CityPassportMapProps) {
  const { theme, styles } = useThemedStyles(makeStyles);
  const mapElementRef = useRef<HTMLElement | null>(null);
  const mapRef = useRef<InstanceType<GoogleMapsNamespace['Map']> | null>(null);
  const markersRef = useRef<Array<InstanceType<GoogleMapsNamespace['Marker']>>>([]);
  const [maps, setMaps] = useState<GoogleMapsNamespace | null>(null);
  const [loadFailure, setLoadFailure] = useState<MapLoadFailure | null>(null);

  const selectedStamp = useMemo(() => {
    if (!selectedVisit) {
      return stamps[0];
    }
    return stamps.find((stamp) => stamp.city === selectedVisit.city && stamp.country === selectedVisit.country) ?? stamps[0];
  }, [selectedVisit, stamps]);

  useEffect(() => {
    let mounted = true;

    if (!googleMapsKey) {
      setLoadFailure('missing-key');
      return;
    }

    loadGoogleMaps()
      .then((loadedMaps) => {
        if (!mounted) {
          return;
        }
        setMaps(loadedMaps);
        setLoadFailure(null);
      })
      .catch(() => {
        if (mounted) {
          setLoadFailure('script-failed');
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!maps || !mapElementRef.current || mapRef.current) {
      return;
    }

    const zoomControlPosition = maps.ControlPosition?.RIGHT_BOTTOM;
    const zoomControlOptions = typeof zoomControlPosition === 'number' ? { position: zoomControlPosition } : undefined;

    try {
      mapRef.current = new maps.Map(mapElementRef.current, {
        center: { lat: region.latitude, lng: region.longitude },
        clickableIcons: false,
        controlSize: 26,
        disableDefaultUI: true,
        fullscreenControl: false,
        gestureHandling: 'cooperative',
        mapTypeControl: false,
        restriction: {
          latLngBounds: { north: 85, south: -85, east: 180, west: -180 },
          strictBounds: false,
        },
        streetViewControl: false,
        zoom: zoomFromRegion(region),
        zoomControl: true,
        zoomControlOptions,
      });
    } catch (error) {
      console.error('[Hoppin] Google Maps failed to initialize', {
        error,
        hostHeight: mapElementRef.current.clientHeight,
        hostWidth: mapElementRef.current.clientWidth,
      });
      setLoadFailure('initialize-failed');
    }
  }, [maps, region.latitude, region.longitude]);

  useEffect(() => {
    if (!maps || !mapRef.current) {
      return;
    }

    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current = [];

    if (!stamps.length) {
      mapRef.current.setCenter({ lat: region.latitude, lng: region.longitude });
      mapRef.current.setZoom(zoomFromRegion(region));
      return;
    }

    const bounds = new maps.LatLngBounds();

    markersRef.current = stamps.map((stamp) => {
      const selected = selectedVisit?.city === stamp.city && selectedVisit?.country === stamp.country;
      const position = { lat: stamp.lat, lng: stamp.lng };
      bounds.extend(position);

      const marker = new maps.Marker({
        clickable: true,
        icon: markerIcon(maps, selected, theme),
        label: {
          color: selected ? '#451a03' : theme.onPrimary,
          fontSize: '12px',
          fontWeight: '800',
          text: String(Math.max(1, stamp.count)),
        },
        map: mapRef.current,
        position,
        title: `${stamp.city}, ${stamp.country}`,
        zIndex: selected ? 2 : 1,
      });

      marker.addListener('click', () => {
        onSelectVisit(resolveVisit(cityMapByKey, stamp));
      });

      return marker;
    });

    if (stamps.length === 1) {
      mapRef.current.panTo({ lat: stamps[0].lat, lng: stamps[0].lng });
      mapRef.current.setZoom(9);
      return;
    }

    mapRef.current.fitBounds(bounds, 56);
  }, [cityMapByKey, maps, onSelectVisit, region.latitude, region.longitude, selectedVisit, stamps]);

  if (loadFailure || !googleMapsKey || !maps) {
    return (
      <View style={styles.map}>
        {stamps.length ? (
          <View style={styles.fallback}>
            <PassportAtlas stamps={stamps} selected={selectedStamp} onSelect={stamp=>onSelectVisit(resolveVisit(cityMapByKey, stamp))}/>
            <Text accessibilityRole="header" style={styles.mapTitle}>Passport cities</Text>
            <Text style={styles.mapMeta}>Choose a city to see the experiences you collected there.</Text>
            <ScrollView horizontal style={styles.cityList} showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10,paddingBottom:4}}>
              {stamps.map(stamp => {
                const active = selectedVisit?.city === stamp.city && selectedVisit?.country === stamp.country;
                return <CityButton key={cityKey(stamp.city, stamp.country)}
                  accessibilityLabel={`${stamp.city}, ${stamp.country}, ${countLabel(stamp.count, 'stamp')}`}
                  accessibilityState={{selected: active}} aria-pressed={active}
                  style={[styles.cityRow, active && styles.cityRowActive]}
                  onPress={() => onSelectVisit(resolveVisit(cityMapByKey, stamp))}>
                  <MapPin size={20} color={theme.primary}/>
                  <View style={styles.cityText}>
                    <Text style={styles.cityTitle}>{stamp.city}, {stamp.country}</Text>
                    <Text style={styles.mapMeta}>{countLabel(stamp.count, 'stamp')}</Text>
                  </View>
                </CityButton>;
              })}
            </ScrollView>
          </View>
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.mapTitle}>{emptyMapTitle ?? 'Your passport map is waiting'}</Text>
            <Text style={styles.mapMeta}>{emptyMapMeta ?? 'Add an experience in a city to light up the passport.'}</Text>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.map}>
      {createElement('div', {
        ref: (element: HTMLDivElement | null) => {
          mapElementRef.current = element;
        },
        style: mapCanvasStyle,
      })}

      <View style={styles.mapCopy}>
        <Text style={styles.mapTitle}>
          {selectedStamp ? `${selectedStamp.city}, ${selectedStamp.country}` : emptyMapTitle ?? 'Your passport map is waiting'}
        </Text>
        <Text style={styles.mapMeta}>
          {selectedStamp
            ? `${countLabel(selectedStamp.count, 'stamp')} saved here`
            : emptyMapMeta ?? 'Add an experience in a city to light up the passport.'}
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  map: {
    minHeight: 280,
    borderRadius: theme.radius,
    backgroundColor: theme.background,
    overflow: 'hidden',
  },
  fallback: { padding: 0, gap: 10 },
  cityList: { maxHeight: 98 },
  cityRow: { minHeight: 48, minWidth: 162, borderRadius: theme.controlRadius, flexDirection: 'row', alignItems: 'center', padding: 10, gap: 10, marginTop: 6 },
  cityRowActive: { backgroundColor: theme.primaryContainer },
  cityText: { flex: 1, minWidth: 0 },
  cityTitle: { fontSize: 15, fontWeight: '700', color: theme.text },
  emptyState: {
    minHeight: 258,
    justifyContent: 'center',
    padding: 16,
  },
  mapCopy: {
    margin: 12,
    marginTop: 0,
    borderRadius: theme.radius,
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderWidth: 1,
    padding: 12,
  },
  mapTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 3,
  },
  mapMeta: {
    color: theme.secondaryText,
    marginTop: 4,
  },
});
