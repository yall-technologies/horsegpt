// Calls in Messages: kinds, the live-channel name and the chat line a finished call leaves (card kind "call").
export const CALL_KINDS = ["voice", "video", "room"] as const;
export type CallKind = (typeof CALL_KINDS)[number];
export const isCallKind = (v: unknown): v is CallKind => CALL_KINDS.some((k) => k === v);

export type CallPerson = { link: string; name: string; me: boolean; here: boolean; hand: boolean };
export type CallLine = { call: string; kind: CallKind; missed: boolean; reason: string | null; seconds: number };

export const callChannel = (id: string) => `call:${id}`;

const SECONDS_PER_MINUTE = 60;

export function readCallLine(card: unknown): CallLine | null {
  if (!card || typeof card !== "object") return null;
  const c = card as Record<string, unknown>;
  if (c.kind !== "call" || typeof c.call !== "string" || !isCallKind(c.call_kind)) return null;
  return { call: c.call, kind: c.call_kind, missed: c.missed === true, reason: typeof c.reason === "string" ? c.reason : null,
    seconds: typeof c.seconds === "number" ? c.seconds : 0 };
}

// "Video call · 3 min", "Missed voice call", "Audio room · 12 min".
export function callLineText(l: CallLine): string {
  const name = l.kind === "room" ? "Audio room" : `${l.kind === "video" ? "Video" : "Voice"} call`;
  if (l.missed) return l.reason === "declined" ? `${name} declined` : `Missed ${name.toLowerCase()}`;
  const min = Math.round(l.seconds / SECONDS_PER_MINUTE);
  return `${name} · ${min < 1 ? "under a minute" : `${min} min`}`;
}

// The order phones call each other in a group call: the lower id makes the offer, so each pair connects once.
export const makesOffer = (me: string, other: string) => me < other;

// Ice servers from the Admin text (comma separated) plus the relay when one is set.
export function iceServers(helpers: string, relays: string, username?: string, credential?: string): { urls: string[]; username?: string; credential?: string }[] {
  const list = (s: string) => s.split(",").map((x) => x.trim()).filter((x) => /^(stun|turn|turns):/.test(x));
  const out: { urls: string[]; username?: string; credential?: string }[] = [];
  if (list(helpers).length) out.push({ urls: list(helpers) });
  if (list(relays).length && username && credential) out.push({ urls: list(relays), username, credential });
  return out;
}

// Hands-free call words: "end call" / "hang up", "unmute", "mute".
export type VoiceCommand = "mute" | "unmute" | "end";

export function readCommand(words: string): VoiceCommand | null {
  const w = words.toLowerCase();
  if (/\bend( the)? call\b|\bhang up\b/.test(w)) return "end";
  if (/\bunmute\b/.test(w)) return "unmute";
  if (/\bmute\b/.test(w)) return "mute";
  return null;
}
