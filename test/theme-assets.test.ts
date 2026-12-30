import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const config = JSON.parse(readFileSync('app.json', 'utf8')).expo;
function pngInfo(path: string) {
  const buffer = readFileSync(join(process.cwd(), path));
  expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  // Check IHDR metadata without coupling tests to an image-processing dependency.
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), colorType: buffer[25] };
}

describe('theme-aware native asset configuration', () => {
  it('uses correctly sized opaque standard/tinted icons and transparent dark art on iOS', () => {
    const { light, dark, tinted } = config.ios.icon;
    expect(pngInfo(light)).toEqual({ width: 1024, height: 1024, colorType: 2 });
    expect(pngInfo(dark)).toEqual({ width: 1024, height: 1024, colorType: 6 });
    expect(pngInfo(tinted)).toEqual({ width: 1024, height: 1024, colorType: 2 });
  });
  it('provides a transparent Android adaptive foreground and monochrome layer', () => {
    const { foregroundImage, monochromeImage, backgroundColor } = config.android.adaptiveIcon;
    expect(pngInfo(foregroundImage)).toEqual({ width: 1024, height: 1024, colorType: 6 });
    expect(pngInfo(monochromeImage)).toEqual({ width: 1024, height: 1024, colorType: 6 });
    expect(backgroundColor).toBe('#165745');
  });
  it('keeps paired transparent wordmarks in the approved route proportions', () => {
    const light = pngInfo('assets/wordmark-light.png');
    expect(light.width).toBe(1200);
    expect(light.width / light.height).toBeGreaterThan(3);
    expect(light.colorType).toBe(6);
    expect(pngInfo('assets/wordmark-dark.png')).toEqual(light);
  });
  it('follows the system and uses paired theme-matched splash art', () => {
    expect(config.userInterfaceStyle).toBe('automatic');
    const splash = config.plugins.find((plugin: string[]) => plugin[0] === 'expo-splash-screen')[1];
    expect(splash.backgroundColor).toBe('#F6F4ED');
    expect(splash.dark.backgroundColor).toBe('#111C18');
    expect(splash.image).not.toBe(splash.dark.image);
    expect(pngInfo(splash.image).colorType).toBe(6);
    expect(pngInfo(splash.dark.image).colorType).toBe(6);
  });
});
