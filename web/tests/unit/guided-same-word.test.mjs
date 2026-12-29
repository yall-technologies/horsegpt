// Two words count as one only by a real ending or a known family, never because they start alike.
import test from "node:test";
import assert from "node:assert/strict";
import { sameWord } from "../../src/features/chat-ai/domain/guided/cards/same-word.ts";

test("real endings and families are the same word", () => {
  for (const [a, b] of [["stitches", "stitched"], ["stitch", "stitches"], ["bearing", "bearings"], ["choking", "choke"], ["dropped", "drop"], ["sadie's", "sadie"], ["insured", "insurance"], ["lame", "lameness"], ["injuries", "injury"], ["conditioning", "conditioned"]])
    assert.ok(sameWord(a, b) && sameWord(b, a), `${a} / ${b}`);
});
test("words that only start alike are not", () => {
  for (const [a, b] of [["stall", "stallion"], ["start", "starter"], ["trail", "trailer"], ["track", "tractor"], ["panel", "panacur"], ["count", "county"], ["grass", "gras"], ["cross", "crossing-guard"], ["paint", "pain"], ["farm", "farmer"]])
    assert.ok(!sameWord(a, b) && !sameWord(b, a), `${a} / ${b}`);
});
