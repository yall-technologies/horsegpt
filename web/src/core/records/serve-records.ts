/** An outside source an admin switched off, and how to know its records: by web address, by label, by record number, or by a lookup that is only theirs. */
export type OffSource = { hosts: string[]; labels: string[]; refs: string[]; reads: string[] };
export type EventSource = { ref: string; label: string | null; url: string | null };
type Row = Record<string, unknown>;
type Args = Record<string, unknown>;

// Lookups about one event, and lists whose rows point at events without always saying where they came from.
const ONE_EVENT = /^horsegpt_event_(get|results|extra|more|details)$/;
const EVENT_LIST = /^horsegpt_(events_find|events_at|results_more)$/;
// Totals here add many sources together and can't be split, so they are left out while any source is off.
const TOTALS = /^horsegpt_(entity_(search|horse|person|offspring|person_horses|maybe_same)|results_find|sire_progeny|standings|sale_price_stats|incentive_(programs|eligibility))$/;
const TOTAL_FIELDS = ["money", "results", "payouts_count", "payouts_total", "payout_total", "median_price", "avg_price", "top_price"];
const LABEL_FIELDS = ["source_label", "source_platform", "platform", "source", "src", "event_src", "program"];
const URL_FIELDS = ["source_url", "website"];
const REF_FIELDS = ["ref", "event_ref"];
const ARG_REFS = ["p_ref", "p_board"];

const text = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const hostOf = (v: unknown) => { try { return new URL(text(v)).hostname; } catch { return ""; } };
const underHost = (host: string, site: string) => host === site || host.endsWith(`.${site}`);

function isOff(off: OffSource[], labels: unknown[], urls: unknown[], refs: unknown[]): boolean {
  const names = labels.map(text).filter(Boolean), hosts = urls.map(hostOf).filter(Boolean), numbers = refs.map(text).filter(Boolean);
  return off.some((s) => s.labels.some((l) => names.includes(text(l))) || s.hosts.some((h) => hosts.some((x) => underHost(x, h)))
    || s.refs.some((p) => numbers.some((n) => n.startsWith(p))));
}

const rowOff = (off: OffSource[], r: Row) => isOff(off, LABEL_FIELDS.map((k) => r[k]), URL_FIELDS.map((k) => r[k]), REF_FIELDS.map((k) => r[k]));

function clean(off: OffSource[], fn: string, row: Row): Row | null {
  if (rowOff(off, row)) return null;
  const out = { ...row };
  if (TOTALS.test(fn)) for (const k of TOTAL_FIELDS) if (k in out) out[k] = null;
  if (Array.isArray(out.programs)) {
    out.programs = out.programs.filter((p) => !isOff(off, [p], [], []));
    if (!(out.programs as unknown[]).length) return null;
  }
  return out;
}

/** Which event rows give no web address, so their source must be looked up. */
const unnamed = (rows: Row[]) => rows.filter((r) => !URL_FIELDS.some((k) => hostOf(r[k])) && text(r.ref ?? r.event_ref));

/**
 * What members may see of an answer from the records database: everything, minus the sources that are switched off.
 * `eventsFrom` names the source of events that don't say it themselves. When it can't answer, those events stay hidden.
 */
export async function serveRecords(off: OffSource[], fn: string, args: Args, data: unknown, eventsFrom: (src: string, refs: string[]) => Promise<EventSource[]>): Promise<unknown> {
  if (!off.length || data == null) return data;
  const nothing = Array.isArray(data) ? [] : null;
  if (off.some((s) => s.reads.some((p) => fn.startsWith(p))) || isOff(off, [args.p_src, args.p_program], [], ARG_REFS.map((k) => args[k]))) return nothing;

  const hiddenRefs = async (src: string, refs: string[]) => {
    const found = new Map((await eventsFrom(src, refs).catch(() => [])).map((e) => [e.ref, e]));
    return new Set(refs.filter((r) => { const e = found.get(r); return !e || isOff(off, [e.label], [e.url], []); }));
  };
  if (ONE_EVENT.test(fn) && (await hiddenRefs(String(args.p_src), [String(args.p_ref)])).size) return nothing;
  if (!Array.isArray(data)) {
    const box = data as Row;
    return rowOff(off, box) || (box.details && rowOff(off, box.details as Row)) ? null : data;
  }

  let rows = data as Row[];
  if (EVENT_LIST.test(fn)) {
    const bySrc = new Map<string, Set<string>>();
    for (const r of unnamed(rows)) {
      const src = String(r.src ?? "barrel");
      bySrc.set(src, (bySrc.get(src) ?? new Set()).add(String(r.ref ?? r.event_ref)));
    }
    const hidden = new Set((await Promise.all([...bySrc].map(async ([src, refs]) => [...await hiddenRefs(src, [...refs])].map((r) => `${src} ${r}`)))).flat());
    rows = rows.filter((r) => !hidden.has(`${String(r.src ?? "barrel")} ${String(r.ref ?? r.event_ref)}`));
  }
  return rows.map((r) => clean(off, fn, r)).filter((r) => r !== null);
}

/** Whether a saved page belongs to a source that is switched off. */
export const pageOff = (off: OffSource[], url: string | null | undefined) => isOff(off, [], [url], []);
