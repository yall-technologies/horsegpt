import { SOURCE } from "../extract-core-shared.ts";
import { normName } from "../norm-name.ts";
import type { Scene } from "./scene.ts";
import type { Tally } from "./tally.ts";

/** Confidence when the report names the dam and both parents agree. */
const DAM_CONFIRMED = 0.98;

// Step 2: the dam, linked to a registry horse (and to the earnings report when it is hers) or created.
export function addDamStep(s: Scene, t: Tally): void {
  const { pron, anc, pedMatches, dam, report, reportIsDam, reportSrc } = s;
  const { steps, creates, links, duplicates } = t;
  // 2. Dam
  if (dam) {
    const m = pedMatches.get("D")!;
    const rp = report?.read;
    const parentsAgree = reportIsDam && rp ? ["S", "D"].filter((p) => {
      const mine = anc.find((a) => a.path === `D${p}`);
      const theirs = rp.ancestors.find((a) => a.path === p);
      return mine && theirs && normName(mine.name) === normName(theirs.name);
    }).length : 0;
    const desc = [dam.year ?? m.registryYear, m.registryColor?.toLowerCase(), m.registrySex?.toLowerCase() ?? "mare"].filter(Boolean).join(" ");
    const damSire = anc.find((a) => a.path === "DS");
    if (m.status === "linked") {
      steps.push({
        id: "dam", kind: "link-dam", title: `${pron === "it" ? "Its" : pron === "he" ? "His" : "Her"} dam is already here`,
        sources: [SOURCE.registry, ...(reportIsDam && reportSrc ? [reportSrc] : [])],
        text: `**${dam.name}**, ${desc}${damSire ? ` by ${damSire.name}` : ""}.${reportIsDam ? ` Same mare as the ${reportSrc!.label.replace(/^From /, "")}${parentsAgree >= 2 ? ": sire and dam both match" : ""}.` : ""}`,
        confidence: reportIsDam && parentsAgree >= 2 ? DAM_CONFIRMED : m.confidence,
        quote: reportIsDam && rp ? { label: `${report!.file.name}, header`, text: rp.ancestors.filter((a) => a.path.length === 1).map((a) => `${a.path === "S" ? "Sire" : "Dam "}: ${a.name}`).join("\n") } : undefined,
        note: m.duplicates ? `We had her listed ${m.duplicates + 1} times. I'll merge those into one page.` : undefined,
        answers: [{ id: "link", label: "Link", primary: true }, { id: "no", label: "Not the same mare" }],
      });
      links.push({ strong: dam.name, rest: "dam" });
      if (m.duplicates) duplicates.push({ strong: `${dam.name} listed ${m.duplicates + 1} times`, rest: "merged to 1" });
    } else {
      creates.push({ strong: dam.name, rest: "dam's page" });
    }
  }
}
