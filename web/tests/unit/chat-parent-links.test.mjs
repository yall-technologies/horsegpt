// A parent or foal is only shown by a sentence about that horse, not by a word like "dam" that stands near its name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unprovenParents } from "../../src/core/ai/review-reply.ts";
import { parentLines } from "../../src/features/chat-ai/domain/parents.ts";
import { RULES } from "./chat-check-rules.mjs";

/** Is the statement in doubt, with the words the AI copied for it (null: none) and this page? */
const doubted = (said, words, text, asked) => unprovenParents([{ said, words }], JSON.stringify({ text }), asked, RULES).length > 0;

test("a quotation that runs into the next sentence shows no foal of the horse named there", () => {
  const page = "SAMPLE KESTREL ran in 2016. She is the dam of SAMPLE FOX. SAMPLE ECHO won at Tulsa.", asked = "What foals does Sample Kestrel have?";
  for (const words of ["She is the dam of ... SAMPLE ECHO", "She is the dam of … SAMPLE ECHO won", "She is the dam of SAMPLE FOX. SAMPLE ECHO won", "She is the dam of", null])
    assert.ok(doubted("Sample Kestrel is the dam of Sample Echo", words, page, asked), String(words));
  for (const words of ["She is the dam of SAMPLE FOX", "SAMPLE KESTREL ... the dam of SAMPLE FOX", null])
    assert.ok(!doubted("Sample Kestrel is the dam of Sample Fox", words, page, asked), String(words));
});

test("the parent of a parent is not the horse's own parent", () => {
  const asked = "Who is the sire of Sample Echo?", quotes = (page) => [page, page.slice(page.indexOf("SAMPLE HAWK")), "SAMPLE ECHO is by ... SAMPLE KITE", null];
  for (const page of ["SAMPLE ECHO is by SAMPLE HAWK, out of a mare by SAMPLE KITE.", "SAMPLE ECHO is by SAMPLE HAWK, out of SAMPLE LADY, by SAMPLE KITE.", "SAMPLE ECHO is by SAMPLE HAWK, a son of SAMPLE KITE.", "SAMPLE ECHO is by SAMPLE HAWK and out of a daughter of the great SAMPLE KITE."])
    for (const words of quotes(page)) {
      for (const said of ["Sample Echo is by Sample Kite", "Sire: Sample Kite", "Sample Kite is the sire of Sample Echo"]) assert.ok(doubted(said, words, page, asked), `${said} | ${words} | ${page}`);
      if (words !== quotes(page)[2]) assert.ok(!doubted("Sire: Sample Hawk", words, page, asked), `${words} | ${page}`);
    }
});

test("a true parent still stands, however the page says it", () => {
  const asked = "Tell me about Sample Echo's parents";
  for (const [said, page] of [
    ["Sample Echo is by Sample Kite", "SAMPLE ECHO, owned by SAMPLE RANCH, is by SAMPLE KITE."],
    ["Sample Echo is by Sample Kite", "SAMPLE ECHO is out of SAMPLE LADY and by SAMPLE KITE."],
    ["Sample Echo is by Sample Kite", "SAMPLE FOX is by SAMPLE HAWK, SAMPLE ECHO is by SAMPLE KITE."],
    ["Sire: Sample Kite", "SAMPLE ECHO. Sire: SAMPLE KITE. Dam: SAMPLE LADY."],
    ["Sire: Mr. Sample Kite", "SAMPLE ECHO is sired by MR. SAMPLE KITE."],
    ["Dam: Sample Lady", "SAMPLE ECHO is by SAMPLE KITE out of SAMPLE LADY."],
    ["Sample Lady is by Sample Kite", "SAMPLE ECHO is by SAMPLE HAWK, out of SAMPLE LADY, by SAMPLE KITE."],
  ]) for (const words of [page, null]) assert.ok(!doubted(said, words, page, asked), `${said} | ${words}`);
});

test("a grandparent said as one stands", () => {
  const page = "SAMPLE ECHO is by SAMPLE HAWK, out of a mare by SAMPLE KITE.", asked = "How is Sample Echo bred?";
  for (const said of ["Sample Echo is by Sample Hawk, out of a mare by Sample Kite", "Sample Echo's dam is by Sample Kite", "Sample Kite is the sire of Sample Echo's dam", "The sire of the dam is Sample Kite"])
    for (const words of [page, null]) assert.ok(!doubted(said, words, page, asked), `${said} | ${words}`);
});

test("a statement that only says \"by\" is checked, and \"by\" about people is not a parent", () => {
  assert.ok(doubted("Sample Echo is by Sample Chant", null, "SAMPLE ECHO is by SAMPLE HAWK.", "How is Sample Echo bred?"));
  assert.ok(!doubted("Sample Echo is owned by Sample Ranch", null, "", "Who owns Sample Echo?"));
});

test("a quotation may not skip a parent word or a word like \"not\"", () => {
  const asked = "What foals does Sample Kestrel have?", said = "Sample Kestrel is the dam of Sample Echo", quote = "SAMPLE KESTREL is the dam of ... SAMPLE ECHO";
  for (const page of ["SAMPLE KESTREL is the dam of SAMPLE FOX, not SAMPLE ECHO.", "SAMPLE KESTREL is the dam of SAMPLE FOX, never of SAMPLE ECHO.", "SAMPLE KESTREL is the dam of SAMPLE FOX, by SAMPLE ECHO.", "SAMPLE KESTREL is the dam of SAMPLE FOX. SAMPLE ECHO won."])
    for (const words of [quote, page, null]) assert.ok(doubted(said, words, page, asked), `${words} | ${page}`);
  for (const page of ["SAMPLE KESTREL is not the dam of SAMPLE ECHO.", "SAMPLE KESTREL isn't the dam of SAMPLE ECHO."]) for (const words of [page, null]) assert.ok(doubted(said, words, page, asked), page);
  const list = "SAMPLE KESTREL is the dam of SAMPLE FOX, SAMPLE BIRD (No. 4 in the world) and SAMPLE ECHO.", plain = "SAMPLE KESTREL is the dam of SAMPLE FOX, SAMPLE BIRD and SAMPLE ECHO.";
  for (const words of [quote, plain, null]) assert.ok(!doubted(said, words, plain, asked), String(words));
  assert.ok(!doubted(said, list, list, asked));
});

test("a sire is not a dam, and a foal is not its own parent", () => {
  const page = "SAMPLE ECHO: sire SAMPLE KITE, dam SAMPLE LADY.", asked = "Who are Sample Echo's parents?";
  for (const [said, words] of [["Sire: Sample Lady", page], ["Sample Echo is by Sample Lady", null], ["Dam: Sample Kite", page], ["Sample Echo is out of Sample Kite", null]]) assert.ok(doubted(said, words, page, asked), said);
  for (const said of ["Sire: Sample Kite", "Dam: Sample Lady", "Sample Lady is the dam of Sample Echo"]) for (const words of [page, null]) assert.ok(!doubted(said, words, page, asked), said);
  for (const words of ["SAMPLE KITE is by SAMPLE ECHO", null]) assert.ok(doubted("Sample Echo is by Sample Kite", words, "SAMPLE KITE is by SAMPLE ECHO.", asked), String(words));
  assert.ok(!doubted("Sample Echo is by Sample Kite", null, "SAMPLE ECHO has not raced and is by SAMPLE KITE.", asked));
});

test("a question that names both horses proves nothing by itself", () => {
  const asked = "Is Sample Wren the dam of Sample Echo?", said = "Sample Wren is the dam of Sample Echo";
  for (const words of ["SAMPLE WREN is the dam of SAMPLE ECHO", null]) {
    assert.ok(doubted(said, words, "SAMPLE WREN won at Tulsa. SAMPLE ECHO is out of SAMPLE LADY.", asked), String(words));
    assert.ok(!doubted(said, words, "SAMPLE WREN is the dam of SAMPLE ECHO.", asked), String(words));
  }
  assert.ok(!doubted("Sample Wren is not the dam of Sample Echo", null, "SAMPLE ECHO is out of SAMPLE LADY.", asked));
});

const SIRE = "Who is the sire of Sample Echo?";

test("a grandsire is not the sire, however the page writes it", () => {
  const start = "SAMPLE ECHO is by SAMPLE HAWK.";
  const pages = [
    `${start} The dam's sire is SAMPLE KITE.`, `${start} The dam’s sire is SAMPLE KITE.`, `${start} Dam's sire: SAMPLE KITE`, `${start} Sire of sire: SAMPLE KITE`, `${start} Sire of dam: SAMPLE KITE`, `${start} Sire of the dam: SAMPLE KITE`,
    `${start} Sire's sire: SAMPLE KITE`, `${start} Dam sire: SAMPLE KITE`, `${start} Damsire: SAMPLE KITE`, `${start} Broodmare sire: SAMPLE KITE`, `${start} Maternal grandsire: SAMPLE KITE`, `${start} His dam's sire is the great SAMPLE KITE.`,
    `${start} SAMPLE KITE is the dam's sire.`, `${start} SAMPLE KITE is the sire of the dam.`, `${start} SAMPLE KITE is his maternal grandsire.`, `${start} SAMPLE KITE is the sire of Sample Echo's dam.`, `${start} The sire of Sample Echo's dam is SAMPLE KITE.`,
    "SAMPLE ECHO, by SAMPLE HAWK, damsire SAMPLE KITE.", "SAMPLE ECHO, sire SAMPLE HAWK, dam's sire SAMPLE KITE.", `${start} Dams sire: SAMPLE KITE`,
    `${start} SAMPLE KITE, his dam's sire, won.`, `${start} SAMPLE KITE, sire of his dam, won.`, `${start} SAMPLE KITE - dam's sire.`,
  ];
  for (const page of pages) for (const said of ["Sire: Sample Kite", "Sample Echo is by Sample Kite", "Sample Kite is the sire of Sample Echo"]) {
    for (const words of [null, page, page.slice(page.indexOf(".") + 1).trim() || page]) assert.ok(doubted(said, words, page, SIRE), `${said} | ${words} | ${page}`);
    assert.ok(!doubted("Sire: Sample Hawk", null, page, SIRE), page);
  }
  const record = (row) => (said) => unprovenParents([{ said, words: null }], JSON.stringify(row), SIRE, RULES).length > 0;
  for (const row of [{ name: "SAMPLE ECHO", sire: "SAMPLE HAWK", dam: "SAMPLE LADY", dam_sire: "SAMPLE KITE" }, { name: "SAMPLE ECHO", sire: "SAMPLE HAWK", dam: "SAMPLE LADY", sires_sire: "SAMPLE KITE" }, { dam_sire: "SAMPLE KITE", name: "SAMPLE ECHO", sire: "SAMPLE HAWK", dam: "SAMPLE LADY" }]) {
    assert.ok(record(row)("Sire: Sample Kite"), JSON.stringify(row));
    assert.ok(!record(row)("Sire: Sample Hawk") && !record(row)("Dam: Sample Lady"), JSON.stringify(row));
  }
  const second = `${start} Dam: SAMPLE LADY. 2nd dam: SAMPLE ROSE.`;
  assert.ok(doubted("Dam: Sample Rose", null, second, SIRE) && !doubted("Dam: Sample Lady", null, second, SIRE));
});

test("a plain list of parents still passes, and so does a true line about the grandsire", () => {
  for (const page of ["SAMPLE ECHO. Sire: SAMPLE HAWK. Dam: SAMPLE LADY.", "SAMPLE ECHO | Sire: SAMPLE HAWK | Dam: SAMPLE LADY", "SAMPLE ECHO is by the grand champion SAMPLE HAWK, out of the broodmare SAMPLE LADY."])
    for (const said of ["Sire: Sample Hawk", "Dam: Sample Lady"]) assert.ok(!doubted(said, null, page, SIRE), `${said} | ${page}`);
  assert.ok(!doubted("Dam's sire: Sample Kite", null, "SAMPLE ECHO is by SAMPLE HAWK. Dam's sire: SAMPLE KITE.", SIRE));
});

test("a pedigree in brackets shows the sire and the dam, each in its own place", () => {
  for (const page of ["SAMPLE ECHO (SAMPLE HAWK x SAMPLE LADY)", "Won by SAMPLE ECHO (Sample Hawk X Sample Lady, by Sample Kite).", "SAMPLE ECHO (SAMPLE HAWK × SAMPLE LADY × SAMPLE KITE) sold."]) {
    for (const said of ["Sire: Sample Hawk", "Dam: Sample Lady", "Sample Echo is by Sample Hawk", "Sample Echo is by Sample Hawk, out of Sample Lady", "Sample Lady is the dam of Sample Echo"])
      for (const words of [null, page]) assert.ok(!doubted(said, words, page, SIRE), `${said} | ${page}`);
    for (const said of ["Sire: Sample Lady", "Dam: Sample Hawk", "Sire: Sample Kite", "Dam: Sample Kite", "Sample Echo is the sire of Sample Hawk", "Sample Hawk is by Sample Echo", "Sample Hawk is a son of Sample Echo, his sire", "The sire of Sample Hawk is Sample Echo", "Sample Echo is the dam of Sample Lady"]) assert.ok(doubted(said, null, page, SIRE), `${said} | ${page}`);
  }
  assert.ok(doubted("Sire: Sample Hawk", null, "SAMPLE FOX (SAMPLE HAWK x SAMPLE LADY) beat SAMPLE ECHO.", SIRE));
});

test("the parent of a horse it beat is not its own", () => {
  for (const page of ["SAMPLE ECHO beat a colt by SAMPLE KITE.", "SAMPLE ECHO beat the big bay colt by SAMPLE KITE.", "SAMPLE ECHO lost to a daughter of SAMPLE KITE.", "SAMPLE ECHO beat two colts by SAMPLE KITE.", "SAMPLE ECHO beat a colt sired by SAMPLE KITE."])
    for (const words of [null, page]) assert.ok(doubted("Sire: Sample Kite", words, page, SIRE), page);
  assert.ok(doubted("Dam: Sample Lady", null, "SAMPLE ECHO beat a colt out of SAMPLE LADY.", SIRE));
  for (const page of ["SAMPLE ECHO is a colt by SAMPLE KITE.", "SAMPLE ECHO, a 2015 bay colt by SAMPLE KITE.", "SAMPLE ECHO, 2015, a colt by SAMPLE KITE."])
    for (const words of [null, page]) assert.ok(!doubted("Sample Echo is by Sample Kite", words, page, SIRE), page);
  const son = "SAMPLE ECHO is a son of SAMPLE KITE.";
  assert.ok(!doubted("Sample Echo is by Sample Kite", son, son, SIRE));
});

test("our own pedigree lookup shows each horse its own parents, and nobody a grandparent", () => {
  const all = [["S", "SAMPLE HAWK"], ["D", "SAMPLE LADY"], ["SS", "SAMPLE KITE"], ["SD", "SAMPLE ROSE"], ["DS", "SAMPLE JET"], ["DD", "SAMPLE FERN"]].map(([path, ancestor_name]) => ({ path, ancestor_name }));
  const relation = { S: "Sire", D: "Dam", SS: "Sire's sire", SD: "Sire's dam", DS: "Dam's sire", DD: "Dam's dam" };
  const doubt = (said, rows, words = null) => unprovenParents([{ said, words }], JSON.stringify({ parents: parentLines("SAMPLE ECHO", rows), ancestors: rows.map((r) => ({ relation: relation[r.path], ...r })) }), SIRE, RULES).length > 0;
  const plainRows = (rows) => (said) => unprovenParents([{ said, words: null }], JSON.stringify({ horse: "SAMPLE ECHO", ancestors: rows.map((r) => ({ place: relation[r.path], name: r.ancestor_name })) }), SIRE, RULES).length > 0;
  for (const said of ["Sire: Sample Hawk", "Dam: Sample Lady", "Sample Echo is by Sample Hawk", "Sample Echo is by Sample Hawk, out of Sample Lady", "Sample Hawk is by Sample Kite", "Sample Lady is out of Sample Fern"]) assert.ok(!doubt(said, all), said);
  for (const said of ["Sire: Sample Kite", "Sire: Sample Jet", "Dam: Sample Rose", "Dam: Sample Fern", "Sample Echo is by Sample Kite", "Sample Kite is the sire of Sample Echo", "Sire: Sample Lady"])
    for (const words of [null, "SAMPLE HAWK: sire SAMPLE KITE, dam SAMPLE ROSE", "SAMPLE LADY: sire SAMPLE JET, dam SAMPLE FERN"]) assert.ok(doubt(said, all, words), `${said} | ${words}`);
  for (const said of ["Sire: Sample Kite", "Sire: Sample Jet", "Dam: Sample Fern"]) assert.ok(plainRows(all)(said), said);
  for (const said of ["Sire: Sample Hawk", "Dam: Sample Lady"]) assert.ok(!plainRows(all)(said), said);
  const noDam = all.filter((r) => !r.path.startsWith("D"));
  assert.ok(!doubt("Sire: Sample Hawk", noDam) && doubt("Dam: Sample Rose", noDam) && doubt("Sire: Sample Kite", noDam));
  const both = { page: "SAMPLE FOX is by SAMPLE KITE.", parents: parentLines("SAMPLE ECHO", all) };
  assert.ok(unprovenParents([{ said: "Sample Fox is by Sample Kite", words: null }], JSON.stringify(both), "Who is Sample Fox by?", RULES).length === 0);
});
