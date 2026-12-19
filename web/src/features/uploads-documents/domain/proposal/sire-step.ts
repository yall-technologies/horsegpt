import { SOURCE } from "../extract-core-shared.ts";
import { normName } from "../norm-name.ts";
import { plural, listNames, uniqueFoals } from "./words.ts";
import type { Scene } from "./scene.ts";
import type { Tally } from "./tally.ts";
import { LIST } from "../../config/limits.ts";

// Step 3: the sire, created as a stallion page or linked.
export function addSireStep(s: Scene, t: Tally): void {
  const { ctx, name, src, obj, pedMatches, sire } = s;
  const { steps, creates, links } = t;
  // 3. Sire
  if (sire) {
    const m = pedMatches.get("S")!;
    const foals = uniqueFoals(ctx.foals[normName(sire.name)] ?? []).filter((f) => normName(f.name) !== normName(name));
    const others = foals.map((f) => f.name);
    if (m.status === "new") {
      steps.push({
        id: "sire", kind: "sire", title: "Sire has no page yet", sources: [src],
        text: `**${sire.name}**${sire.reg_no ? ` ${sire.reg_no}` : ""} ${others.length ? `shows up in ${plural(others.length, "other horse's pedigree", "other horses' pedigrees")} (${listNames(others.slice(0, LIST.otherHorses))}) but has no page. Create his stallion page and link all ${foals.length + 1} foals?` : "has no page yet. Create his stallion page?"}`,
        confidence: sire.confidence,
        answers: [{ id: "create", label: "Create", primary: true }, { id: "skip", label: "Skip" }],
      });
      creates.push({ strong: sire.name, rest: `stallion page${others.length ? `, ${foals.length + 1} foals` : ""}` });
    } else {
      steps.push({
        id: "sire", kind: "sire", title: "Sire is already here", sources: [SOURCE.registry],
        text: `**${sire.name}**${sire.reg_no ? ` ${sire.reg_no}` : ""} is in the registry. Link ${obj} as a foal?`,
        confidence: m.confidence, answers: [{ id: "create", label: "Link", primary: true }, { id: "skip", label: "Skip" }],
      });
      links.push({ strong: sire.name, rest: "sire" });
    }
  }
}
