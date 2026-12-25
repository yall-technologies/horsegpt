import { codeFromScan } from "../producer-core.ts";

export type GateRow = { code: string; back: string; who: string; papers: string; in: boolean };
/** ok is false when the gate should look twice: the number is still kept. */
export type GateAnswer = { ok: boolean; code: string; who: string; message: string };

const KEPT = "Saved on this phone. It sends by itself when there's signal.";

/** What the gate says without signal, from the list this screen already has. A number that isn't on it is kept too: it may be a late entry. */
export function gateAnswer(raw: string, roster: readonly GateRow[]): GateAnswer | null {
  const code = codeFromScan(raw);
  if (!code) return null;
  const hits = roster.filter((r) => r.code === code || (r.back !== "" && r.back.toUpperCase() === code));
  if (!hits.length) return { ok: false, code, who: `Number ${code}`, message: `"${code}" wasn't on the list when this screen last had signal. ${KEPT}` };
  const who = [...new Set(hits.map((h) => h.who))].join(", ");
  if (hits.every((h) => h.in)) return { ok: true, code, who, message: `${who}: already checked in.` };
  const papers = [...new Set(hits.map((h) => h.papers))].filter(Boolean).join(", ");
  return { ok: true, code, who, message: `${who}.${papers ? ` Papers: ${papers}.` : ""} ${KEPT}` };
}
