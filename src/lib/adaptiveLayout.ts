// Use window width and text size instead of device model or screen-pixel names.
export const ANDROID_RAIL_MIN_WIDTH = 600;
export const ANDROID_RAIL_WIDTH = 88;
export const TWO_PANE_MIN_WIDTH = 600;

export function getAdaptiveLayout(width: number, fontScale: number, platform: string, tab = false, measuredContentWidth?: number, horizontalSafeArea = 0) {
  const rail = platform === 'android' && tab && width >= ANDROID_RAIL_MIN_WIDTH;
  // A native sidebar or split-screen container can be smaller than the app window.
  const paneWidth = measuredContentWidth && measuredContentWidth > 0
    ? measuredContentWidth
    : width - (rail ? ANDROID_RAIL_WIDTH : 0);
  const availableWidth = Math.max(0, paneWidth - horizontalSafeArea);
  return {
    rail,
    availableWidth,
    // Larger accessibility text keeps the readable single-column form.
    twoPane: availableWidth >= TWO_PANE_MIN_WIDTH && fontScale <= 1.25,
    narrow: availableWidth < 400 || fontScale > 1.25,
    gutter: availableWidth >= 600 ? 24 : 16,
  };
}

// iPhone Duo's system controls reserve an asymmetric horizontal edge in
// the cover and inner landscape poses. Read geometry rather than model names.
export function hasDuoSideControls(platform: string, version: string | number, isPad: boolean, left: number, right: number) {
  return platform === 'ios' && !isPad && Number.parseInt(String(version), 10) >= 27 &&
    Math.max(left, right) >= 40 && Math.abs(left - right) >= 24;
}
