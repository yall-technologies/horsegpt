import { longDate } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import type { Agreement } from "../services/rows";

type Shown = Pick<Agreement, "starts_on" | "ends_on" | "hours_week" | "lessons_week" | "lesson_cents" | "duties" | "gets" | "parent_name" | "status" | "agreed_on" | "agreed_name">;
/** What a working student agreement says. The same for the barn and the student. */
export function AgreementFacts({ g }: { g: Shown }) {
  return (
    <div className="grid gap-2">
      <p className="text-[15px] text-muted">{facts(g.ends_on ? `${longDate(g.starts_on)} to ${longDate(g.ends_on)}` : `From ${longDate(g.starts_on)}`, g.hours_week !== null && `${Number(g.hours_week)} hours a week`, g.lessons_week !== null && `${Number(g.lessons_week)} lessons a week`, g.lesson_cents !== null && `a lesson is worth ${dollars(g.lesson_cents)}`)}</p>
      <div><p className="font-semibold">What they do</p><p className="long-text whitespace-pre-line" data-no-translate>{g.duties}</p></div>
      {g.gets && <div><p className="font-semibold">What they get</p><p className="long-text whitespace-pre-line" data-no-translate>{g.gets}</p></div>}
      {g.parent_name && <p>Parent: <span data-no-translate>{g.parent_name}</span></p>}
      {g.agreed_on && <p>Signed by <span data-no-translate>{g.agreed_name}</span> on {longDate(g.agreed_on)}.</p>}
    </div>
  );
}
