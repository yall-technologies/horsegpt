import { normName } from "../norm-name.ts";
import { isIbrPlaceholder, plural, listNames } from "./words.ts";
import type { Scene } from "./scene.ts";
import type { Tally } from "./tally.ts";

// Deeper ancestors: count new vs linked. Conflicts are listed, never decided silently.
export function addAncestorLines(s: Scene, t: Tally) {
  const { ctx, anc, pedMatches, sire } = s;
  const { steps, creates, links, conflicts } = t;
  // Ancestors: count new vs linked (sire and dam handled above). Conflicts are listed, never decided silently.
  const deeper = anc.filter((a) => a.path.length > 1);
  const newAnc = deeper.filter((a) => pedMatches.get(a.path)!.status === "new");
  const linkedAnc = deeper.filter((a) => pedMatches.get(a.path)!.status === "linked");
  if (newAnc.length) creates.push({ strong: plural(newAnc.length, "ancestor"), rest: listNames(newAnc.map((a) => a.name)) });
  const damParents = linkedAnc.filter((a) => a.path === "DS" || a.path === "DD");
  if (damParents.length) links.push({ strong: damParents.map((a) => a.name).join(", "), rest: "dam's parents" });
  const otherLinked = linkedAnc.length - damParents.length;
  if (otherLinked > 0) links.push({ strong: `${otherLinked} more ancestors`, rest: "matched by name and number" });
  for (const a of anc) {
    const m = pedMatches.get(a.path)!;
    if (m.conflict) conflicts.push(`${a.name} ${m.conflict}`);
  }
  const ibr = anc.filter(isIbrPlaceholder);
  if (sire) {
    const m = pedMatches.get("S")!;
    const ry = m.registryYear ?? ctx.ancestorYears?.[normName(sire.name)] ?? null;
    if (m.status === "new" && ry && sire.year && ry !== sire.year) {
      m.conflict = `foal year: paper ${sire.year}, registry ${ry}`;
      m.registryYear = ry;
      conflicts.push(`${sire.name} ${m.conflict}`);
    }
    if (m.conflict?.startsWith("foal year"))
      steps.find((x) => x.id === "sire")!.note = `The paper says he was foaled in ${sire.year}. Pedigree records say ${ry}. I'll use the paper unless you say otherwise.`;
  }
  return { ibr, linkedAnc };
}
