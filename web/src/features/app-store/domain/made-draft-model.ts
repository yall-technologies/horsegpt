import { keyFrom, type Block, type FieldBlock, type MadeHead } from "./blocks.ts";

/** One part while it is being built. "of" points a total at a box by the box's part id, so renaming never breaks it. */
export type Part = {
  id: string; type: Block["type"]; key?: string; label: string; text: string; kind: FieldBlock["kind"]; required: boolean;
  hint: string; unit: string; lines: string; how: "sum" | "average" | "latest" | "count"; of: string; to: string;
};
export type HeadDraft = { name: string; tagline: string; description: string; category: string; icon: string; tone: MadeHead["tone"]; can_copy: boolean };

export const BLANK_HEAD: HeadDraft = { name: "", tagline: "", description: "", category: "Tools", icon: "appsGrid", tone: "teal", can_copy: true };

const EMPTY: Omit<Part, "id" | "type"> = { label: "", text: "", kind: "text", required: false, hint: "", unit: "", lines: "", how: "sum", of: "", to: "" };

export const isNumberBox = (p: Part) => p.type === "field" && (p.kind === "number" || p.kind === "money");
export const splitLines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
const keyed = (p: Part) => p.type === "field" || p.type === "checklist";

export function newPart(type: Block["type"], parts: readonly Part[]): Part {
  const next = parts.reduce((n, p) => Math.max(n, Number(p.id.slice(1))), 0) + 1;
  const of = type === "total" ? (parts.find(isNumberBox)?.id ?? "") : "";
  return { ...EMPTY, id: `p${next}`, type, of };
}

export function partsFrom(blocks: readonly Block[]): Part[] {
  const id = (n: number) => `p${n + 1}`;
  return blocks.map((b, n) => {
    const base: Part = { ...EMPTY, id: id(n), type: b.type };
    if (b.type === "words") return { ...base, text: b.text };
    if (b.type === "field") return { ...base, key: b.key, label: b.label, kind: b.kind, required: b.required ?? false, hint: b.hint ?? "", unit: b.unit ?? "", lines: (b.options ?? []).join("\n") };
    if (b.type === "checklist") return { ...base, key: b.key, label: b.label, lines: b.items.join("\n") };
    if (b.type === "link") return { ...base, label: b.label, to: b.to };
    if (b.type === "history") return base;
    const at = blocks.findIndex((x) => x.type === "field" && x.key === b.field);
    return { ...base, label: b.label, how: b.how, of: at < 0 ? "" : id(at) };
  });
}

/** Gives each new box and checklist its key, from its name. A key never changes after that. */
export function withKeys(parts: readonly Part[]): Part[] {
  const taken = parts.flatMap((p) => (keyed(p) && p.key ? [p.key] : []));
  return parts.map((p) => {
    if (!keyed(p) || p.key) return p;
    const key = keyFrom(p.label, taken);
    taken.push(key);
    return { ...p, key };
  });
}

export function blocksFrom(parts: readonly Part[]): Block[] {
  const all = withKeys(parts);
  return all.map((p): Block => {
    const label = p.label.trim();
    if (p.type === "words") return { type: "words", text: p.text.trim() };
    if (p.type === "checklist") return { type: "checklist", key: p.key!, label, items: splitLines(p.lines) };
    if (p.type === "link") return { type: "link", label, to: p.to };
    if (p.type === "history") return { type: "history" };
    if (p.type === "total") {
      const field = p.how === "count" ? undefined : all.find((x) => x.id === p.of && isNumberBox(x))?.key;
      return { type: "total", label, how: p.how, ...(field ? { field } : {}) };
    }
    return {
      type: "field", key: p.key!, label, kind: p.kind, ...(p.required ? { required: true } : {}), ...(p.hint.trim() ? { hint: p.hint.trim() } : {}),
      ...(isNumberBox(p) && p.unit.trim() ? { unit: p.unit.trim() } : {}), ...(p.kind === "choice" ? { options: splitLines(p.lines) } : {}),
    };
  });
}

export function movePart(parts: readonly Part[], id: string, by: -1 | 1): Part[] {
  const at = parts.findIndex((p) => p.id === id), to = at + by;
  if (at < 0 || to < 0 || to >= parts.length) return [...parts];
  const next = [...parts];
  [next[at], next[to]] = [next[to]!, next[at]!];
  return next;
}

/** Takes a part out. A total that added up that box is left asking for another one. */
export const removePart = (parts: readonly Part[], id: string) => parts.filter((p) => p.id !== id).map((p) => (p.of === id ? { ...p, of: "" } : p));
