import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { findResults, resultsFor } from "../data/published-read";
import Link from "next/link";
import { Button } from "@core/ui/button";
import { totalsOf, type Totals } from "../components/history";
import { Block, Frame } from "../components/frame";
import { usd } from "../components/format";
import { FIELD, NUM } from "../config/limits";
import type { Kind, Src } from "../domain/published-types";
import { track } from "../data/telemetry";

export const compareMetadata: Metadata = { title: "Compare" };
type Side = { kind: Kind; src: Src; ref: string; name: string };

// "horse:barrel:<ref>:<name>" from a share link or a Compare button on two history pages.
function side(raw: string | undefined): Side | null {
  const [kind, src, ref, ...name] = (raw ?? "").split(":");
  if ((kind !== "horse" && kind !== "rider") || !src || !ref) return null;
  return { kind, src: src as Src, ref, name: name.join(":") || ref };
}
const ROWS: [string, (t: Totals) => string][] = [
  ["Results", (t) => String(t.results)], ["Wins", (t) => String(t.wins)], ["Money won", (t) => usd(t.money)],
  ["Best time", (t) => (t.bestTime != null ? `${t.bestTime.toFixed(NUM.timeDecimals)} s` : "–")], ["Best score", (t) => (t.bestScore != null ? String(t.bestScore) : "–")],
];

// R25 (W40): two horses or two riders side by side from the results we hold (each run counted once).
export async function ComparePage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string; q?: string }> }) {
  const rules = await resultsRules();
  const q = await searchParams;
  const a = side(q.a), b = side(q.b);
  if (a && b) track("compare_uses");
  const sides = [a, b].filter((x): x is Side => x != null && rules.sourceLive(x.src));
  const lines = await Promise.all(sides.map((s) => resultsFor(s.kind, s.src, s.ref, rules.setting("results_history_rows") ?? 0)));
  const totals = lines.map((l) => (l.ok ? totalsOf(l.data) : null));
  const hits = a && !b && q.q ? await findResults(q.q.slice(0, FIELD.query)) : null;
  const pick = a && !b ? (
    <Block title={`Compare ${a.name} with`}>
      <form className="flex flex-wrap gap-2"><input type="hidden" name="a" value={q.a} />
        <label className="field flex-1">Horse or rider name<input name="q" defaultValue={q.q} className="input" /></label><Button type="submit">Find</Button></form>
      <ul className="divide-y divide-line">{(hits?.ok ? hits.data : []).filter((h) => h.kind === a.kind).map((h) => (
        <li key={`${h.src}:${h.ref}`} className="py-2"><Link className="link" href={`/results/compare?a=${encodeURIComponent(q.a ?? "")}&b=${encodeURIComponent(`${h.kind}:${h.src}:${h.ref}:${h.name}`)}`}>{h.name}</Link></li>
      ))}</ul>
    </Block>
  ) : null;
  return (
    <Frame title="Compare" tab="compare" off={!rules.on("results_compare")} sub="Two horses or two riders side by side, from the results we hold.">
      {pick ?? (sides.length < 2 ? <EmptyState icon="filter" title="Pick two to compare" body="Open a horse or rider page and tap Compare, then find the second one." /> : (
        <Block title={`${sides[0]?.name} and ${sides[1]?.name}`}>
          <table className="w-full num"><thead><tr><th className="text-left">What</th>{sides.map((s) => <th key={s.ref} className="text-right">{s.name}</th>)}</tr></thead>
            <tbody>{ROWS.map(([label, f]) => <tr key={label} className="border-t border-line"><td className="py-2">{label}</td>{totals.map((t, i) => <td key={sides[i]?.ref} className="text-right">{t ? f(t) : "–"}</td>)}</tr>)}</tbody></table>
        </Block>
      ))}
    </Frame>
  );
}
