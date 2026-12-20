// Tester feedback: the words, plus the page, device and app version that come with it.
// Pure functions (no imports) so they can be unit-tested; saved as a support ticket (topic "problem").

const BARE_3 = 3;
const BARE_7 = 7;
const BARE_10 = 10;
const BARE_120 = 120;
const BARE_160 = 160;
const BARE_1024 = 1024;
export const FEEDBACK_PREFIX = "[tester feedback]";
export const FEEDBACK_MAX = 4000;
export const SHOT_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const SHOT_MAX_BYTES = BARE_10 * BARE_1024 * BARE_1024; // the "support" bucket's limit

export const isFeedbackSubject = (s: string | null | undefined) => (s ?? "").startsWith(FEEDBACK_PREFIX);

// "iPhone · Safari 18 · 390×844" from a user-agent string and the screen size. Short on purpose: no full UA kept.
export function describeDevice(ua: string, width?: number, height?: number): string {
  const u = ua ?? "";
  const os = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? `Android ${/Android (\d+)/.exec(u)?.[1] ?? ""}`.trim()
    : /Mac OS X/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : /CrOS/.test(u) ? "Chromebook" : /Linux/.test(u) ? "Linux" : "Unknown device";
  const pick = (re: RegExp) => re.exec(u)?.[1];
  const browser = pick(/EdgA?\/(\d+)/) ? `Edge ${pick(/EdgA?\/(\d+)/)}`
    : pick(/SamsungBrowser\/(\d+)/) ? `Samsung Internet ${pick(/SamsungBrowser\/(\d+)/)}`
    : pick(/FxiOS\/(\d+)/) ?? pick(/Firefox\/(\d+)/) ? `Firefox ${pick(/FxiOS\/(\d+)/) ?? pick(/Firefox\/(\d+)/)}`
    : pick(/CriOS\/(\d+)/) ?? pick(/Chrome\/(\d+)/) ? `Chrome ${pick(/CriOS\/(\d+)/) ?? pick(/Chrome\/(\d+)/)}`
    : /Safari\//.test(u) && pick(/Version\/(\d+)/) ? `Safari ${pick(/Version\/(\d+)/)}`
    : "Unknown browser";
  const size = width && height ? ` · ${Math.round(width)}×${Math.round(height)}` : "";
  return `${os} · ${browser}${size}`.slice(0, BARE_120);
}

// Ticket subject: the prefix, then the first line of what they wrote (the column allows 160 letters).
export function feedbackSubject(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim().length >= 2)?.trim() ?? text.trim();
  const room = BARE_160 - FEEDBACK_PREFIX.length - 1;
  return `${FEEDBACK_PREFIX} ${first.length > room ? `${first.slice(0, room - BARE_3).trimEnd()}...` : first}`;
}

export function feedbackBody(f: { text: string; page: string | null; device: string; version: string; screenshot: string | null }): string {
  return [
    FEEDBACK_PREFIX,
    "",
    f.text.trim(),
    "",
    "---",
    `Page: ${f.page ?? "unknown"}`,
    `Device: ${f.device || "unknown"}`,
    `App version: ${f.version}`,
    `Screenshot: ${f.screenshot ? `support/${f.screenshot}` : "none"}`,
  ].join("\n");
}

// VERCEL_GIT_COMMIT_SHA (first 7) plus the Vercel environment, or "local".
export function appVersion(env: Record<string, string | undefined>): string {
  const sha = (env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, BARE_7);
  return sha ? `${sha}${env.VERCEL_ENV ? ` (${env.VERCEL_ENV})` : ""}` : "local";
}

// A screenshot path the member's browser uploaded: their own folder, a feedback file name, an image type.
export function okShotPath(path: string, uid: string): boolean {
  return new RegExp(`^${uid.replace(/[^0-9a-f-]/gi, "")}/feedback-[0-9a-f-]{36}\\.(jpg|png|webp)$`, "i").test(path) && path.length <= 200;
}
