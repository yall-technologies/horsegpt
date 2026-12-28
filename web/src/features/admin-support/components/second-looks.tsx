import Link from "next/link";
import type { ReactNode } from "react";
import { REASON_LABEL } from "@features/trust-safety";
import { Badge, Card, ErrorState } from "@core/ui";
import { reportedBody } from "../server/admin-moderation";
import { secondLooks } from "../server/second-looks";
import { secondLookAction } from "../services/second-look-action";
import { REPORTED_KIND } from "../domain/reported-kind";
import { Section, when } from "./bits";
import { ReasonForm } from "./reason-form";

/** Members who say staff hid something by mistake, longest waiting first. With none waiting it shows `empty`. */
export async function SecondLooks({ empty = null }: { empty?: ReactNode }) {
  const list = await secondLooks();
  if (list.state === "missing" || (list.state === "ok" && list.rows.length === 0)) return empty;
  const bodies = new Map(await Promise.all(list.rows.map(async (r) => [r.id, await reportedBody({ id: r.report_id, target_kind: r.target_kind })] as const)));
  return (
    <Section id="second-looks" title="Second looks" sub="Members who think something was hidden by mistake. The oldest is first.">
      {list.state === "error" ? <ErrorState title="Second looks didn't load" body="Reload the page to try again." /> : (
        <ul className="grid gap-3">
          {list.rows.map((r) => {
            const body = bodies.get(r.id);
            return (
              <li key={r.id}>
                <Card className="grid gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{REPORTED_KIND[r.target_kind] ?? r.target_kind}</Badge>
                    <span className="text-[17px] font-semibold long-text">{r.owner_name}</span>
                    {r.target_kind === "post" && <Link href={`/feed/${r.target_id}`} className="inline-flex min-h-11 items-center">Open the post</Link>}
                    <Badge tone={r.late ? "danger" : "neutral"}>{r.late ? "Late, was due" : "Answer by"} <span className="tabular-nums">{when(r.due_at)}</span></Badge>
                  </div>
                  <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-[15px]">
                    {body && <><dt className="font-semibold">What was hidden</dt><dd className="whitespace-pre-wrap long-text">{body.body}</dd></>}
                    <dt className="font-semibold">Reported for</dt><dd>{REASON_LABEL[r.reason] ?? r.reason}</dd>
                    {r.staff_note && <><dt className="font-semibold">Why staff hid it</dt><dd className="whitespace-pre-wrap long-text">{r.staff_note}</dd></>}
                    <dt className="font-semibold">Member says</dt><dd className="whitespace-pre-wrap long-text">{r.ask_note ?? "No reason given"}</dd>
                  </dl>
                  <ReasonForm action={secondLookAction} hidden={{ id: r.id }} idPrefix={`s-${r.id}`}
                    reasonLabel="Your reason (saved in the log)" reasonHint="The member sees only the outcome."
                    buttons={[{ value: "restore", label: "Put it back" }, { value: "keep", label: "Keep it hidden", variant: "danger", confirm: "Tap again to keep it hidden" }]} />
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
