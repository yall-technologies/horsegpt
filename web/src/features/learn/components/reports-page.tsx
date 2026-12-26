import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { Badge, EmptyState, PageHeader, buttonClass } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet } from "@/components/learn/parts";
import { closeReport } from "../actions/together";
import { openReports } from "../data/together";
import { reasonWords, reportKindWords } from "../domain/together";
import { QuickForm } from "./quick-form";
import { When } from "./when";

const WHY_MAX = 1000;

export async function ReportsPage() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const list = await openReports();
  return (
    <div className="mx-auto max-w-[760px]">
      <BackLink href="/learn" label="Learn" />
      <PageHeader title="Reports" sub="Things members asked an editor to look at." />
      {list.state === "missing" ? <NotOnYet what="Reports" />
        : list.state === "error" ? <LoadFailed what="reports" href="/learn/reports" />
        : list.rows.length === 0 ? <EmptyState title="No open reports" action={{ label: "Back to Learn", href: "/learn" }} />
        : (
          <ul className="grid gap-4">
            {list.rows.map((r) => (
              <li key={r.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
                <h2 className="text-[17px]">{reportKindWords(r.kind)}: {reasonWords(r.reason)}</h2>
                <p className="flex flex-wrap items-center gap-2 text-[14px] text-muted">
                  <span className="long-text">Written by {r.by_name ?? "a member"}</span><span>Reported <When iso={r.created_at} time={false} /></span>
                  {r.reports > 1 && <Badge tone="warn">{r.reports} reports</Badge>}
                </p>
                <p className="whitespace-pre-line long-text">{r.what ?? "It is no longer there."}</p>
                {r.note && <p className="text-[15px] long-text"><span className="font-semibold">Note from the report:</span> {r.note}</p>}
                {r.link && <Link href={r.link} className="inline-flex min-h-11 items-center justify-self-start font-semibold">Open it</Link>}
                {/* One reason box for both answers: the red button sends hide=1, the other sends none. */}
                <QuickForm action={closeReport} hidden={{ id: r.id }} label="Leave it up" variant="secondary">
                  <div className="field"><label htmlFor={`why-${r.id}`}>Your reason (optional)</label>
                    <textarea id={`why-${r.id}`} name="why" rows={2} maxLength={WHY_MAX} className="input resize-y py-3" /></div>
                  <ConfirmButton label="Take it down" confirmLabel="Tap again to take it down" name="hide" value="1" className={buttonClass("danger", "md", "w-full sm:w-auto sm:justify-self-start")} />
                </QuickForm>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
