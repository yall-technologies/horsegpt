import { pushPublicKey } from "../actions/push-public-key";
import { removePushDevice } from "../actions/remove-push-device";
import { savePushDevice } from "../actions/save-push-device";

// Turning alerts on and off for the phone or computer in the member's hand.
export type PushState = "checking" | "unsupported" | "install-first" | "blocked" | "off" | "on";
export type PushResult = "on" | "off" | "blocked" | "not-ready" | "failed";

const SAVED = "hg-push-saved";

const canPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

function deviceLabel(): string {
  const ua = navigator.userAgent;
  if (isApple()) return ua.includes("iPhone") ? "iPhone" : "iPad";
  if (ua.includes("Android")) return "Android phone";
  if (ua.includes("Macintosh")) return "Mac";
  return ua.includes("Windows") ? "Windows computer" : "This device";
}

const current = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
const remember = (value: string | null) => {
  try { if (value) localStorage.setItem(SAVED, value); else localStorage.removeItem(SAVED); } catch { /* storage is off */ }
};
const remembered = () => { try { return localStorage.getItem(SAVED); } catch { return null; } };

async function save(sub: PushSubscription): Promise<boolean> {
  const { endpoint, keys } = sub.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) return false;
  const ok = await savePushDevice({ endpoint, p256dh: keys.p256dh, auth: keys.auth, label: deviceLabel() });
  if (ok) remember(endpoint);
  return ok;
}

export async function pushState(): Promise<PushState> {
  // An iPhone only offers alerts to a site that was added to the Home Screen.
  if (!canPush()) return isApple() ? "install-first" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const sub = Notification.permission === "granted" ? await current() : null;
  return sub && remembered() === sub.endpoint ? "on" : "off";
}

export async function turnPushOn(): Promise<PushResult> {
  // Asked first, straight from the tap: phones ignore the question if anything else runs before it.
  if ((await Notification.requestPermission()) !== "granted") return Notification.permission === "denied" ? "blocked" : "off";
  try {
    const key = await pushPublicKey();
    if (!key) return "not-ready";
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    if (await save(sub)) return "on";
    await sub.unsubscribe();
    return "failed";
  } catch {
    return "failed";
  }
}

export async function turnPushOff(): Promise<PushResult> {
  try {
    const sub = await current();
    if (sub) {
      // Stopping it on the phone is what counts; the saved row goes by itself on the next send if this call is lost.
      await sub.unsubscribe();
      await removePushDevice(sub.endpoint).catch(() => false);
    }
    remember(null);
    return "off";
  } catch {
    return "failed";
  }
}

/** Phones change their address now and then. When this one did, save the new one. */
export async function keepPushFresh(): Promise<void> {
  const last = remembered();
  if (!last || !canPush() || Notification.permission !== "granted") return;
  const sub = await current();
  if (sub && sub.endpoint !== last) await save(sub);
}

/** On sign-out: forget that alerts were on here. The service worker stops them. */
export const forgetPush = () => remember(null);
