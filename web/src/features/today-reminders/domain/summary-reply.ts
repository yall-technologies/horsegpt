// Reads the AI's answer whatever model wrote it: the JSON it was asked for, JSON inside other words, or plain lines ending in [1, 2]. Pure, unit-tested.
import { parseJsonObject } from "../../../core/ai/parse-json.ts";

export type SaidLine = { text: string; items: number[] };
const PLAIN = /^[\s\-*•]*(?:\d+[.)]\s+)?(.+?)\s*\[([\d,\s]+)\][.\s]*$/;

const numbers = (v: unknown) => (Array.isArray(v) ? v : typeof v === "number" || typeof v === "string" ? String(v).split(",") : []).map(Number).filter(Number.isInteger);

function asLines(v: unknown): SaidLine[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    const o = x as { text?: unknown; items?: unknown } | null;
    return o && typeof o === "object" && typeof o.text === "string" ? [{ text: o.text, items: numbers(o.items) }] : [];
  });
}

function bareArray(text: string): SaidLine[] {
  const from = text.indexOf("["), to = text.lastIndexOf("]");
  if (from === -1 || to < from) return [];
  try { return asLines(JSON.parse(text.slice(from, to + 1))); } catch { return []; }
}

export function readSummary(reply: string): SaidLine[] {
  const said = parseJsonObject(reply);
  const named = said ? asLines(Object.values(said).find((v) => Array.isArray(v) && asLines(v).length)) : [];
  if (named.length) return named;
  const list = bareArray(reply);
  if (list.length) return list;
  return reply.split("\n").flatMap((l) => {
    const m = PLAIN.exec(l);
    return m?.[1] && m[2] ? [{ text: m[1], items: numbers(m[2]) }] : [];
  });
}
