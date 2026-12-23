import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { count, usd } from "@/components/results/format";
import { entityHref } from "@/lib/entity-core";
import { proofLine } from "@/lib/name-proof";
import type { NamePair, SameStatus } from "@/lib/names-admin";
import { decidePair } from "../services/admin-same-names-actions";
import { AdminActionForm } from "./directory-forms";

export const STATUSES: [SameStatus, string][] = [["open", "Not checked"], ["same", "Same"], ["different", "Different"]];
const PERCENT = 100;
const AI_LABEL = { same: "AI thinks: same", different: "AI thinks: different", unsure: "AI isn't sure" } as const;

function Side({ kind, slug, name, results, money }: { kind: "person" | "horse"; slug: string; name: string | null; results: number | null; money: number | null }) {
  return (
    <Link href={entityHref(kind, slug)} className="block min-h-12 rounded-[12px] border border-line bg-side px-3 py-2 text-ink no-underline hover:bg-soft">
      <span className="block font-semibold underline long-text">{name ?? slug}</span>
      <span className="block text-[14px] text-muted num">{[results ? `${count(Number(results))} results` : "No results", money ? usd(Number(money)) : null].filter(Boolean).join(" · ")}</span>
    </Link>
  );
}

/** One pair to check: both names, the proof we have, why it wasn't joined, what the AI thinks, and the decision. */
export function NamePairCard({ r, back }: { r: NamePair; back: string }) {
  return (
    <li className="grid gap-3 rounded-[14px] border border-line bg-card p-3" data-testid="name-pair">
      <p className="text-[14.5px] font-semibold text-muted">{r.kind === "person" ? "People" : "Horses"} · {r.reason} · match {Math.round(Number(r.score) * PERCENT)}%</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Side kind={r.kind} slug={r.slug_a} name={r.name_a} results={r.results_a} money={r.money_a} />
        <Side kind={r.kind} slug={r.slug_b} name={r.name_b} results={r.results_b} money={r.money_b} />
      </div>
      {r.kind === "person" && (
        <div className="grid gap-1 text-[14.5px]">
          <p>Proof: {proofLine({ horses: r.horses, checks: r.checks }) || "none yet"}{r.horse_names?.length ? ` (${r.horse_names.join(", ")})` : ""}</p>
          {r.held_back && <p className="text-muted">Why it wasn&apos;t joined: {r.held_back}</p>}
          {r.ai_says && <p className="flex flex-wrap items-center gap-2"><Badge>{AI_LABEL[r.ai_says]}</Badge><span className="long-text">{r.ai_why}</span></p>}
        </div>
      )}
      {r.decided_at && <p className="text-[14px] text-muted">Decided {new Date(r.decided_at).toLocaleString("en-US", { timeZone: "America/Denver" })} MT</p>}
      <div className="flex flex-wrap gap-2">
        {STATUSES.filter(([k]) => k !== r.status).map(([k, l]) => (
          <AdminActionForm key={k} action={decidePair} submit={k === "open" ? "Not checked" : l} variant={k === "same" ? "primary" : "secondary"} className="grid">
            <input type="hidden" name="kind" value={r.kind} /><input type="hidden" name="a" value={r.slug_a} />
            <input type="hidden" name="b" value={r.slug_b} /><input type="hidden" name="status" value={k} />
            <input type="hidden" name="name_a" value={r.name_a ?? r.slug_a} /><input type="hidden" name="name_b" value={r.name_b ?? r.slug_b} />
            <input type="hidden" name="back" value={back} />
          </AdminActionForm>
        ))}
      </div>
    </li>
  );
}
