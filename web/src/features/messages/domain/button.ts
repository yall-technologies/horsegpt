// Buttons on a card in a chat (BarnLine B-056): each opens the app that owns the thing. A button holds a label, the
// owning app and a path inside HorseGPT, never money or an outside address (the database checks the same).
export const BUTTON_KINDS = ["offer", "book", "rsvp", "pay", "open"] as const;
export type ButtonKind = (typeof BUTTON_KINDS)[number];
export type ChatButton = { kind: ButtonKind; label: string; app: string; path: string };
export const MAX_BUTTONS = 6;
const PATH_MAX = 300;

export const isInsidePath = (p: string) => /^\/[A-Za-z0-9][A-Za-z0-9/_?=&.%-]*$/.test(p) && !p.includes("//") && p.length <= PATH_MAX;

export function isChatButton(v: unknown): v is ChatButton {
  if (!v || typeof v !== "object") return false;
  const b = v as Record<string, unknown>;
  return (BUTTON_KINDS as readonly unknown[]).includes(b.kind) && typeof b.label === "string" && b.label.trim() !== ""
    && typeof b.app === "string" && /^[a-z][a-z0-9-]{1,40}$/.test(b.app) && typeof b.path === "string" && isInsidePath(b.path);
}
