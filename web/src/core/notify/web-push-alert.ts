import { WebPushError, generateVAPIDKeys, sendNotification } from "web-push";
import type { AlertProvider } from "./types.ts";

// Phone alerts by the open Web Push standard, straight to the phone maker's own address. No company in between.
const CONTACT = "https://horsegpt.com";
const KEEP_SECONDS = 3600;
const WAIT_MS = 10_000;

export const webPushAlert: AlertProvider = {
  name: "web-push",
  ready: () => true, // its keys are made by makeKeys and kept in the database, so there is nothing to set up
  async send({ to, words, keys }) {
    try {
      const res = await sendNotification({ endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } }, words, {
        vapidDetails: { subject: CONTACT, publicKey: keys.public_key, privateKey: keys.private_key }, TTL: KEEP_SECONDS, urgency: "high", timeout: WAIT_MS,
      });
      return { status: res.statusCode };
    } catch (e) {
      return { status: e instanceof WebPushError ? e.statusCode : undefined };
    }
  },
  makeKeys() {
    const { publicKey, privateKey } = generateVAPIDKeys();
    return { public_key: publicKey, private_key: privateKey };
  },
};
