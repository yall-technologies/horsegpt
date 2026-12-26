import "server-only";
import { WebPushError, sendNotification } from "web-push";
import { pushOutcome, pushPayload, type DuePush, type PushOutcome } from "../domain/push-message";

const CONTACT = "https://horsegpt.com";
const KEEP_SECONDS = 3600;
const WAIT_MS = 10_000;

/** Sends one alert, locked so only that phone can read it, and says what came of it. */
export async function sendPush(p: DuePush, keys: { public_key: string; private_key: string }): Promise<PushOutcome> {
  try {
    const res = await sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, pushPayload(p), {
      vapidDetails: { subject: CONTACT, publicKey: keys.public_key, privateKey: keys.private_key }, TTL: KEEP_SECONDS, urgency: "high", timeout: WAIT_MS,
    });
    return pushOutcome(res.statusCode);
  } catch (e) {
    return pushOutcome(e instanceof WebPushError ? e.statusCode : undefined);
  }
}
