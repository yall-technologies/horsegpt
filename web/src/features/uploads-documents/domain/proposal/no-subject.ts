import type { Extraction, HorseRecordData, Proposal } from "../extract-core-shared.ts";
import { plural, listNames } from "./words.ts";
import type { Tally } from "./tally.ts";

// No horse's name on any file: keep every file, say which couldn't be read, and ask which horse they're for.
export function noSubjectProposal(extractions: Extraction[], files: Extraction["file"][], t: Tally): Proposal {
  const { steps, creates, links, duplicates, conflicts } = t;
  const empty: HorseRecordData = { name: "", sex: null, sources: [], facts: [], pedigree: [], pedigreeSource: null, conflictsNote: null, people: [], results: [], earnings: null, laterResults: [], question: null, offspring: [], media: [], summary: null };
    const media = extractions.every((e) => e.file.kind === "video" || e.file.kind === "photo");
    // Count every file kept, read or not, and name any the reader couldn't open, so "saved 1" never hides the other two.
    const n = extractions.length;
    const saved = n === 1 ? "I saved the file" : `I saved all ${plural(n, "file")}`;
    const isEmpty = (e: Extraction) => !e.read.readable && e.read.document_title === "Empty PDF"; // see emptyPdfRead
    const unreadable = extractions.filter((e) => !e.read.readable && !isEmpty(e)).map((e) => e.file.name);
    const emptyOnes = extractions.filter(isEmpty).map((e) => e.file.name);
    const notRead = (unreadable.length ? ` I couldn't read ${unreadable.join(", ")} yet, so ${unreadable.length === 1 ? "it's" : "they're"} kept without details.` : "")
      + (emptyOnes.length ? ` ${listNames(emptyOnes)} ${emptyOnes.length === 1 ? "looks" : "look"} empty (no words or pictures), so check ${emptyOnes.length === 1 ? "it's" : "they're"} the right file.` : "");
    return { version: 1, subject: "",
      intro: media ? `${saved}.${notRead} Tell me which horse ${n === 1 ? "it's" : "they're"} for, and the event or rider if there is one, and I'll tag them.`
        : `${saved}, but I couldn't find a horse's name on ${n === 1 ? "it" : "them"}.${notRead} Which horse ${n === 1 ? "is it" : "are they"} for? Type the name below.`,
      checked: "Read the files", files, steps, adds: { creates, links, duplicates, files: [] }, counts: { creates: 0, links: 0, duplicates: 0 },
      conflicts, pending: null, draft: empty, reportResults: [], possible: {} };
}
