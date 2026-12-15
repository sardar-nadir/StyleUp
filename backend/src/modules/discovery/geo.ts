import type { Nearby } from "./discovery.schemas";

export const EARTH_RADIUS_KM = 6371.0088;
const RAD = Math.PI / 180;

export function boundingBox({ latitude, longitude, radiusKm }: Nearby) {
  const lat = latitude * RAD;
  const angular = radiusKm / EARTH_RADIUS_KM;
  const south = Math.max(-90, (lat - angular) / RAD);
  const north = Math.min(90, (lat + angular) / RAD);
  if (south === -90 || north === 90) return { south, north, longitude: null };

  const spread = Math.asin(Math.sin(angular) / Math.cos(lat)) / RAD;
  const west = longitude - spread;
  const east = longitude + spread;
  if (west <= -180)
    return { south, north, longitude: { west: west + 360, east, wraps: true } };
  if (east >= 180)
    return { south, north, longitude: { west, east: east - 360, wraps: true } };
  return { south, north, longitude: { west, east, wraps: false } };
}
