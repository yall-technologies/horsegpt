import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "../server/admin";
import { AdminKeyMissing } from "@/lib/directory-admin";
import { PAIRS_PER_PAGE, nameJoins, namePairs, type NameJoin, type NamePair, type SameStatus } from "@/lib/names-admin";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { count } from "@/components/results/format";
import { askAiAboutPairs } from "../services/ask-ai-about-pairs-action";
import { AdminActionForm } from "./directory-forms";
import { NameJoinList } from "./name-join-list";
import { NamePairCard, STATUSES } from "./name-pair-card";

const PAIR_TEXT_MAX = 160;
const PAGE_MAX = 2000;
export const metadata: Metadata = { title: "Same names (admin)" };

type Tab = SameStatus | "joined";
const TABS: [Tab, string][] = [...STATUSES, ["joined", "Joined"]];
const KINDS: [string, string][] = [["", "All"], ["person", "People"], ["horse", "Horses"]];
const DONE: Partial<Record<string, string>> = {
  same: "Marked as the same. People share one page now, or after tonight's check if one of them already had other names joined. You can undo it under Joined.",
  different: "Marked as different. The pages stay separate and won't be joined again.",
  open: "Put back to Not checked.",
};
const pill = (on: boolean) => `inline-flex min-h-11 items-center rounded-full border px-4 font-semibold no-underline ${on ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink"}`;

type SameNamesProps = { searchParams: Promise<{ kind?: string; status?: string; page?: string; done?: string; pair?: string; q?: string }> };

// Pages that may be one person or horse, with the proof for each, and the names already joined. Proven people are joined every night.
async function renderSameNames(searchParams: SameNamesProps["searchParams"], basePath: string) {
  await requireAdmin();
  const sp = await searchParams;
  const kind = sp.kind === "person" || sp.kind === "horse" ? sp.kind : "";
  const tab: Tab = TABS.find(([k]) => k === sp.status)?.[0] ?? "open";
  const page = Math.max(0, Math.min(PAGE_MAX, Number.parseInt(sp.page ?? "0", 10) || 0));
  const q = (sp.q ?? "").trim();
  let pairs: NamePair[] = [], joins: NameJoin[] = [];
  let problem: "key" | "error" | null = null;
  try {
    if (tab === "joined") joins = await nameJoins(q, page); else pairs = await namePairs(kind || null, tab, page);
  } catch (e) { problem = e instanceof AdminKeyMissing ? "key" : "error"; }
  const total = Number((joins[0] ?? pairs[0])?.total ?? 0);
  const href = (p: Record<string, string | number>) => `${basePath}?${new URLSearchParams(Object.entries({ kind, status: tab, q, ...p }).filter(([k, v]) => String(v) !== "" && !(k === "page" && String(v) === "0") && !(k === "status" && v === "open")).map(([k, v]) => [k, String(v)]))}`;
  const doneText = sp.done ? DONE[sp.done] : undefined;

  return (
    <div className="grid gap-5">
      <h1>Same person, same horse</h1>
      {doneText && (
        <div role="status" className="grid gap-1 rounded-[14px] border border-ok-line bg-ok-soft p-3">
          <p className="font-semibold text-ok">Saved: {doneText}</p>
          {sp.pair && <p className="text-[14.5px] text-muted long-text">{sp.pair.slice(0, PAIR_TEXT_MAX)}</p>}
        </div>
      )}
      <p className="text-[15px] text-muted">Every night, two names are joined only when they are proven to be one person: the same horse, or enough of the same checks. Everyone else waits here for you. Money is never added together, and every join can be undone.</p>
      <nav aria-label="Status" className="flex flex-wrap gap-2">
        {TABS.map(([k, l]) => <Link key={k} href={href({ status: k, page: 0, q: "" })} aria-current={tab === k ? "page" : undefined} className={pill(tab === k)}>{l}</Link>)}
      </nav>
      {tab === "joined" ? (
        <form action={basePath} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="status" value="joined" />
          <div className="field min-w-0 flex-1"><label htmlFor="join-q">Find a name</label><input id="join-q" name="q" defaultValue={q} className="input" /></div>
          <button type="submit" className="btn btn-secondary min-h-12">Find</button>
        </form>
      ) : (
        <nav aria-label="Type" className="flex flex-wrap gap-2">
          {KINDS.map(([k, l]) => <Link key={k || "all"} href={href({ kind: k, page: 0 })} aria-current={kind === k ? "page" : undefined} className={pill(kind === k)}>{l}</Link>)}
        </nav>
      )}
      {problem === "key" ? <ErrorState title="Admin tools aren't switched on yet." body="Add DIRECTORY_ADMIN_KEY to the Vercel project, then redeploy." />
        : problem ? <ErrorState title="The list didn't load." body="Reload the page to try again." />
        : !total ? <EmptyState icon="search" title="Nothing here" body={tab === "joined" ? "No joined names match." : "No pairs with this status."} />
        : (
          <>
            <p className="text-[15px] text-muted">{count(total)} {tab === "joined" ? (total === 1 ? "joined name" : "joined names") : total === 1 ? "pair" : "pairs"}</p>
            {tab === "open" && kind === "person" && (
              <AdminActionForm action={askAiAboutPairs} submit="Ask the AI about these" variant="secondary">
                <input type="hidden" name="page" value={page} />
                <p className="text-[14.5px] text-muted">It reads the proof and leaves a note on each pair. It never joins anyone.</p>
              </AdminActionForm>
            )}
            {tab === "joined" ? <NameJoinList rows={joins} /> : (
              <ul className="grid gap-3">{pairs.map((r) => <NamePairCard key={`${r.kind}-${r.slug_a}-${r.slug_b}`} r={r} back={href({ page })} />)}</ul>
            )}
            <nav aria-label="More" className="flex justify-between">
              {page > 0 ? <Link href={href({ page: page - 1 })} className="inline-flex min-h-12 items-center font-semibold">Back</Link> : <span />}
              {(page + 1) * PAIRS_PER_PAGE < total ? <Link href={href({ page: page + 1 })} className="inline-flex min-h-12 items-center font-semibold">Next</Link> : <span />}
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
