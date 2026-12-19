// Messages W19: rich text marks, the translate reply reader, and no message text written to any log.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pieces, hasMarks } from "../../src/features/messages/domain/rich-text.ts";
import { parseTranslation, parseLanguages, languageName } from "../../src/features/messages/domain/translation.ts";

const SRC = new URL("../../src/", import.meta.url).pathname;

test("rich text: bold, italic, strike and code; plain text untouched; no HTML", () => {
  assert.deepEqual(pieces("Load *two* bales and _one_ ~sack~ `#4`"), [
    { kind: "text", text: "Load " }, { kind: "bold", text: "two" }, { kind: "text", text: " bales and " },
    { kind: "italic", text: "one" }, { kind: "text", text: " " }, { kind: "strike", text: "sack" }, { kind: "text", text: " " },
    { kind: "code", text: "#4" },
  ]);
  assert.equal(hasMarks("5 * 3 = 15"), false);
  assert.deepEqual(pieces("<b>hi</b>"), [{ kind: "text", text: "<b>hi</b>" }]);
});

test("translate reply: keeps only the ids asked for; anything else is not a translation", () => {
  const m = parseTranslation({ items: [{ id: "a", text: "Hola" }, { id: "x", text: "extra" }, { id: "b" }] }, ["a", "b"]);
  assert.deepEqual([...m], [["a", "Hola"]]);
  assert.equal(parseTranslation({ nope: 1 }, ["a"]), null);
  assert.deepEqual(parseLanguages("en, es,bad code,pt-BR"), ["en", "es", "pt-BR"]);
  assert.equal(languageName("es"), "Spanish");
});

test("no message text is logged: translate code never logs and goes through the connector (counts only)", () => {
  for (const f of ["features/messages/services/translate-messages.ts", "features/messages/services/conversation-translations.ts"]) {
    const src = readFileSync(SRC + f, "utf8").replace(/^\s*\/\/.*$/gm, "");
    assert.ok(!/console\.|recordUsage|ai_usage|insert\(/.test(src), `${f} writes or logs text`);
  }
  const extract = readFileSync(SRC + "core/ai/extract-json.ts", "utf8");
  assert.ok(/recordUsage\(\{[^}]*inChars[^}]*\}/.test(extract) && !/recordUsage\([^)]*prompt/.test(extract), "connector logs text");
});
