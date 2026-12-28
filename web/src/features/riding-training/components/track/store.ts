import { readSaved, type Tracked } from "../../domain/tracker-state";
import { HEX_RADIX } from "@core/config/units";

const NIBBLE = 15;
const UUID_DIVISOR = 4;
const KEY = "hg-ride-track-v1";

export const loadRide = (): Tracked | null => {
  try { return readSaved(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { return null; }
};
/** False when the phone has no room left: the ride then lives only while the page is open. */
export const keepRide = (r: Tracked | null): boolean => {
  try { if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY); return true; } catch { return false; }
};
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ ((crypto.getRandomValues(new Uint8Array(1))[0] ?? 0) & (NIBBLE >> (Number(c) / UUID_DIVISOR)))).toString(HEX_RADIX)));
