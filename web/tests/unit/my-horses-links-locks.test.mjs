import test from "node:test";
import assert from "node:assert/strict";
import { readVideo, videoPage } from "../../src/features/my-horses/domain/horse-video.ts";
import { lockClaims, lockedWords, unlocked } from "../../src/features/my-horses/domain/lock-words.ts";
import { cardCode } from "../../src/features/my-horses/domain/card-code.ts";
import { CLAIM_FIELDS } from "../../lib/community-core.ts";

const ME = "00000000-0000-4000-8000-000000000001";
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries({ day: "2026-01-02", what: "Sample run", ...o })) f.set(k, v); return f; };
const read = (o) => readVideo(form(o), "2026-01-03", ME);

test("a video is a file of my own or a YouTube or Vimeo link", () => {
  assert.deepEqual(read({ link: "https://youtu.be/abcdefghijk" }).values.link, { provider: "youtube", key: "abcdefghijk" });
  assert.equal(read({ link: "https://vimeo.com/123456789" }).values.link.provider, "vimeo");
  for (const link of ["https://example.com/v", "youtu.be/abcdefghijk", "javascript:alert(1)"]) assert.match(read({ link }).message, /YouTube or Vimeo/);
  assert.equal(read({ path: `${ME}/video/${ME}.mp4` }).ok, true);
  assert.equal(read({ path: `someone/video/${ME}.mp4` }).ok, false);
  assert.match(read({ link: "https://youtu.be/abcdefghijk", what: " " }).message, /what the video shows/);
});
test("each video opens where it plays", () => {
  assert.equal(videoPage({ id: "x", link: null }), "/video/x");
  assert.equal(videoPage({ id: "x", link: { provider: "youtube", key: "abcdefghijk" } }), "https://www.youtube.com/watch?v=abcdefghijk");
});
test("locked boxes are left out of a save, and each has a claim that puts it right", () => {
  assert.deepEqual(unlocked({ sire: "A", dam: "B" }, ["sire"]), { dam: "B" });
  assert.deepEqual(lockClaims(["foal_year", "foaled_on", "sire"]), ["foaled", "sire"]);
  const all = lockClaims(["name", "foal_year", "breed", "color", "sex", "sire", "dam", "registry_ref"]);
  assert.equal(all.length, 8);
  for (const c of all) assert.ok(CLAIM_FIELDS.some((f) => f.key === c), c);
  assert.match(lockedWords("HG_LOCKED: foal_year is locked"), /^The foaling date is locked/);
  assert.equal(lockedWords("something else"), null);
});
test("the website code can't be broken out of", () => {
  assert.equal(cardCode("https://x.test/card/a", `"><script>`), `<a href="https://x.test/card/a"><img src="https://x.test/card/a/picture" alt="&quot;&gt;&lt;script&gt;" width="600" height="315"></a>`);
});
