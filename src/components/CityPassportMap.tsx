import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppTouchable as TouchableOpacity } from '@/src/components/AppTouchable';
import MapView, { Marker } from 'react-native-maps';
import { CityStamp, CityVisit } from '@/src/types/hoppin';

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

const cityKey = (city: string, country: string) => `${city.toLowerCase()}-${country.toLowerCase()}`;

export function CityPassportMap({
  cityMapByKey,
  region,
  selectedVisit,
  stamps,
  onSelectVisit,
}: CityPassportMapProps) {
  const { theme, styles } = useThemedStyles(makeStyles);
  const regionKey = [
    region.latitude.toFixed(3),
    region.longitude.toFixed(3),
    region.latitudeDelta.toFixed(3),
    region.longitudeDelta.toFixed(3),
  ].join(':');

  const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY?.trim();
  if (Platform.OS === 'android' && (!mapsKey || mapsKey === 'your-android-maps-key')) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackTitle}>Passport cities</Text>
        <Text style={styles.fallbackText}>Choose a city to explore the stamps you collected there.</Text>
        <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
          {stamps.map((stamp) => (
            <TouchableOpacity key={`${stamp.city}-${stamp.country}`} style={styles.city} onPress={() => onSelectVisit(
              cityMapByKey.get(cityKey(stamp.city, stamp.country)) ?? {
                city: stamp.city, country: stamp.country, firstVisitedAt: stamp.lastVisitedAt,
                lastVisitedAt: stamp.lastVisitedAt, checkinCount: stamp.count,
              }
            )}>
              <Text style={styles.fallbackTitle}>{stamp.city}, {stamp.country}</Text>
              <Text style={styles.fallbackText}>{stamp.count} {stamp.count === 1 ? 'stamp' : 'stamps'}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    );
  }

  return (
    <MapView key={regionKey} style={styles.map} initialRegion={region} userInterfaceStyle={theme.isDark ? "dark" : "light"}>
      {stamps.map((stamp) => {
        const matchedVisit = cityMapByKey.get(cityKey(stamp.city, stamp.country));
        const selected = selectedVisit?.city === stamp.city && selectedVisit?.country === stamp.country;

        return (
          <Marker
            key={`${stamp.city}-${stamp.country}`}
            coordinate={{
              latitude: stamp.lat,
              longitude: stamp.lng,
            }}
            title={`${stamp.city}, ${stamp.country}`}
            description={`${stamp.count} {stamp.count === 1 ? 'stamp' : 'stamps'}`}
            pinColor={selected ? theme.accent : theme.primary}
            onPress={() => {
              onSelectVisit(
                matchedVisit ?? {
                  city: stamp.city,
                  country: stamp.country,
                  firstVisitedAt: stamp.lastVisitedAt,
                  lastVisitedAt: stamp.lastVisitedAt,
                  checkinCount: stamp.count,
                },
              );
            }}
          />
        );
      })}
    </MapView>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  fallback: { maxHeight: 320, minHeight: 140, backgroundColor: theme.surface, borderRadius: theme.radius, padding: 12, gap: 8 },
  fallbackTitle: { color: theme.text, fontWeight: '700' },
  fallbackText: { color: theme.secondaryText },
  city: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.border },
  map: {
    height: 320,
    borderRadius: theme.radius,
  },
});
