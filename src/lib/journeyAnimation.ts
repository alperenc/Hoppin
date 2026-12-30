import route from '../../assets/brand/journey-route.json';

/** One journey, at nearly constant speed with gentle departure and arrival. */
export const JOURNEY_DURATION_MS = 1850;

export function journeyFrame(elapsedMs: number, reduceMotion = false) {
  const time = reduceMotion ? 1 : Math.max(0, Math.min(1, elapsedMs / JOURNEY_DURATION_MS));
  const progress = time - 0.09 * Math.sin(2 * Math.PI * time);
  const distance = route.length * progress;
  const points = route.motion;
  let low = 0, high = points.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (points[mid].distance < distance) low = mid + 1;
    else high = mid;
  }
  const next = points[low], prev = points[Math.max(0, low - 1)];
  const t = next.distance === prev.distance ? 0 : (distance - prev.distance) / (next.distance - prev.distance);
  const cruiseRadius = route.destinationRadius * 0.77;
  const launch = Math.min(1, progress / 0.045);
  const arrival = Math.max(0, (progress - 0.92) / 0.08);
  const radius = route.originRadius * 0.77 + (cruiseRadius - route.originRadius * 0.77) * launch
    + (route.destinationRadius - cruiseRadius) * arrival;
  return {
    x: prev.x + (next.x - prev.x) * t,
    y: prev.y + (next.y - prev.y) * t,
    radius,
    visible: route.marks.filter(mark => mark.distance <= distance).length,
    complete: time === 1,
  };
}
