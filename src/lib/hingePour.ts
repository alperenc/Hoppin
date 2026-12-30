export type HingeStatus = 'unknown' | 'closed' | 'partial' | 'open';
export type HingeSample = {
  available: boolean; degrees: number; status: HingeStatus;
  divisionAxis: 'none' | 'horizontal' | 'vertical';
  divisionStart: number; divisionEnd: number;
};
export const unavailableHinge: HingeSample = {
  available: false, degrees: 180, status: 'unknown',
  divisionAxis: 'none', divisionStart: 0.5, divisionEnd: 0.5,
};
export const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));

export function hingePourRate(previous: HingeSample, next: HingeSample, previousRate: number) {
  if (!next.available || next.status !== 'partial' || next.divisionAxis !== 'horizontal' ||
      next.degrees > 150 || next.degrees < 25) return 0;
  // Reopening stops the tap immediately; holding a folded position keeps it running.
  if (next.degrees - previous.degrees > 1.5) return 0;
  if (previousRate === 0 && previous.degrees - next.degrees < 1.5) return 0;
  return 0.12 + 0.35 * clamp((150 - next.degrees) / 100);
}

export function fillGlass(progress: number, rate: number, elapsedSeconds: number) {
  // Cap elapsed time so backgrounding or changing displays can't instantly fill the glass.
  return clamp(progress + Math.max(0, rate) * clamp(elapsedSeconds, 0, 0.1));
}

export type HingePourMotion = { rate: number; pendingCloseUntil: number };
export const idleHingeMotion: HingePourMotion = { rate: 0, pendingCloseUntil: 0 };

/** Sensor events and window-layout events can arrive in either order on Android. */
export function advanceHingePour(previous: HingeSample, next: HingeSample, motion: HingePourMotion, nowMs: number): HingePourMotion {
  const delta = previous.degrees - next.degrees;
  if (!next.available || next.status !== 'partial' || next.degrees > 150 || next.degrees < 25 ||
      delta < -1.5 || next.divisionAxis === 'vertical') return idleHingeMotion;
  if (next.divisionAxis === 'none') {
    // Preserve recent closing motion while Android reports the new window geometry.
    return { rate: 0, pendingCloseUntil: delta >= 1.5 ? nowMs + 1800 : motion.pendingCloseUntil };
  }
  const rate = hingePourRate(previous, next, motion.rate);
  if (rate > 0) return { rate, pendingCloseUntil: 0 };
  if (motion.pendingCloseUntil > nowMs && previous.divisionAxis === 'none') {
    return { rate: hingePourRate({ ...previous, degrees: next.degrees + 2 }, next, 0), pendingCloseUntil: 0 };
  }
  return idleHingeMotion;
}
