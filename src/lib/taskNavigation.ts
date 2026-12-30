import type { Href, useRouter } from 'expo-router';

// A temporary task is presented differently from a detail page. On Apple
// platforms use UIKit's adaptive sheet (including iPad); Android uses a
// full-screen destination with a system-style upward transition.
export function taskPresentation(platform: string) {
  return platform === 'ios'
    ? { presentation: 'modal' as const, animation: 'default' as const }
    : platform === 'android'
      ? { presentation: 'card' as const, animation: 'fade_from_bottom' as const }
      : { presentation: 'card' as const, animation: 'default' as const };
}

// Long creation tasks on a Duo side-control window get the full scene, not
// a narrow page sheet with a second, mismatched horizontal safe area.
export function composerPresentation(platform: string, duoSide: boolean) {
  return platform === 'ios' && duoSide
    ? { presentation: 'fullScreenModal' as const, animation: 'default' as const }
    : taskPresentation(platform);
}

// The post-save celebration is an immersive task, not a second stacked page
// inside the check-in sheet. Full-screen presentation gives it the real scene
// geometry and valid accessibility coordinates on both compact and folded iOS.
export function ritualPresentation(platform: string) {
  return platform === 'ios'
    ? { presentation: 'fullScreenModal' as const, animation: 'default' as const }
    : taskPresentation(platform);
}

// Pop the actual task, never replace it with a second copy of its parent.
// A direct deep link has no parent: use the supplied safe fallback.
export function dismissTask(router: Pick<ReturnType<typeof useRouter>, 'canGoBack' | 'back' | 'replace'>, fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
