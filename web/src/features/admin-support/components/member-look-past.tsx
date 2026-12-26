import Link from "next/link";
import { EmptyState, ErrorState } from "@core/ui";
import { lookState } from "../domain/member-look-words";
import { listLooks } from "../server/member-look";
import { NotOnYet, Section, when } from "./bits";

export async function PastLooks() {
  const r = await listLooks();
  return (
    <Section id="past" title="Past looks" sub="Who looked at whose account, and what the member said yes to.">
      {r.state === "error" ? <ErrorState title="Past looks didn't load" body="Reload the page to try again." />
        : r.state === "missing" ? <NotOnYet what="The list of looks" />
        : r.rows.length === 0 ? <EmptyState icon="clock" title="No looks yet" body="Each look you or other staff start is listed here." />
        : (
          <ul className="grid gap-2">
            {r.rows.map((l) => {
              const state = lookState(l);
              return (
                <li key={l.id} className="grid gap-1 rounded-[12px] border border-line bg-card px-3 py-2 text-[15px]">
                  <p className="font-semibold long-text">{l.admin_name ?? "Former staff"} looked at {l.member_name ?? "a removed member"}{l.member_no != null && ` (#${l.member_no})`}</p>
                  <p className="long-text">They said yes to: {l.consent_note}</p>
                  <p className="text-muted">Started {when(l.started_at)}. {state === "ended" ? `Ended ${when(l.ended_at)}.` : state === "ran out" ? "Time ran out." : "Still open."}</p>
                  {l.open_mine && <Link href={`/admin/view-as?look=${l.id}`} className="inline-flex min-h-11 items-center font-semibold">Go back to this look</Link>}
                </li>
              );
            })}
          </ul>
        )}
    </Section>
  );
}
