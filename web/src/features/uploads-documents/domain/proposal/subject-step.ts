import { type Step, type StepFact, v, SOURCE } from "../extract-core-shared.ts";
import { foaledText } from "../foaled-text.ts";
import { cap, conceptionShort } from "./words.ts";
import type { Scene } from "./scene.ts";
import type { Tally } from "./tally.ts";

// Step 1, "Is this the horse?", and the subject's create or link line.
export function addSubjectStep(s: Scene, t: Tally): void {
  const { subjectE, h, name, src, obj, foalIso, subjectMatch, regLabel, reg, colorSex } = s;
  const { steps, creates, links } = t;
  const facts: StepFact[] = [
    { label: "Registered name", value: name, confidence: h.name.confidence },
    { label: regLabel, value: reg ?? "UNKNOWN", confidence: h.reg_no.confidence },
    { label: "Foaled", value: foaledText(v(h.foal_date), foalIso), confidence: h.foal_date.confidence },
    { label: "Color and sex", value: colorSex ? cap(colorSex) : "UNKNOWN", confidence: colorSex ? Math.min(h.color.confidence ?? 1, h.sex.confidence ?? 1) : null },
    { label: "Foaled in", value: v(h.foaled_in) ?? "UNKNOWN", confidence: h.foaled_in.confidence },
    { label: "Bred by", value: v(h.conception) ? conceptionShort(v(h.conception)!, true) : "UNKNOWN", confidence: h.conception.confidence },
  ];
  const nameBlock = [h.name.quote || name, [h.foal_date.quote, h.color.quote, h.sex.quote].filter(Boolean).join("  "), h.reg_no.quote].filter(Boolean).join("\n");
  const subjectStep: Step = {
    id: "horse", kind: "confirm-horse", title: "Is this the horse?", sources: [src], facts,
    quote: { label: `${src === SOURCE.paper ? "Registration paper" : subjectE.file.name}, name block`, text: nameBlock },
    answers: [{ id: "yes", label: `Yes, that's ${obj}`, primary: true }, { id: "no", label: "No, different horse" }],
  };
  if (subjectMatch.status === "linked" && subjectMatch.ids.length)
    subjectStep.note = `Already in the registry${subjectMatch.duplicates ? `, listed ${subjectMatch.duplicates + 1} times. I'll merge those into one page` : ""}.`;
  steps.push(subjectStep);
  if (subjectMatch.status === "new") creates.push({ strong: name, rest: `horse${reg ? `, ${/AQHA/i.test(subjectE.read.document_title) ? "AQHA " : ""}${reg}` : ""}` });
  else links.push({ strong: name, rest: "already in the registry" });
}
