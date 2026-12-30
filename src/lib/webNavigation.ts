// Use the full browser viewport for the wide top navigation.
export const WEB_HEADER_MIN_WIDTH = 960;

export function isWebHeader(platform: string, viewportWidth: number) {
  return platform === 'web' && viewportWidth >= WEB_HEADER_MIN_WIDTH;
}

export const WEB_DESTINATIONS = {
  home: { label: 'Passport', href: '/home' },
  passport: { label: 'Trails', href: '/passport' },
  discover: { label: 'Discover', href: '/discover' },
  profile: { label: 'Profile', href: '/profile' },
} as const;

export type WebDestination = keyof typeof WEB_DESTINATIONS;

export function getWebDestination(route: string) {
  return Object.prototype.hasOwnProperty.call(WEB_DESTINATIONS, route)
    ? WEB_DESTINATIONS[route as WebDestination]
    : undefined;
}

export function getWebCreationAction(route?: string) {
  if (route === 'home') return {
    kind: 'stamp', label: 'New stamp', accessibilityLabel: 'Create a new passport stamp', href: '/checkin',
  } as const;
  if (route === 'passport') return {
    kind: 'trail', label: 'New trail', accessibilityLabel: 'Create trail', href: '/trail/new',
  } as const;
  return undefined;
}
