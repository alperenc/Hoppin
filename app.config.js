// Personal-device builds stay separate from any future store release.
module.exports = ({ config }) => {
  const personal = process.env.HOPPIN_PERSONAL_BUILD === '1';
  const candidateKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY?.trim();
  const mapsKey = candidateKey && candidateKey !== 'your-android-maps-key' ? candidateKey : undefined;
  return {
    ...config,
    ...(personal ? {
      name: 'Hoppin Dev',
      ios: { ...config.ios, bundleIdentifier: 'com.alperenc.hoppin.dev' },
      android: { ...config.android, package: 'com.hoppin.app.dev' },
    } : {}),
    plugins: [
      ...(config.plugins ?? []),
      ...(mapsKey ? [['react-native-maps', { androidGoogleMapsApiKey: mapsKey }]] : []),
    ],
  };
};
