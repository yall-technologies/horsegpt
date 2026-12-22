import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "../server/admin";
import { AdminKeyMissing, sameQueue, type SamePair, type SameStatus } from "@/lib/directory-admin";
import { entityHref } from "@/lib/entity-core";
import { AdminActionForm } from "./directory-forms";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { count, usd } from "@/components/results/format";
import { decidePair } from "../services/admin-same-names-actions";

import { need } from "@core/data/need";
const BARE_50 = 50;
const BARE_160 = 160;
const BARE_2000 = 2000;
export const metadata: Metadata = { title: "Same names (admin)" };

const STATUSES: [SameStatus, string][] = [["open", "Not checked"], ["same", "Same"], ["different", "Different"]];
const KINDS: [string, string][] = [["", "All"], ["person", "People"], ["horse", "Horses"]];

function Side({ kind, slug, name, results, money }: { kind: "person" | "horse"; slug: string; name: string | null; results: number | null; money: number | null }) {
  return (
    <Link href={entityHref(kind, slug)} className="block min-h-12 rounded-[12px] border border-line bg-side px-3 py-2 text-ink no-underline hover:bg-soft">
      <span className="block font-semibold underline long-text">{name ?? slug}</span>
      <span className="block text-[14px] text-muted num">{[results ? `${count(Number(results))} results` : "No results", money ? usd(Number(money)) : null].filter(Boolean).join(" · ")}</span>
    </Link>
  );
}

// Review queue for pages that may be the same person or horse. Nothing is merged here.
type SameNamesProps = { searchParams: Promise<{ kind?: string; status?: string; page?: string; done?: string; pair?: string }> };
async function renderSameNames(searchParams: SameNamesProps["searchParams"], basePath: string) {
  await requireAdmin();
  const sp = await searchParams;
  const kind = sp.kind === "person" || sp.kind === "horse" ? sp.kind : "";
  const status: SameStatus = STATUSES.some(([k]) => k === sp.status) ? (sp.status as SameStatus) : "open";
  const page = Math.max(0, Math.min(BARE_2000, Number.parseInt(sp.page ?? "0", 10) || 0));
  let rows: SamePair[] = [];
  let problem: "key" | "error" | null = null;
  try { rows = await sameQueue(kind || null, status, page); } catch (e) { problem = e instanceof AdminKeyMissing ? "key" : "error"; }
  const total = rows.length ? Number(need(rows[0], "rows[0]").total) : 0;
  const href = (p: Record<string, string | number>) => `${basePath}?${new URLSearchParams(Object.entries({ kind, status, ...p }).filter(([k, v]) => String(v) !== "" && !(k === "page" && String(v) === "0") && !(k === "status" && v === "open")).map(([k, v]) => [k, String(v)]))}`;

  const backHref = href({ page });
  const doneText = sp.done === "same" ? "Marked as the same. The pages stay separate and now point to each other."
    : sp.done === "different" ? "Marked as different. The link between them is hidden."
    : sp.done === "open" ? "Put back to Not checked." : null;
  const doneTab = sp.done === "same" || sp.done === "different" ? sp.done : null;

  return (
    <div className="grid gap-5">
      <h1>Possibly the same person or horse</h1>
      {doneText && (
        <div role="status" className="grid gap-1 rounded-[14px] border border-ok-line bg-ok-soft p-3">
          <p className="font-semibold text-ok">Saved: {doneText}</p>
          {sp.pair && <p className="text-[14.5px] text-muted long-text">{sp.pair.slice(0, BARE_160)}</p>}
          {doneTab && doneTab !== status && (
            <Link href={href({ status: doneTab, page: 0 })} className="inline-flex min-h-11 items-center font-semibold">See it in the {doneTab === "same" ? "Same" : "Different"} list</Link>
          )}
        </div>
      )}
      <p className="text-[15px] text-muted">Pages with very similar names. Nothing is ever merged automatically. &quot;Same&quot; links the two pages to each other; &quot;Different&quot; hides the link. Money and results are never added together.</p>
      <nav aria-label="Type" className="flex flex-wrap gap-2">
        {KINDS.map(([k, l]) => (
          <Link key={k || "all"} href={href({ kind: k, page: 0 })} aria-current={kind === k ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold no-underline ${kind === k ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink"}`}>{l}</Link>
        ))}
      </nav>
      <nav aria-label="Status" className="flex flex-wrap gap-2">
        {STATUSES.map(([k, l]) => (
          <Link key={k} href={href({ status: k, page: 0 })} aria-current={status === k ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold no-underline ${status === k ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink"}`}>{l}</Link>
        ))}
      </nav>
      {problem === "key" ? <ErrorState title="Admin tools aren't switched on yet." body="Add DIRECTORY_ADMIN_KEY to the Vercel project, then redeploy." />
        : problem ? <ErrorState title="The list didn't load." body="Reload the page to try again." />
        : rows.length === 0 ? <EmptyState icon="search" title="Nothing here" body="No pairs with this status." />
        : (
          <>
            <p className="text-[15px] text-muted">{count(total)} {total === 1 ? "pair" : "pairs"}</p>
            <ul className="grid gap-3">
              {rows.map((r) => (
                <li key={`${r.kind}-${r.slug_a}-${r.slug_b}`} className="grid gap-3 rounded-[14px] border border-line bg-card p-3">
                  <p className="text-[14.5px] font-semibold text-muted">{r.kind === "person" ? "People" : "Horses"} · {r.reason} · match {Math.round(Number(r.score) * 100)}%</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Side kind={r.kind} slug={r.slug_a} name={r.name_a} results={r.results_a} money={r.money_a} />
                    <Side kind={r.kind} slug={r.slug_b} name={r.name_b} results={r.results_b} money={r.money_b} />
                  </div>
                  {r.decided_at && <p className="text-[14px] text-muted">Decided {new Date(r.decided_at).toLocaleString("en-US", { timeZone: "America/Denver" })} MT</p>}
                  <div className="flex flex-wrap gap-2">
                    {STATUSES.filter(([k]) => k !== r.status).map(([k, l]) => (
                      <AdminActionForm key={k} action={decidePair} submit={k === "open" ? "Not checked" : l} variant={k === "same" ? "primary" : "secondary"} className="grid">
                        <input type="hidden" name="kind" value={r.kind} /><input type="hidden" name="a" value={r.slug_a} />
                        <input type="hidden" name="b" value={r.slug_b} /><input type="hidden" name="status" value={k} />
                        <input type="hidden" name="name_a" value={r.name_a ?? r.slug_a} /><input type="hidden" name="name_b" value={r.name_b ?? r.slug_b} />
                        <input type="hidden" name="back" value={backHref} />
                      </AdminActionForm>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            <nav aria-label="More" className="flex justify-between">
              {page > 0 ? <Link href={href({ page: page - 1 })} className="inline-flex min-h-12 items-center font-semibold">Back</Link> : <span />}
              {(page + 1) * BARE_50 < total ? <Link href={href({ page: page + 1 })} className="inline-flex min-h-12 items-center font-semibold">Next</Link> : <span />}
            </nav>
          </>
        )}
    </div>
  );
}

export async function SameNames({ searchParams }: SameNamesProps) {
  return renderSameNames(searchParams, "/admin/same-names");
}

export async function StudioSameNames({ searchParams }: SameNamesProps) {
  return renderSameNames(searchParams, "/studio/match");
}
