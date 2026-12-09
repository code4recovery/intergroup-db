/** How far staff can drag a location's pin from where its address puts it. */
export const MAX_PIN_DISTANCE = 100; // meters

export const PIN_TOO_FAR = `The pin can be at most ${MAX_PIN_DISTANCE} m from the address. Use Find on map to start again from the address.`;

type Point = { latitude: number; longitude: number };

/** Distance between two points in meters (haversine). */
export function distanceMeters(a: Point, b: Point) {
  const R = 6_371_000;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** `point` moved toward `center` until it's within `max` meters of it. */
export function clampToRadius(center: Point, point: Point, max = MAX_PIN_DISTANCE): Point {
  const d = distanceMeters(center, point);
  if (d <= max) return point;
  const ratio = max / d;
  return {
    latitude: center.latitude + (point.latitude - center.latitude) * ratio,
    longitude: center.longitude + (point.longitude - center.longitude) * ratio,
  };
}
