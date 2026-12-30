import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { light, dark } from '../src/lib/themePalette';

function luminance(rgb: string) {
  return [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
    const v = parseInt(rgb.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return sum + weight * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
}
function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
describe('release visual acceptance checks', () => {
  const semanticPairs = [
    ['text', 'background'], ['text', 'surface'], ['text', 'surfaceRaised'], ['text', 'surfaceMuted'],
    ['secondaryText', 'background'], ['secondaryText', 'surface'], ['secondaryText', 'surfaceRaised'],
    ['tertiaryText', 'surface'], ['tertiaryText', 'surfaceRaised'],
    ['placeholder', 'surface'], ['placeholder', 'surfaceRaised'], ['placeholder','surfaceMuted'],
    ['primary','background'], ['onPrimary','primary'], ['onPrimaryContainer','primaryContainer'],
    ['link','surface'], ['link','background'], ['onLinkContainer','linkContainer'],
    ['accent','accentContainer'], ['onAccent','accentContainer'], ['danger','dangerContainer'],
  ] as const;
  for (const [name, theme] of [['light', light], ['dark', dark]] as const) {
    it(`maintains at least 4.5:1 text contrast across ${name} semantic combinations`, () => {
      for (const [fg, bg] of semanticPairs) expect(contrast(theme[fg], theme[bg]), `${fg}/${bg}`).toBeGreaterThanOrEqual(4.5);
    });
  }
  it('follows the system appearance in both Expo and native Android config', () => {
    expect(JSON.parse(readFileSync('app.json', 'utf8')).expo.userInterfaceStyle).toBe('automatic');
    // Fresh source-only checkouts can run unit tests before native generation.
    // CI explicitly generates Android first to exercise this additional contract.
    const nativeStrings = 'android/app/src/main/res/values/strings.xml';
    if (existsSync(nativeStrings)) {
      const xml = readFileSync(nativeStrings, 'utf8');
      expect(xml).toMatch(/name="expo_system_ui_user_interface_style"[^>]*>automatic<\/string>/);
    }
  });
  it('ships both unmodified official Google aspect ratios and uses accessible button label', () => {
    for (const platform of ['ios', 'android-web']) for (const mode of ['light','dark']) {
      const png = readFileSync(`assets/google-signin/${platform}-${mode}.png`);
      expect(png.subarray(1, 4).toString()).toBe('PNG');
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(platform === 'ios' ? [752,176] : [720,160]);
    }
    const component = readFileSync('src/components/GoogleSignInButton.tsx','utf8');
    expect(component).toContain('accessibilityLabel="Sign in with Google"');
    expect(component).not.toContain('tintColor');
    expect(readFileSync('app/auth.tsx','utf8')).not.toMatch(/googleMarkText|googleMark:/);
  });
  it('gives each input a persistent accessibility label and every rating star a spoken label', () => {
    const routes = ['app','src/components'].flatMap(dir=>readdirSync(dir,{recursive:true}).filter(f=>String(f).endsWith('.tsx')).map(f=>`${dir}/${f}`));
    for (const route of routes) {
      const source = readFileSync(route,'utf8');
      for (const match of source.matchAll(/<TextInput\b[\s\S]*?\/>/g)) {
        expect(match[0].includes('accessibilityLabel='), String(route) + ': ' + match[0].slice(0,120)).toBe(true);
      }
    }
    const checkin = readFileSync('app/checkin.tsx','utf8');
    expect(checkin).toContain('Rate ${value} out of 5');
  });
});

describe('reviewed copy and selected-state regressions', () => {
  it('uses the correct selected color role on privacy and country filters', () => {
    const detail = readFileSync('src/components/TrailDetailPanel.tsx','utf8');
    const passport = readFileSync('app/(tabs)/passport/index.tsx','utf8');
    expect(detail).toMatch(/privacyChipActive:\s*\{\s*backgroundColor: theme\.primaryContainer/);
    expect(detail).toMatch(/privacyChipTextActive:\s*\{\s*color: theme\.onPrimaryContainer/);
    expect(passport).toMatch(/chipActive:\s*\{\s*backgroundColor: theme\.primaryContainer/);
    expect(passport).toMatch(/chipTextActive:\s*\{\s*color: theme\.onPrimaryContainer/);
  });
  it('keeps the Trails create action in the global trailing toolbar, not a stretched pane CTA', () => {
    const trails = readFileSync('app/(tabs)/passport/index.tsx','utf8');
    expect(trails).toContain('<Stack.Toolbar placement="right">');
    expect(trails).toContain('icon={addActionIcons.trail}');
    expect(trails).toContain('accessibilityLabel="Create trail"');
    expect(trails).toContain('<IosCreateAction kind="trail"');
    expect(trails).toContain('iosPlacement.sideControls');
    expect(trails).toContain('testID="new-trail-action"');
    expect(trails).toContain('<MaterialAddFab kind="trail"');
    expect(trails.indexOf('{wide ? hero : null}')).toBeLessThan(trails.indexOf('<View style={[styles.splitShell, wide && styles.splitWide]}>'));
    expect(trails).toContain('{!wide ? hero : null}');
    expect(trails).not.toContain('styles.compactHero');
    const passport = readFileSync('app/(tabs)/home/index.tsx','utf8');
    expect(passport).toContain('icon={addActionIcons.stamp}');
    expect(passport).toContain('accessibilityLabel="Create a new passport stamp"');
    expect(passport).toContain('<MaterialAddFab kind="stamp"');
    expect(passport).toContain('<IosCreateAction kind="stamp"');
    expect(passport).toContain('iosPlacement.sideControls');
    const rail = readFileSync('app/(tabs)/_layout.tsx','utf8');
    expect(rail).toContain('<MaterialAddFab kind={kind}');
    expect(rail).not.toContain('<BottomTabBar');
    expect(rail).toContain('accessibilityRole="tab"');
    expect(rail).toContain('props.navigateToTab(route.key)');
    expect(rail).toContain("type: 'tabPress', target: route.key, canPreventDefault: true");
    expect(rail).toContain('minHeight: 64');
  });
  it('lets UIKit provide the four native tab root titles and their scroll behaviour', () => {
    const root = readFileSync('src/components/TabRootStack.tsx', 'utf8');
    expect(root).toContain("headerLargeTitleEnabled: Platform.OS === 'ios'");
    expect(root).not.toContain('headerStyle:');
    for (const [route, title] of [['home','Passport'],['passport','Trails'],['discover','Discover'],['profile','Profile']]) {
      expect(readFileSync(`app/(tabs)/${route}/_layout.tsx`, 'utf8')).toContain(`<TabRootStack title="${title}"`);
    }
    expect(readFileSync('src/components/IosCreateAction.tsx','utf8')).toContain('GlassView');
  });
  it('ships distinct 24pt template add symbols at three display densities', () => {
    for (const name of ['passport-add', 'trail-add']) {
      for (const density of [1, 2, 3]) {
        const png = readFileSync(`assets/toolbar/${name}${density === 1 ? '' : `@${density}x`}.png`);
        expect(png.subarray(1, 4).toString()).toBe('PNG');
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([24*density, 24*density]);
      }
    }
    expect(readFileSync('assets/toolbar/passport-add@3x.png').equals(readFileSync('assets/toolbar/trail-add@3x.png'))).toBe(false);
    const fab = readFileSync('src/components/MaterialAddFab.tsx', 'utf8');
    expect(fab).toContain('width:56,height:56');
    expect(fab).toContain('borderRadius:16');
  });
  it('distinguishes category map loading/failure from a genuinely empty passport', () => {
    const home = readFileSync('app/(tabs)/home/index.tsx','utf8');
    expect(home).toContain('categoryMapPending ?');
    expect(home).toContain('Loading places…');
    expect(home).toContain('Retry category map');
  });
  it('uses singular count copy in Discover', async () => {
    const {countLabel} = await import('../src/lib/countLabel');
    expect(countLabel(1,'person','people')).toBe('1 person');
    expect(countLabel(2,'person','people')).toBe('2 people');
    expect(countLabel(1,'stamp')).toBe('1 stamp');
    expect(countLabel(0,'route')).toBe('0 routes');
    expect(readFileSync('app/(tabs)/discover/index.tsx','utf8')).not.toMatch(/\{filteredFeed\.length\} stamps|\{filteredTrails\.length\} routes|\{creators\.length\} people/);
  });
});
