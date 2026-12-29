// Joins the Spanish words of two branches by key, after git stopped on es-ui.json. Both branches add at the bottom, so
// git sees a clash where there is none. A word that both sides changed in different ways is a real clash: nothing is
// written, and it is named. Usage, in the middle of the merge: node web/scripts/join-words.mjs
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const WORDS = "web/src/core/i18n/es-ui.json";
const MOST = 64 * 1024 * 1024;

/** One key a line, so a change shows as the lines it touches. */
export const written = (words) => `${JSON.stringify(words, null, 1)}\n`;

/** Ours in its own order, then what only theirs added. Throws when both sides changed one word differently. */
export function joinWords(base, ours, theirs) {
  const [b, o, t] = [base, ours, theirs].map((side) => new Map(Object.entries(side)));
  const out = [], clashes = [];
  for (const key of new Set([...o.keys(), ...t.keys()])) {
    const [was, mine, other] = [b.get(key), o.get(key), t.get(key)];
    if (mine !== other && mine !== was && other !== was) clashes.push(key);
    const kept = mine === was ? other : mine;
    if (kept !== undefined) out.push([key, kept]);
  }
  if (clashes.length) throw new Error(`both sides changed these words differently:\n${clashes.join("\n")}`);
  return Object.fromEntries(out);
}

function main() {
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: MOST });
  if (!git("ls-files", "-u", "--", WORDS)) throw new Error(`git has not stopped on ${WORDS}; there is nothing to join`);
  const [base, ours, theirs] = [1, 2, 3].map((side) => JSON.parse(git("show", `:${side}:${WORDS}`)));
  const words = joinWords(base, ours, theirs);
  writeFileSync(join(root, WORDS), written(words));
  git("add", "--", WORDS);
  console.log(`joined ${WORDS} by key: ${Object.keys(words).length} words`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
