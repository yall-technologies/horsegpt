import "server-only";
import Link from "next/link";
import { Button, ConfirmButton } from "@core/ui";
import { Field, TextArea } from "@/components/care/fields";
import { answerVisit } from "../actions/visit-answer";
import { QUIET_LINE } from "../domain/deal-state";
import { TEXT } from "../domain/form";
import { VISIT_KIND, VISIT_STATUS } from "../domain/offer-words";
import { AdActForm } from "./ad-act-form";
import { ParentWrites } from "./parent-writes";
import { Box, linkClass } from "./section";
import { VisitWhen } from "./visit-when";

export type Visit = {
  id: string; listing_id: string; title: string; kind: string; starts_at: string; ends_at: string | null; who: string | null; note: string | null;
  status: string; answer: string | null; mine: boolean; other_label: string; paper_id: string | null;
};
const link = `${linkClass} inline-flex min-h-11 items-center`;
export const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-wrap gap-x-3"><dt className="w-28 text-muted">{label}</dt><dd className="min-w-0 font-semibold long-text">{children}</dd></div>
);

/** One visit, trial or vet check, and what its reader can answer: a side of it, or a parent for their child. */
export function VisitCard({ visit: v, words }: { visit: Visit; words: boolean }) {
  return (
    <li aria-label={v.title}>
      <Box>
        <h3 className="text-[17px] long-text"><Link href={`/market/${v.listing_id}`} className="text-ink" data-no-translate>{v.title}</Link></h3>
        <dl className="grid gap-1 text-[15px]">
          <Fact label="What">{VISIT_KIND[v.kind] ?? "Visit"}</Fact>
          <Fact label={v.mine ? "Seller" : "Buyer"}><span data-no-translate>{v.other_label}</span></Fact>
          <Fact label="When"><VisitWhen at={v.starts_at} /></Fact>
          {v.ends_at && <Fact label="Until"><VisitWhen at={v.ends_at} /></Fact>}
          {v.who && <Fact label="Who is coming"><span data-no-translate>{v.who}</span></Fact>}
          {v.note && <Fact label="Note"><span data-no-translate={v.note === QUIET_LINE ? undefined : true}>{v.note}</span></Fact>}
          <Fact label="Where it stands">{VISIT_STATUS[v.status] ?? "Closed"}</Fact>
          {v.answer && <Fact label="Seller said"><span data-no-translate>{v.answer}</span></Fact>}
        </dl>
        {v.paper_id && <Link href={`/deal-papers/${v.paper_id}`} className={link}>Read and sign the trial paper</Link>}
        <AdActForm action={answerVisit} className="grid gap-2">
          <input type="hidden" name="visit" value={v.id} />
          {!v.mine && v.status === "asked" && (
            <>
              {words ? <Field label="Note back (optional)" htmlFor={`vn-${v.id}`}><TextArea id={`vn-${v.id}`} name="note" rows={2} maxLength={TEXT.body} /></Field> : <ParentWrites />}
              <Button type="submit" name="answer" value="yes" variant="primary">Say yes</Button>
              <Button type="submit" name="answer" value="no" variant="secondary">That time does not work</Button>
            </>
          )}
          {(v.status === "yes" || (v.mine && v.status === "asked")) && <ConfirmButton className="btn btn-ghost" name="answer" value="called_off" label="Call it off" confirmLabel="Yes, call it off" />}
        </AdActForm>
      </Box>
    </li>
  );
}
