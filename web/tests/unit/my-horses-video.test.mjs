// A horse video's details: only a file in the member's own folder, a real day, and words for what it shows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readVideo } from "../../src/features/my-horses/domain/horse-video.ts";

const ME = "11111111-1111-4111-8111-111111111111";
const FILE = "22222222-2222-4222-8222-222222222222";
const read = (over = {}) => { const f = new FormData(); for (const [k, v] of Object.entries({ path: `${ME}/video/${FILE}.mp4`, what: " Finals   run ", day: "2026-05-01", ...over })) f.append(k, v); return readVideo(f, "2026-05-02", ME); };

test("a good video keeps its details and the result it shows", () => {
  assert.deepEqual(read({ result: FILE }).values, { day: "2026-05-01", what: "Finals run", path: `${ME}/video/${FILE}.mp4`, result: FILE, link: null });
  assert.equal(read({ result: "nope" }).values.result, null);
});

test("someone else's file, a missing name and a day ahead are refused", () => {
  for (const path of ["", `${FILE}/video/${FILE}.mp4`, `${ME}/video/${FILE}.exe`, `${ME}/video/../${FILE}.mp4`, `${ME}/other/${FILE}.mp4`]) assert.match(read({ path }).message, /didn't upload/);
  assert.match(read({ what: " " }).message, /what the video shows/);
  assert.match(read({ day: "2026-05-03" }).message, /future/);
});
