import { shortDate } from "@/lib/care-dates";
import { Field, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box, facts } from "@core/forms/show";
import { Badge } from "@core/ui/badge";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { removeCrewRow } from "../actions/remove";
import { savePaper } from "../actions/save-paper";
import { FIELD } from "../config/limits";
import type { PaperState } from "../domain/papers";
import type { CrewPerson } from "../services/load-crew";
import { Row } from "./bits";

export const PAPER_WORDS: Record<PaperState, { words: string; tone: "danger" | "warn" | "ok" }> = { missing: { words: "Not on file", tone: "warn" }, over: { words: "Ran out", tone: "danger" }, soon: { words: "Runs out soon", tone: "warn" }, ok: { words: "On file", tone: "ok" } };
/** The papers one person needs, each with where it stands. Only a note that it's on file is kept, never the paper or a number on it. */
export function PaperList({ p, today }: { p: CrewPerson; today: string }) {
  return (
    <ul className="grid gap-3">
      {p.papers.map(({ kind, mark, state }) => {
        const at = `${p.w.id}-${kind.id}`;
        return (
          <Row key={kind.id}>
            <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 flex-1 long-text">{kind.label}</h3><Badge tone={PAPER_WORDS[state].tone}>{PAPER_WORDS[state].words}</Badge></div>
            {(kind.help || kind.keep_words) && <p className="text-[15px] text-muted">{[kind.help, kind.keep_words && `${kind.keep_words}.`].filter(Boolean).join(" ")}</p>}
            {mark && <p className="text-[15px]">{facts(`Done ${shortDate(mark.done_on, today)}`, mark.runs_out_on && `runs out ${shortDate(mark.runs_out_on, today)}`)}{mark.kept_where && <span className="block long-text" data-no-translate>{mark.kept_where}</span>}</p>}
            {kind.source_url && <a href={kind.source_url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline">Read about it on the official page</a>}
            <MoreBox title={mark ? "Change" : "Mark it on file"}>
              <div className="grid gap-4">
                <ActionForm action={savePaper} submit="Save" hidden={{ crew_id: p.w.id, paper_id: kind.id, ...(mark ? { id: mark.id } : {}) }}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Day it was done" htmlFor={`done-${at}`}><TextInput id={`done-${at}`} type="date" name="done_on" required defaultValue={mark?.done_on ?? today} /></Field>
                    <Field label="Runs out on" htmlFor={`ends-${at}`} hint="Blank if it doesn't."><TextInput id={`ends-${at}`} type="date" name="runs_out_on" defaultValue={box(mark?.runs_out_on)} /></Field>
                  </div>
                  <Field label="Where you keep it" htmlFor={`kept-${at}`} hint="Like Office file drawer. Never type a number from the paper."><TextInput id={`kept-${at}`} name="kept_where" maxLength={FIELD.line} defaultValue={box(mark?.kept_where)} /></Field>
                </ActionForm>
                {mark && <SureForm action={removeCrewRow} hidden={{ id: mark.id, what: "paper" }} label="Not on file after all" sure="Tap again to clear it" />}
              </div>
            </MoreBox>
          </Row>
        );
      })}
    </ul>
  );
}
