import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  getWebCreationAction, getWebDestination, isWebHeader,
  WEB_HEADER_MIN_WIDTH,
} from '../src/lib/webNavigation';

const layoutSource=()=>readFileSync('app/(tabs)/_layout.tsx','utf8');

describe('web-specific responsive navigation', () => {
  it('uses the browser viewport breakpoint without affecting native layouts', () => {
    expect(isWebHeader('web', WEB_HEADER_MIN_WIDTH - 1)).toBe(false);
    expect(isWebHeader('web', WEB_HEADER_MIN_WIDTH)).toBe(true);
    expect(isWebHeader('web', 1440)).toBe(true);
    expect(isWebHeader('ios', 1440)).toBe(false);
    expect(isWebHeader('android', 1440)).toBe(false);
    expect(WEB_HEADER_MIN_WIDTH).toBeGreaterThanOrEqual(960);
  });

  it('preserves four browser URLs and distinct contextual creation actions', () => {
    expect(['home', 'passport', 'discover', 'profile'].map(getWebDestination)).toEqual([
      {label: 'Passport', href: '/home'}, {label: 'Trails', href: '/passport'},
      {label: 'Discover', href: '/discover'}, {label: 'Profile', href: '/profile'},
    ]);
    expect(getWebDestination('other')).toBeUndefined();
    expect(getWebCreationAction('home')).toMatchObject({kind:'stamp', label:'New stamp', href:'/checkin'});
    expect(getWebCreationAction('passport')).toMatchObject({kind:'trail', label:'New trail', href:'/trail/new'});
    expect(getWebCreationAction('discover')).toBeUndefined();
    expect(getWebCreationAction('profile')).toBeUndefined();
  });

  it('uses browser links, active-page semantics, focus and motion affordances', () => {
    const nav = readFileSync('src/components/WebNavigation.web.tsx', 'utf8');
    expect(nav).toContain('<nav');
    expect(nav).toContain('aria-current={state.index===index');
    expect(nav).toContain('href={destination.href}');
    expect(nav).toContain('href={creation.href}');
    expect(nav).toContain('e.metaKey');
    expect(nav).toContain('e.ctrlKey');
    expect(nav).toContain('canPreventDefault:true');
    expect(nav).toContain('!result.defaultPrevented');
    expect(nav).toContain(':focus-visible');
    expect(nav).toContain('<header');
    expect(layoutSource()).toContain("webWide ? 'top'");
    expect(nav).toContain('useHoppinTheme()');
  });

  it('does not render a duplicate desktop create action in page headers or empty states', () => {
    const layout = readFileSync('app/(tabs)/_layout.tsx', 'utf8');
    expect(layout).toContain('tabBar={webWide ? (props) => <WebNavigation');
    expect(layout).toContain('isWebHeader(Platform.OS, width)');
    const home = readFileSync('app/(tabs)/home/index.tsx', 'utf8');
    const trails = readFileSync('app/(tabs)/passport/index.tsx', 'utf8');
    expect(home).toContain('Platform.OS === "web" && !webHeader ? <StampAction');
    expect(home).toContain('!webHeader ? <Link href="/checkin"');
    expect(trails).toContain('Platform.OS === "web" && !webHeader ? <HeaderAddAction');
    expect(trails).toContain('!webHeader ? <Link href="/trail/new"');
  });
});

describe('static web release and fallback states', () => {
  it('includes Expo streaming document assets and dynamic path rewrites', () => {
    const html = readFileSync('app/+html.tsx', 'utf8');
    expect(html).toContain('useServerDocumentContext()');
    expect(html).toContain('{headNodes}');
    expect(html).toContain('{bodyNodes}');
    const routes = JSON.parse(readFileSync('vercel.json','utf8')).rewrites;
    expect(routes).toContainEqual({source:'/trail/:id', destination:'/trail/[id]'});
    expect(routes).toContainEqual({source:'/user/:slug', destination:'/user/[slug]'});
    expect(JSON.parse(readFileSync('package.json','utf8')).scripts['vercel-build']).toContain('verify-web-export.cjs');
  });

  it('flattens linked Discover card styles for the Expo Link Slot on web', () => {
    const discover = readFileSync('app/(tabs)/discover/index.tsx', 'utf8');
    expect(discover).toContain('StyleSheet.flatten([styles.stampCard');
    expect(discover).toContain('StyleSheet.flatten([styles.trailCard');
  });

  it('replaces missing/unavailable web maps with usable stamp cities, not setup instructions', () => {
    const map = readFileSync('src/components/CityPassportMap.web.tsx','utf8');
    expect(map).toContain('Passport cities');
    expect(map).toContain('onSelectVisit(resolveVisit(cityMapByKey, stamp))');
    expect(map).not.toContain('Set EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY');
    expect(map).not.toContain("backgroundColor: 'rgba(7, 16, 34, 0.9)'");
  });
});
