import type { Answer, Paper, Question } from "./program";
import { isPart } from "./application";
// An admin edits a program's questions and papers as lines of words:  key | words | yes | why     and     key | words | part
const cells = (line: string) => line.split("|").map((x) => x.trim());
const lines = (text: string) => text.split("\n").map((x) => x.trim()).filter(Boolean);
const isAnswer = (v: string | undefined): v is Answer => v === "yes" || v === "no";

/** The questions, or the number of the first line that can't be read. */
export function questionsIn(text: string): Question[] | number {
  const out: Question[] = [];
  for (const [i, line] of lines(text).entries()) {
    const [key, ask, want, why] = cells(line), said = want?.toLowerCase();
    if (!key || !ask || !why || !isAnswer(said)) return i + 1;
    out.push({ key, ask, want: said, why });
  }
  return out;
}
export function papersIn(text: string): Paper[] | number {
  const out: Paper[] = [];
  for (const [i, line] of lines(text).entries()) {
    const [key, label, part] = cells(line);
    if (!key || !label || (part && !isPart(part))) return i + 1;
    out.push(part ? { key, label, part } : { key, label });
  }
  return out;
}
export const questionLines = (list: readonly Question[]) => list.map((q) => [q.key, q.ask, q.want, q.why].join(" | ")).join("\n");
export const paperLines = (list: readonly Paper[]) => list.map((p) => [p.key, p.label, p.part].filter(Boolean).join(" | ")).join("\n");
