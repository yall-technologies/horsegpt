import "server-only";
import { notifier } from "@core/notify/notifier";
import type { AlertKeys } from "@core/notify/types";
import { pushOutcome, pushPayload, type DuePush, type PushOutcome } from "../domain/push-message";

/** Sends one alert, locked so only that phone can read it, and says what came of it. */
export async function sendPush(p: DuePush, keys: AlertKeys): Promise<PushOutcome> {
  const { status } = await notifier().alert.send({ to: { endpoint: p.endpoint, p256dh: p.p256dh, auth: p.auth }, words: pushPayload(p), keys });
  return pushOutcome(status);
}
