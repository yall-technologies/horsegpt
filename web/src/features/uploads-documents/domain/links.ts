import { LIST } from "../config/limits.ts";
// Shared types for the "Link to" picker and the record_links table (no server code here, safe in client files).
export const LINK_KINDS = ["horse", "farm", "business", "animal"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
export type LinkRef = { kind: LinkKind; id: string; label: string; sub?: string | null };
export const SOURCE_KINDS = ["upload", "expense", "ride", "feed_post", "video", "tool_result", "other"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];
export const KIND_WORD: Record<LinkKind, string> = { horse: "Horse", farm: "Farm or barn", business: "Business", animal: "Other animal" };

export function parseLinks(raw: string | null | undefined): { kind: LinkKind; id: string }[] {
  try {
    const v = JSON.parse(raw || "[]");
    if (!Array.isArray(v)) return [];
    const seen = new Set<string>();
    const out: { kind: LinkKind; id: string }[] = [];
    for (const x of v.slice(0, LIST.linksPerSave)) {
      if (!x || !(LINK_KINDS as readonly string[]).includes(x.kind) || !/^[0-9a-f-]{36}$/i.test(String(x.id))) continue;
      const k = `${x.kind}:${x.id}`;
      if (!seen.has(k)) { seen.add(k); out.push({ kind: x.kind, id: String(x.id) }); }
    }
    return out;
  } catch { return []; }
}
