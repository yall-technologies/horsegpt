// Translate helpers (pure): the Admin language list, a language's own name, and reading the model's JSON reply.
const CODE = /^[a-z]{2,3}(-[A-Z]{2})?$/;

export const parseLanguages = (value: unknown): string[] =>
  typeof value === "string" ? value.split(",").map((s) => s.trim()).filter((s) => CODE.test(s)) : [];

export function languageName(code: string, inLang = "en"): string {
  try {
    return new Intl.DisplayNames([inLang], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

// { items: [{ id, text }] } -> id -> text, keeping only the ids asked for. Anything else is ignored.
export function parseTranslation(reply: Record<string, unknown> | null, ids: string[]): Map<string, string> | null {
  if (!reply || !Array.isArray(reply.items)) return null;
  const want = new Set(ids);
  const out = new Map<string, string>();
  for (const it of reply.items as unknown[]) {
    const r = it as { id?: unknown; text?: unknown };
    if (typeof r.id === "string" && typeof r.text === "string" && want.has(r.id)) out.set(r.id, r.text);
  }
  return out;
}
