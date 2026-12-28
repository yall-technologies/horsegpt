import { usable, type Reading } from "../../domain/average-fix";

const ASK_EVERY_MS = 1000;
const GIVE_UP_MS = 60_000;
const ONE_WAIT_MS = 15_000;

const NO_GPS = "This browser can't find your position. Try Chrome or Safari on your phone.";
const BLOCKED = "Location is blocked for this site. Allow it in your browser settings, then try again.";

export type Spot = Reading & { at: number };

/** One position from the phone. Rejects with words for the rider. */
export function getSpot(): Promise<Spot> {
  return new Promise((done, fail) => {
    if (!("geolocation" in navigator)) return fail(new Error(NO_GPS));
    navigator.geolocation.getCurrentPosition(
      (p) => done({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: p.timestamp }),
      (e) => fail(new Error(e.code === e.PERMISSION_DENIED ? BLOCKED : "Your phone couldn't find you. Stand outside and try again.")),
      { enableHighAccuracy: true, maximumAge: 0, timeout: ONE_WAIT_MS },
    );
  });
}

/** Collects `samples` good GPS readings, each a new one, telling how it is going. */
export async function collectReadings(samples: number, ignoreM: number, tell: (good: number, accM: number) => void): Promise<Reading[]> {
  const good: Reading[] = [];
  let lastAt = -1;
  const end = Date.now() + GIVE_UP_MS;
  while (good.length < samples) {
    if (Date.now() > end) throw new Error("The GPS signal isn't good enough here. Stand outside and try again. Nothing was saved.");
    const spot = await getSpot();
    if (spot.at !== lastAt) {
      lastAt = spot.at;
      if (usable(spot, ignoreM)) good.push({ lat: spot.lat, lng: spot.lng, acc: spot.acc });
      tell(good.length, spot.acc);
    }
    if (good.length < samples) await new Promise((r) => setTimeout(r, ASK_EVERY_MS));
  }
  return good;
}
