/** Shared layout for compact controls. Content cards deliberately do not use this. */
export const centeredControlLayout = { alignItems: 'center', justifyContent: 'center' } as const;

/** Keep native touch targets large enough without forcing compact web sizing. */
export function nativeTouchTarget(platform: string, style?: { minWidth?: unknown; minHeight?: unknown } | null) {
  if (platform === 'web') return undefined;
  const minimum = platform === 'android' ? 48 : 44;
  return {
    minWidth: Math.max(minimum, typeof style?.minWidth === 'number' ? style.minWidth : minimum),
    minHeight: Math.max(minimum, typeof style?.minHeight === 'number' ? style.minHeight : minimum),
  };
}
