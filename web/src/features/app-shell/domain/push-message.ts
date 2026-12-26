// What a phone alert carries, and what the phone maker's answer means. Pure, so it can be tested alone.
export type DuePush = { id: string; endpoint: string; p256dh: string; auth: string; notification_id: string; title: string; body: string | null; link: string | null };
export type PushOutcome = "sent" | "gone" | "refused" | "retry";

const HTTP_NOT_FOUND = 404;
const HTTP_GONE = 410;
const HTTP_TOO_MANY = 429;
const HTTP_CLIENT_ERROR = 400;
const HTTP_SERVER_ERROR = 500;

export function pushPayload(p: DuePush): string {
  // Only addresses inside the app. "//other.com" is another site, so it falls back to the notices list.
  const inside = p.link && /^\/(?![/\\])/.test(p.link);
  return JSON.stringify({ id: p.notification_id, title: p.title, body: p.body ?? "", link: inside ? p.link : "/notifications" });
}

/** The status the phone maker's service answered an alert with. No status at all means it couldn't be reached. */
export function pushOutcome(status: number | undefined): PushOutcome {
  if (status === undefined || status >= HTTP_SERVER_ERROR || status === HTTP_TOO_MANY) return "retry";
  if (status === HTTP_NOT_FOUND || status === HTTP_GONE) return "gone";
  return status >= HTTP_CLIENT_ERROR ? "refused" : "sent";
}
