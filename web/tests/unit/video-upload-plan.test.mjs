import test from "node:test";
import assert from "node:assert/strict";
import { BACKOFF_MS, CHUNK_BYTES, NoSignal, isNoSignal, planChunks, sendsInPieces, tusMetadata, waitedTooLong, worthRetrying } from "../../src/features/video-ai/domain/upload-plan.ts";

test("pieces are exactly 6 MB, the last one holds the rest, and nothing is skipped", () => {
  assert.equal(CHUNK_BYTES, 6 * 1024 * 1024);
  const size = 2 * CHUNK_BYTES + 5;
  assert.deepEqual(planChunks(size), [{ from: 0, to: CHUNK_BYTES }, { from: CHUNK_BYTES, to: 2 * CHUNK_BYTES }, { from: 2 * CHUNK_BYTES, to: size }]);
  assert.deepEqual(planChunks(CHUNK_BYTES), [{ from: 0, to: CHUNK_BYTES }]);
  assert.deepEqual(planChunks(0), []);
});
test("sending goes on from where the server got to", () => {
  assert.deepEqual(planChunks(CHUNK_BYTES + 10, CHUNK_BYTES), [{ from: CHUNK_BYTES, to: CHUNK_BYTES + 10 }]);
  assert.deepEqual(planChunks(10, 10), []);
});
test("only a video over one piece is sent in pieces", () => {
  assert.equal(sendsInPieces(CHUNK_BYTES), false);
  assert.equal(sendsInPieces(CHUNK_BYTES + 1), true);
});
test("the waits after a dropped signal", () => assert.deepEqual([...BACKOFF_MS], [1000, 3000, 8000, 20000]));
test("a bad line is tried again, a refusal is not", () => {
  for (const s of [0, 408, 409, 500, 503]) assert.equal(worthRetrying(s), true, String(s));
  for (const s of [400, 403, 404, 413]) assert.equal(worthRetrying(s), false, String(s));
});
test("only a lost signal keeps a run waiting", () => {
  assert.equal(isNoSignal(new NoSignal(), true), true);
  assert.equal(isNoSignal(new Error("refused"), false), true);
  assert.equal(isNoSignal(new Error("refused"), true), false);
});
test("the upload details are written in base64", () => {
  assert.equal(tusMetadata({ bucketName: "records", contentType: "video/mp4" }), "bucketName cmVjb3Jkcw==,contentType dmlkZW8vbXA0");
});
test("a waiting run is asked about after its hours", () => {
  const hour = 3_600_000;
  assert.equal(waitedTooLong(0, 72, 72 * hour), false);
  assert.equal(waitedTooLong(0, 72, 72 * hour + 1), true);
});
