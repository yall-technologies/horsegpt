// Messages AI pieces (W29): Catch me up points, Help me write modes, the @HorseGPT question, and the sticker caption.
// Every AI reply is read through these; anything else is dropped. Import-free so the unit tests can load it.
export type CatchUpPoint = { text: string; id: string | null };
export const HELP_MODES = ["fix", "shorten", "friendlier", "translate"] as const;
export type HelpMode = (typeof HELP_MODES)[number];
export const HELP_LABEL: Record<HelpMode, string> = { fix: "Fix", shorten: "Shorten", friendlier: "Friendlier", translate: "Translate" };
export const CAPTION_MAX = 40;

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" ? (v as Record<string, unknown>) : null);

export function parseCatchUp(v: unknown, ids: readonly string[]): CatchUpPoint[] | null {
  const o = obj(v);
  if (!o || !Array.isArray(o.points)) return null;
  const points = o.points.flatMap((p) => {
    const x = obj(p);
    const text = str(x?.text);
    const id = str(x?.id);
    return text ? [{ text, id: ids.includes(id) ? id : null }] : [];
  });
  return points.length > 0 ? points : null;
}

export const parseHelpWrite = (v: unknown): string | null => str(obj(v)?.text) || null;
export const parseCaption = (v: unknown): string | null => str(obj(v)?.caption).slice(0, CAPTION_MAX) || null;
export const isHelpMode = (v: unknown): v is HelpMode => (HELP_MODES as readonly unknown[]).includes(v);

// "@HorseGPT when is the bay due for shoes?" -> the question; anything else -> null.
export function askHorseGpt(body: string): string | null {
  const m = /^\s*@horsegpt\b[\s,:]*(.*)$/is.exec(body);
  const q = m?.[1]?.trim();
  return q ? q : null;
}
