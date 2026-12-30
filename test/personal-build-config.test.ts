import { afterEach, describe, expect, it, vi } from 'vitest';

const base = { name: 'Hoppin', ios: { bundleIdentifier: 'com.hoppin.app', supportsTablet: true }, android: { package: 'com.hoppin.app' }, plugins: ['expo-router'] };
const build = require('../app.config.js') as (args: { config: typeof base }) => typeof base;

afterEach(() => vi.unstubAllEnvs());

describe('personal device build config', () => {
  it('keeps the regular app identifiers unless explicitly selected', () => {
    vi.stubEnv('HOPPIN_PERSONAL_BUILD', '');
    vi.stubEnv('EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY', 'your-android-maps-key');
    const config = build({ config: base });
    expect(config.ios.bundleIdentifier).toBe('com.hoppin.app');
    expect(config.android.package).toBe('com.hoppin.app');
    expect(config.plugins).toEqual(['expo-router']);
  });
  it('uses separate personal-device identifiers without a maps key', () => {
    vi.stubEnv('HOPPIN_PERSONAL_BUILD', '1');
    vi.stubEnv('EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY', '');
    const config = build({ config: base });
    expect(config.name).toBe('Hoppin Dev');
    expect(config.ios.bundleIdentifier).toBe('com.alperenc.hoppin.dev');
    expect(config.ios.supportsTablet).toBe(true);
    expect(config.android.package).toBe('com.hoppin.app.dev');
    expect(config.plugins).toEqual(['expo-router']);
  });
});
