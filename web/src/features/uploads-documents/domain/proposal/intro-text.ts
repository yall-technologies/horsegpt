import { v } from "../extract-core-shared.ts";
import type { Scene } from "./scene.ts";

// The opening line of the review: what each file is and whose it is.
export function introText(s: Scene): string {
  const { extractions, pron, report, reportIsDam } = s;
  const docWords = extractions.map((e) => {
    const t = e.read.document_kind === "registration_paper" ? `${/AQHA/i.test(e.read.document_title) ? "an AQHA " : "a "}registration paper` : e.read.document_kind === "earnings_report" ? `the ${/equi-?stat/i.test(e.read.document_title) ? "Equistat" : "earnings"} record` : `a ${e.read.document_title}`;
    return { e, t };
  });
  const intro = docWords.map(({ e, t }, i) => {
    const who = v(e.read.horse.name);
    const lead = extractions.length > 1 ? `The ${e.file.kind === "photo" ? "photo" : e.file.kind === "pdf" ? "PDF" : "file"} is` : "This is";
    const rel = e === report && reportIsDam ? `, ${pron === "she" ? "her" : "his"} dam` : "";
    return `${i === 0 || extractions.length > 1 ? lead : ""} **${t} for ${who ?? "an unnamed horse"}**${rel}.`;
  }).join(" ") + (report && reportIsDam ? " I'll give each one its own page and link them." : "");

  return intro;
}
