import { QuickForm } from "./quick-form";
import { reportLearn } from "../actions/together";

const REASONS = [["wrong", "It's wrong"], ["unsafe", "It could hurt a horse or a person"], ["copied", "It's copied from somebody else"], ["minor", "It's about a child's safety"],
  ["harassment", "It's mean or bullying"], ["spam", "It's spam"], ["other", "Something else"]] as const;
export type ReportKind = "course" | "video" | "pattern" | "note" | "talk" | "review" | "deck" | "path" | "live" | "vault";

/** Report something in Learn or a vault to an editor. A quiet line until it is opened. */
export function ReportItem({ kind, id, what }: { kind: ReportKind; id: string; what: string }) {
  return (
    <details className="text-[15px]">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-muted">Report {what}</summary>
      <QuickForm action={reportLearn} hidden={{ kind, id }} label="Send report" busyLabel="Sending…" variant="secondary" size="sm" className="mt-2 max-w-[480px] rounded-[12px] border border-line bg-side p-3">
        <div className="field"><label htmlFor={`why-${id}`}>What&rsquo;s wrong?</label>
          <select id={`why-${id}`} name="reason" className="input" defaultValue=""><option value="" disabled>Pick one</option>{REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div className="field"><label htmlFor={`note-${id}`}>Tell us more (optional)</label><textarea id={`note-${id}`} name="note" rows={2} maxLength={1000} className="input resize-y py-3" /></div>
      </QuickForm>
    </details>
  );
}
