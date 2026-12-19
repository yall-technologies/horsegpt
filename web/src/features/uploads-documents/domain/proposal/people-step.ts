import { v } from "../extract-core-shared.ts";
import { normName } from "../norm-name.ts";
import { personName } from "../person-name.ts";
import { sourceFor, listNames } from "./words.ts";
import type { Scene } from "./scene.ts";
import type { Tally } from "./tally.ts";
import type { PersonTally } from "./person-tally.ts";

/** Width of the role column in the quoted paper text. */
const ROLE_COLUMN = 15;

// Step 4, people: breeder and owner on the paper, owners and riders on a report. One person per name.
export function addPeopleStep(s: Scene, t: Tally) {
  const { extractions, ctx, subjectE, reportSrc } = s;
  const { steps, creates, links, duplicates } = t;
  const people = new Map<string, PersonTally>();
  for (const e of extractions) {
    const s = sourceFor(e);
    for (const x of e.read.people) {
      const n = personName(x.name);
      const p = people.get(normName(n)) ?? { name: n, paperRoles: [], reportRoles: [], sources: [] };
      if (e === subjectE) { const r = x.role === "owner" ? "current owner" : x.role; if (!p.paperRoles.includes(r)) p.paperRoles.push(r); }
      else p.reportRoles.push({ role: x.role, years: x.years, horse: v(e.read.horse.name) ?? "the horse" });
      if (!p.sources.includes(s)) p.sources.push(s);
      people.set(normName(n), p);
    }
  }
  const known = (n: string) => ctx.records.some((r) => r.kind === "person" && normName(r.name) === normName(n));
  const places = (p: PersonTally) => p.paperRoles.length + p.reportRoles.length;
  const keyPerson = [...people.values()].find((p) => p.paperRoles.length);
  if (keyPerson) {
    const rr = keyPerson.reportRoles;
    const he = rr.length ? " lists him as" : "";
    steps.push({
      id: "people", kind: "people", title: keyPerson.paperRoles.includes("breeder") ? "Breeder and owner" : "Owner",
      sources: keyPerson.sources,
      text: `**${keyPerson.name.toUpperCase()}** is the ${listNames(keyPerson.paperRoles)} on the paper${known(keyPerson.name) ? ", already in our records" : ""}${rr.length && reportSrc ? `, and the ${reportSrc.label.replace(/^From /, "")}${he} ${listNames(rr.map((r) => `${r.horse}'s ${r.role}${r.years ? ` in ${r.years.replace("-", " to ")}` : ""}`))}` : ""}. ${places(keyPerson) > 1 ? `One person, ${places(keyPerson)} places. ` : ""}Link?`,
      confidence: Math.min(...subjectE.read.people.map((p) => p.confidence ?? 1)),
      quote: { label: "Registration paper (town not shown)", text: subjectE.read.people.map((p) => `${p.role === "owner" ? "CURRENT OWNER" : p.role.toUpperCase()}`.padEnd(ROLE_COLUMN) + p.name.toUpperCase()).join("\n") },
      answers: [{ id: "link", label: "Link", primary: true }, { id: "skip", label: "Skip" }],
    });
    links.push({ strong: keyPerson.name, rest: keyPerson.paperRoles.map((r) => r.replace("current ", "")).join(", ") });
  }
  const newPeople = [...people.values()].filter((p) => p !== keyPerson && !known(p.name));
  if (newPeople.length) creates.push({ strong: listNames(newPeople.map((p) => p.name)), rest: "people" });
  for (const p of [...people.values()].filter((x) => places(x) > 1)) duplicates.push({ strong: `${p.name} in ${places(p)} places`, rest: "one person" });
  return { people, known, newPeople };
}
