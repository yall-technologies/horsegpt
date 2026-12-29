const WAIT_MS = 15_000;
const FEET_IN_A_METER = 3.28084;
export type Spot = { lat: number; lng: number; feet: number };

/** Where this phone is, or null when it won't say. */
export function whereAmI(): Promise<Spot | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((done) => navigator.geolocation.getCurrentPosition(
    ({ coords }) => done({ lat: coords.latitude, lng: coords.longitude, feet: Math.round(coords.accuracy * FEET_IN_A_METER) }),
    () => done(null), { enableHighAccuracy: true, timeout: WAIT_MS },
  ));
}
