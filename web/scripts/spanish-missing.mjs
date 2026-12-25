// Finds English words on screens that have no Spanish. Reads the code, so a line is caught before anyone opens the screen.
// Usage: node scripts/spanish-missing.mjs   (prints each missing line with one place it stands)
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { phraseBook, spanishPhrase } from "../src/core/i18n/es-phrases.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const PLACES = ["app", "src", "components"];
// Admin screens stay English on purpose, legal papers wait for the attorney, and the logs and AI prompts are never shown.
const ENGLISH_ON_PURPOSE = [/\/admin/, /\(studio\)/, /legal/, /core\/i18n\//];
const SPOKEN = new Set(["label", "aria-label", "placeholder", "title", "alt", "sub", "body", "hint", "help", "description"]);
// Where a line stands decides which patterns may match it (dom-translate.tsx does the same): text, heading or link, button.
const PLACE = { text: 0, label: 1, button: 2 };
const PLACE_OF = { button: PLACE.button, h1: PLACE.label, h2: PLACE.label, h3: PLACE.label, h4: PLACE.label, a: PLACE.label, label: PLACE.label, summary: PLACE.label };

const load = (name) => JSON.parse(readFileSync(join(ROOT, "src/core/i18n", name), "utf8"));
const lines = load("es-ui.json");
const book = phraseBook(load("es-phrases.json"));

function files(dir) {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((f) => {
    const path = join(dir, f.name);
    if (f.isDirectory()) return files(path);
    return f.name.endsWith(".tsx") && !ENGLISH_ON_PURPOSE.some((re) => re.test(path)) ? [path] : [];
  });
}

/** Words a person reads: two or more letters in a row, and not an address, a code or a name in capitals. */
const readable = (s) => /\p{L}{2,}/u.test(s) && !/^(https?:|\/|#|@|[\w.-]+@|[A-Z0-9 .,+/-]+$|[\w-]+\.\w+$)/.test(s);
// Product and company names read the same in both languages.
const NAMES = /^(\p{Lu}\p{Ll}+){2,}( LLC)?$|^(HorseGPT|Yall Technologies LLC|Yalls Cash|Yalls Pay|Facebook|Apple|Android|Google Calendar|English|Español|Second Checker)$/u;
const tidy = (s) => s.replace(/\s+/g, " ").trim();
const known = (s, place) => NAMES.test(s) || Object.hasOwn(lines, s) || spanishPhrase(s, book, place) !== null;

/** The fixed words one file puts on screen: text between tags, and the labels read aloud or shown in a box. */
export function wordsIn(path, text) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out = [];
  const place = (node) => { // a tag of our own may draw a button, so it gets the widest match
    for (let up = node.parent; up; up = up.parent)
      if (ts.isJsxElement(up)) {
        const tag = up.openingElement.tagName.getText();
        if (tag in PLACE_OF || /^[A-Z]/.test(tag)) return PLACE_OF[tag] ?? PLACE.button;
      }
    return PLACE.text;
  };
  const add = (node, words, at = place(node)) => {
    const said = tidy(decode(words));
    if (readable(said)) out.push({ said, place: at, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 });
  };
  const leaves = (e) => { // a line, or either side of a choice
    if (ts.isStringLiteralLike(e)) add(e, e.text);
    else if (ts.isConditionalExpression(e)) { leaves(e.whenTrue); leaves(e.whenFalse); }
    else if (ts.isParenthesizedExpression(e)) leaves(e.expression);
  };
  const visit = (node) => {
    if (ts.isJsxElement(node) && node.openingElement.attributes.properties.some((a) => a.name?.getText() === "data-no-translate")) return;
    if (ts.isJsxText(node)) add(node, node.text);
    else if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) leaves(node.expression);
    else if (ts.isJsxAttribute(node) && SPOKEN.has(node.name.getText()) && node.initializer)
      leaves(ts.isJsxExpression(node.initializer) ? node.initializer.expression ?? node.initializer : node.initializer);
    else if (ts.isPropertyAssignment(node) && SPOKEN.has(node.name.getText())) leaves(node.initializer); // lists of tabs, tiles and options
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

const NAMED = { amp: "&", apos: "'", quot: '"', nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", middot: "·", hellip: "…", mdash: "—", ndash: "–", lt: "<", gt: ">" };
const decode = (s) => s.replace(/&(\w+);/g, (all, name) => NAMED[name] ?? all);

/** { "English line": "file:line" } for every line with no Spanish. */
export function missingSpanish() {
  const missing = new Map();
  let read = 0;
  for (const path of PLACES.flatMap(files))
    for (const { said, place, line } of wordsIn(path, readFileSync(join(ROOT, path), "utf8"))) {
      read++;
      if (!known(said, place) && !missing.has(said)) missing.set(said, `${path}:${line}`);
    }
  return { read, missing };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const { read, missing } = missingSpanish();
  for (const [said, place] of missing) console.log(`${place}\t${said}`);
  console.log(`${read} lines read, ${missing.size} with no Spanish`);
}
