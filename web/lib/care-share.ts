// Expiring share links for a care report. No database change and no signed-out database function:
//   the chosen sections are frozen into one CSV file in the member's own folder of the private "records" bucket
//   (<user id>/care-share/<expires unix seconds>-<random>.csv), and the link is that file's path plus its expiry, signed with the
//   project's secret key (HMAC-SHA256). /api/care-share/<token> checks the signature and the expiry, reads the file with the server
//   key and shows it. Taking the link back = deleting the file. Pure helpers here; storage calls are in lib/data/care-share.ts.
import { createHmac, timingSafeEqual } from "node:crypto";
import { plainDates } from "./care-report.ts";
import { parseCsv } from "./csv-results.ts";
import { csvLine } from "./expense-csv.ts";
import type { Table, SectionKey } from "./care-report-plus.ts";

export const MAX_SHARE_COLS = 8;

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");
const mac = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");

export function signToken(path: string, expSec: number, secret: string): string {
  const body = b64(JSON.stringify({ p: path, e: expSec }));
  return `${body}.${mac(body, secret)}`;
}
/** The path and expiry if the signature is right and the link has not run out; otherwise null. */
export function verifyToken(token: string, secret: string, nowSec: number): { path: string; exp: number } | null {
  const [body, sig] = String(token).split(".");
  if (!body || !sig || token.split(".").length !== 2) return null;
  const want = Buffer.from(mac(body, secret)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const o = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { p?: unknown; e?: unknown };
    if (typeof o.p !== "string" || typeof o.e !== "number" || o.e <= nowSec) return null;
    if (!/^[0-9a-f-]{36}\/care-share\/\d+-[A-Za-z0-9_-]+\.csv$/.test(o.p)) return null;
    return { path: o.p, exp: o.e };
  } catch { return null; }
}

export type SnapshotMeta = { title: string; subtitle: string; made: string; expires: string; sections: string[]; files?: string[] };
/** A care report's tables, or any others that name themselves: the page a link opens only draws what it is handed. */
export function snapshotCsv(meta: SnapshotMeta, tables: (Omit<Table, "key"> & { key: string })[]): string {
  const pad = (c: string[]) => [...c, ...Array(Math.max(0, MAX_SHARE_COLS - c.length)).fill("")].slice(0, MAX_SHARE_COLS);
  const L = [csvLine(["Kind", ...Array.from({ length: MAX_SHARE_COLS }, (_, i) => `C${i + 1}`)])];
  L.push(csvLine(["meta", JSON.stringify(meta), ...Array(MAX_SHARE_COLS - 1).fill("")]));
  for (const t of tables) {
    L.push(csvLine(["table", t.key, t.label, ...pad(t.columns).slice(0, MAX_SHARE_COLS - 2)]));
    for (const r of t.rows) L.push(csvLine(["row", t.key, ...pad(r).slice(0, MAX_SHARE_COLS - 1)]));
  }
  return L.join("\r\n") + "\r\n";
}
const undefang = (s: string) => s.replace(/^'([=+\-@\t\r])/, "$1");
export function readSnapshot(text: string): { meta: SnapshotMeta; tables: (Table & { columns: string[] })[] } | null {
  const t = parseCsv(text);
  let meta: SnapshotMeta | null = null;
  const tables: Table[] = [];
  for (const r of t.rows) {
    const c = r.map(undefang);
    if (c[0] === "meta") { try { meta = JSON.parse((r[1] ?? "")) as SnapshotMeta; } catch { return null; } }
    else if (c[0] === "table") tables.push({ key: c[1] as SectionKey, label: (c[2] ?? ""), columns: c.slice(3).filter((x, i, a) => x !== "" || a.slice(i).some((y) => y !== "")), rows: [] });
    else if (c[0] === "row") tables.find((x) => x.key === c[1])?.rows.push(c.slice(2));
  }
  if (!meta) return null;
  for (const x of tables) x.rows = x.rows.map((r) => r.slice(0, Math.max(1, x.columns.length)));
  return { meta, tables };
}
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A plain, print-ready page for the share link. No scripts, no outside files. */
export function snapshotHtml(s: NonNullable<ReturnType<typeof readSnapshot>>, extra = ""): string {
  const body = s.tables.map((t) => `<section><h2>${esc(t.label)}</h2>${t.rows.length === 0 ? "<p>Nothing on file.</p>" :
    `<table><thead><tr>${t.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody>${t.rows.map((r) => `<tr>${t.columns.map((c, i) => `<td data-l="${esc(c)}">${esc(plainDates(r[i] ?? ""))}</td>`).join("")}</tr>`).join("")}</tbody></table>`}</section>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(s.meta.title)}</title>
<style>body{font:17px/1.5 system-ui,sans-serif;margin:0 auto;max-width:900px;padding:16px;color:#1c1a16}h1{margin:0 0 4px}h2{margin:28px 0 8px;font-size:20px}table{border-collapse:collapse;width:100%;font-size:16px}th,td{border-bottom:1px solid #ddd5c6;padding:6px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{border-bottom:2px solid #1c1a16}.m{color:#5c5446}label{display:block;margin:12px 0;font-weight:600}input,textarea{display:block;box-sizing:border-box;width:100%;margin-top:4px;padding:12px;font:inherit;border:1px solid #8a8171;border-radius:10px}button{min-height:48px;padding:0 20px;font:inherit;font-weight:600;color:#fff;background:#0b6e66;border:0;border-radius:12px}li{margin:4px 0}li a{display:inline-block;padding:10px 0;color:#095751}@media screen and (max-width:640px){table,tbody,tr{display:block}thead{display:none}tr{border-bottom:1px solid #ddd5c6;padding:8px 0}td{display:flex;gap:8px;border:0;padding:2px 0}td:empty{display:none}td:first-child{font-weight:600}td+td:before{content:attr(data-l);flex:0 0 7rem;color:#5c5446}}@media print{tr{break-inside:avoid}.np{display:none}}</style></head><body>
<h1>${esc(s.meta.title)}</h1><p class="m">${esc(s.meta.subtitle)}</p><p class="m">Shared ${esc(s.meta.made)}. This link stops working on ${esc(s.meta.expires)}.</p>${body}${extra}
<p class="m">This lists what the owner entered. It is not a veterinary document.</p></body></html>`;
}
