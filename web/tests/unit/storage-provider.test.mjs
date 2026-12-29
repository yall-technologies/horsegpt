// The file interface: every rule runs against the real Supabase provider and against a pretend second service.   node --test tests/unit/storage-provider.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { isFileKey } from "../../src/core/storage/file-key.ts";
import { withFiles } from "../../src/core/storage/with-files.ts";
import { pretendService, supabaseService } from "./fixtures/file-services.mjs";

const PHOTO = new Uint8Array([1, 2, 3, 4]);
const SERVICES = { "Supabase": supabaseService, "a pretend second service": pretendService };

for (const [name, start] of Object.entries(SERVICES)) {
  const open = () => {
    const service = start();
    return { asked: service.asked, as: (who) => withFiles(service.client(who), service.provider).storage };
  };

  test(`${name}: a file goes in, comes back the same, and is saved under its own key`, async () => {
    const files = open().as("ann").from("photos");
    const up = await files.upload("ann/horses/a.jpg", new Blob([PHOTO]), { contentType: "image/jpeg", upsert: false });
    assert.equal(up.error, null);
    assert.equal(up.data.path, "ann/horses/a.jpg");
    assert.ok(isFileKey(up.data.path));
    const back = await files.download("ann/horses/a.jpg");
    assert.deepEqual(new Uint8Array(await back.data.arrayBuffer()), PHOTO);
    assert.ok((await files.upload("ann/horses/a.jpg", new Blob([PHOTO]), { upsert: false })).error, "a second file never writes over the first");
    assert.equal((await files.upload("ann/horses/a.jpg", new Blob([PHOTO]), { upsert: true })).error, null);
  });

  test(`${name}: a private paper opens only for its owner, by a link with an end`, async () => {
    const s = open();
    await s.as("ann").from("records").upload("ann/coggins.pdf", PHOTO);
    const link = await s.as("ann").from("records").createSignedUrl("ann/coggins.pdf", 60);
    assert.match(link.data.signedUrl, /^https:.*coggins\.pdf\?.*60/);
    for (const other of ["bob", ""]) {
      const theirs = s.as(other).from("records");
      assert.equal((await theirs.createSignedUrl("ann/coggins.pdf", 60)).data, null);
      assert.ok((await theirs.download("ann/coggins.pdf")).error);
      assert.equal((await theirs.createSignedUrls(["ann/coggins.pdf"], 60)).data[0].signedUrl, null);
      assert.ok((await theirs.upload("ann/new.pdf", PHOTO)).error);
      await theirs.remove(["ann/coggins.pdf"]);
    }
    assert.equal((await s.as("ann").from("records").download("ann/coggins.pdf")).error, null, "nobody else could remove it");
  });

  test(`${name}: a list of links keeps its order, and one bad key doesn't cost the rest`, async () => {
    const files = open().as("ann").from("photos");
    for (const k of ["ann/1.jpg", "ann/2.jpg"]) await files.upload(k, PHOTO);
    const { data } = await files.createSignedUrls(["ann/2.jpg", "https://old.example/ann/9.jpg", "ann/none.jpg", "ann/1.jpg"], 600);
    assert.deepEqual(data.map((r) => r.path), ["ann/2.jpg", "https://old.example/ann/9.jpg", "ann/none.jpg", "ann/1.jpg"]);
    assert.deepEqual(data.map((r) => Boolean(r.signedUrl)), [true, false, false, true]);
  });

  test(`${name}: a full web address is refused before the service is asked`, async () => {
    const s = open(), files = s.as("ann").from("photos");
    for (const bad of ["https://x.supabase.co/storage/v1/object/public/photos/a.jpg", "//cdn.example/a.jpg", "data:image/png;base64,AA", ""]) {
      assert.ok((await files.upload(bad, PHOTO)).error);
      assert.ok((await files.download(bad)).error);
      assert.ok((await files.createSignedUrl(bad, 60)).error);
      assert.ok((await files.copy("ann/a.jpg", bad)).error);
      assert.ok((await files.remove([bad])).error);
      assert.equal(await files.uploadWithProgress(bad, new Blob([PHOTO]), { contentType: "video/mp4", onProgress() {} }), "failed");
    }
    assert.deepEqual(s.asked, []);
  });

  test(`${name}: copy, list and remove`, async () => {
    const files = open().as("ann").from("post-media");
    await files.upload("ann/a.jpg", PHOTO);
    assert.equal((await files.copy("ann/a.jpg", "ann/b.jpg")).error, null);
    assert.deepEqual((await files.list("ann", { limit: 100 })).data.map((f) => f.name).sort(), ["a.jpg", "b.jpg"]);
    assert.deepEqual((await files.remove(["ann/a.jpg"])).data.map((f) => f.name), ["ann/a.jpg"]);
    assert.ok((await files.download("ann/a.jpg")).error);
  });

  test(`${name}: a big video reports progress, and says why it didn't arrive`, async () => {
    const s = open(), seen = [], o = { contentType: "video/mp4", onProgress: (n) => seen.push(n) }, small = new Blob([PHOTO]);
    assert.equal(await s.as("ann").from("records").uploadWithProgress("ann/video/a b.mp4", small, o), null);
    assert.deepEqual(seen, [0.5, 1]);
    assert.equal((await s.as("ann").from("records").download("ann/video/a b.mp4")).error, null);
    assert.equal(await s.as("").from("records").uploadWithProgress("ann/v.mp4", small, o), "signed_out");
    assert.equal(await s.as("ann").from("gone").uploadWithProgress("ann/v.mp4", small, o), "no_place");
    assert.equal(await s.as("ann").from("records").uploadWithProgress("ann/v.mp4", new Blob([new Uint8Array(2000)]), o), "too_big");
    assert.equal(await s.as("bob").from("records").uploadWithProgress("ann/v.mp4", small, o), "failed");
    const stop = new AbortController();
    assert.equal(await s.as("ann").from("records").uploadWithProgress("ann/v.mp4", small, { ...o, signal: stop.signal, onProgress: () => stop.abort() }), "stopped");
  });

  test(`${name}: says when it is working`, async () => assert.equal(await open().as("ann").working(), true));
}

test("the shared browser client can be wrapped twice", async () => {
  const service = supabaseService(), sb = service.client("ann");
  const first = withFiles(sb).storage;
  assert.equal(withFiles(sb).storage, first);
  assert.equal((await first.from("photos").upload("ann/a.jpg", PHOTO)).error, null);
});

test("a service name we don't have stops files, never falls back", () => {
  process.env.NEXT_PUBLIC_STORAGE_PROVIDER = "elsewhere";
  try {
    assert.throws(() => withFiles(supabaseService().client("ann")).storage.from("photos"), /elsewhere/);
  } finally { delete process.env.NEXT_PUBLIC_STORAGE_PROVIDER; }
});

test("no code goes around the file interface", () => {
  const found = (pattern, ...skip) => {
    try {
      return execFileSync("git", ["grep", "--untracked", "-lE", pattern, "--", "app", "components", "lib", "src", "proxy.ts", ...skip.map((s) => `:!${s}`)], { cwd: new URL("../../", import.meta.url), encoding: "utf8" }).trim().split("\n");
    } catch { return []; }
  };
  assert.deepEqual(found("/storage/v1|listBuckets|getPublicUrl", "src/core/storage"), []);
  // Every client is made in these places. proxy.ts only checks the sign-in.
  assert.deepEqual(found("create(Browser|Server)?Client\\("), ["proxy.ts", "src/core/supabase/client.ts", "src/core/supabase/server.ts", "src/core/supabase/service.ts"]);
  assert.deepEqual(found("withFiles\\(", "src/core/storage"), ["src/core/supabase/client.ts", "src/core/supabase/server.ts", "src/core/supabase/service.ts"]);
});
