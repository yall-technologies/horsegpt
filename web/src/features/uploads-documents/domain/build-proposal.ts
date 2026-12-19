import type { Extraction, MatchContext, Proposal, Step, Line } from "./extract-core-shared.ts";
import { SOURCE, v } from "./extract-core-shared.ts";
import { addAncestorLines } from "./proposal/ancestor-lines.ts";
import { addDamStep } from "./proposal/dam-step.ts";
import { draftPage } from "./proposal/draft-page.ts";
import { introText } from "./proposal/intro-text.ts";
import { laterResults } from "./proposal/later-results.ts";
import { noSubjectProposal } from "./proposal/no-subject.ts";
import { addPeopleStep } from "./proposal/people-step.ts";
import { addReportStep } from "./proposal/report-step.ts";
import { readScene } from "./proposal/scene.ts";
import { addSireStep } from "./proposal/sire-step.ts";
import { addSubjectStep } from "./proposal/subject-step.ts";

// Builds the review (questions with tap answers) and the draft horse page from what was read and matched.
// Nothing here writes anything: the member's answers decide what is saved (applyDecisions).
// Each step lives in its own file under ./proposal; this file only runs them in order.
export function buildProposal(extractions: Extraction[], ctx: MatchContext): Proposal {
  const paper = extractions.find((e) => e.read.document_kind === "registration_paper") ?? extractions.find((e) => v(e.read.horse.name));
  const files = extractions.map((e) => e.file);
  const steps: Step[] = [];
  const creates: Line[] = [];
  const links: Line[] = [];
  const duplicates: Line[] = [];
  const conflicts: string[] = [];
  for (const e of extractions) {
    if (!e.read.readable)
      steps.push({ id: `retake-${e.file.name}`, kind: "retake", title: e.read.document_title === "Empty PDF" ? `${e.file.name} looks empty` : `I couldn't read ${e.file.name}`, sources: [SOURCE.upload],
        text: e.read.retake_tip ?? "Lay the paper flat in good light and fill the screen, then add the photo again.", answers: [{ id: "ok", label: "OK", primary: true }] });
  }
  const subjectE = paper && v(paper.read.horse.name) ? paper : null;
  const t = { steps, creates, links, duplicates, conflicts };
  if (!subjectE) return noSubjectProposal(extractions, files, t);

  const s = readScene(extractions, ctx, subjectE);
  addSubjectStep(s, t);
  addDamStep(s, t);
  addSireStep(s, t);
  const { ibr, linkedAnc } = addAncestorLines(s, t);
  const { people, known, newPeople } = addPeopleStep(s, t);
  const { resultRows, earnings } = addReportStep(s, t, { newPeople });
  const { later, possible, unsureForReport } = laterResults(s, t, { resultRows });
  const { draft, counts, pending, media } = draftPage(s, t, { ibr, linkedAnc, people, known, later, earnings, unsureForReport });
  const intro = introText(s);
  const { name } = s;

  return {
    version: 1, subject: name, intro, files,
    checked: `Read ${extractions.length === 1 ? "the file" : extractions.length === 2 ? "both files" : `all ${extractions.length} files`} and checked them against the horse registry${ctx.registryDown ? " (not reachable right now, so nothing was matched)" : ""} and our results`,
    steps, adds: { creates, links, duplicates, files: media.map((m) => ({ strong: m.title, rest: `tagged ${m.tags.map((t) => t.label).join(", ")}` })) },
    counts, conflicts, pending, draft, reportResults: resultRows.filter((r) => !r.note), possible,
  };
}

