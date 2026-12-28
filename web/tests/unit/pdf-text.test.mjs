// The quick PDF reader and the reader behind uploads (services/pdf-text.ts, services/pdf-words.ts).
// Every PDF here is made up. The point: a line is kept whole, or the reader says it couldn't read it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { flate, headed, pdf, show, stream } from "./pdf-maker.mjs";

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (spec.startsWith(".") && !/\.[a-z]+$/.test(spec)) return next(`${spec}.ts`, ctx);
    return next(spec, ctx);
  },
});
const { pdfText } = await import("../../src/features/uploads-documents/services/pdf-text.ts");
const { pdfWords } = await import("../../src/features/uploads-documents/services/pdf-words.ts");

const oneLine = (t) => t.replace(/\s+/g, " ").trim();
const below = async (bytes) => oneLine((await pdfWords(bytes)).text).split("laboratory paper").pop().trim();
const quick = (bytes) => pdfText(bytes).text.replace(/\s+/g, " ").trim();
const hex = (s) => `<${Buffer.from(s, "latin1").toString("hex")}>`;

const WHOLE = [
  ["a result after a bracket that isn't escaped", show("(EIA test (AGID): Negative) Tj"), "EIA test (AGID): Negative"],
  ["brackets inside brackets", show("(Sample (barn (east)) result: Negative) Tj"), "Sample (barn (east)) result: Negative"],
  ["escaped brackets", show("(EIA test \\(AGID\\): Negative) Tj"), "EIA test (AGID): Negative"],
  ["a bracket in a list of pieces", show("[(Method (ELISA) ) -20 (result Negative)] TJ"), "Method (ELISA) result Negative"],
  ["a square bracket inside a piece", show("[(Sample [A] ) -20 (result Negative)] TJ"), "Sample [A] result Negative"],
  ["a line continued with a backslash", show("(Result: Neg\\\native) Tj"), "Result: Negative"],
  ["a line break inside a string", show("(Result:\nNegative) Tj"), "Result: Negative"],
  ["a whole string in hex", show(`${hex("Result: Negative")} Tj`), "Result: Negative"],
  ["a hex piece beside a plain one", show(`[(Result: ) ${hex("Negative")}] TJ`), "Result: Negative"],
  ["octal letters", show("(Result: \\116egative) Tj"), "Result: Negative"],
  ["the quote operators", `BT /F1 12 Tf 14 TL 72 720 Td (Result:) Tj (Negative) ' 0 0 (Sample) " ET`, "Result: Negative Sample"],
  ["a comment with a bracket", "BT /F1 12 Tf 72 720 Td % end )\n(Result: Negative) Tj ET", "Result: Negative"],
  ["marked content around the line", "/P << /MCID 0 >> BDC BT /F1 12 Tf 72 720 Td (Result: Negative) Tj ET EMC", "Result: Negative"],
];

for (const [name, content, line] of WHOLE) {
  test(`whole line: ${name}`, async () => {
    assert.equal(await below(pdf(headed(content))), line);
  });
}

test("a font object written ahead of the page doesn't hide the page", () => {
  const before = ["<< /Type /FontDescriptor /FontName /Sample /FontFile2 99 0 R >>"];
  assert.equal(quick(pdf([show("(Result: Negative) Tj")], { before })), "Result: Negative");
});

test("a compressed page reads the same", async () => {
  assert.equal(await below(pdf([flate(headed(show("(EIA test (AGID): Negative) Tj"))[0])])), "EIA test (AGID): Negative");
});

const BROKEN = [
  ["a closing bracket too many", show("(Result: Negative\\) earlier) pending) Tj")],
  ["a bracket never closed", show("(Result: Negative \\(pending confirmation) Tj", "(Signed (lab) Tj")],
  ["a hex string that isn't hex", show("(Result:) Tj <4eZ6> Tj")],
];

for (const [name, content] of BROKEN) {
  test(`says it couldn't read it, and gives no part: ${name}`, async () => {
    const got = await pdfWords(pdf([headed("")[0], content]));
    assert.equal(got.text, "");
    assert.equal(got.incomplete, true);
  });
}

test("says it couldn't read it when one page can't be unpacked", async () => {
  const bad = stream(Buffer.from("not packed data"), "/Filter /FlateDecode ");
  const got = await pdfWords(pdf([headed("")[0], bad]));
  assert.equal(got.text, "");
  assert.equal(got.incomplete, true);
});

test("a paper with more text than was asked for is said to be unread, not handed on in part", async () => {
  const bytes = pdf([show("(Result: Negative) Tj", "(Pending a second test) Tj")]);
  const got = await pdfWords(bytes, { enough: 1, maxChars: 30 });
  assert.equal(got.text, "");
  assert.equal(got.incomplete, true);
});

test("a page with no words is empty, not unreadable", async () => {
  const got = await pdfWords(pdf(["q Q"]));
  assert.equal(got.text, "");
  assert.equal(got.incomplete, undefined);
});
