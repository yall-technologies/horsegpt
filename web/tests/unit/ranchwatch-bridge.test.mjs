// The hub program that keeps alerts while there is no signal: nothing is lost, nothing is out of order, a restart changes nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const BRIDGE = join(dirname(fileURLToPath(import.meta.url)), "../../../scripts/ranchwatch_bridge.py");

const run = (url, store, lines) => new Promise((resolve) => {
  const p = spawn("python3", [BRIDGE, "--url", url, "--store", store], { env: { ...process.env, RANCHWATCH_KEY: "sample-key-sample-key", no_proxy: "127.0.0.1" } });
  p.on("close", resolve);
  p.stdin.end(lines.map((l) => `${l}\n`).join(""));
});

test("alerts kept through a lost signal and a restart arrive once each, in order", async () => {
  let signal = false;
  const got = [];
  const site = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => {
      if (!signal) return res.writeHead(503).end();
      got.push(...JSON.parse(body).alerts);
      res.writeHead(200).end("{}");
    });
  });
  await new Promise((r) => site.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${site.address().port}/api/sensors`;
  const store = join(mkdtempSync(join(tmpdir(), "bridge-")), "a.db");
  assert.equal(await run(url, store, ["Gate open", "Gate shut"]), 0);
  assert.equal(got.length, 0);
  signal = true;
  assert.equal(await run(url, store, ["Water low"]), 0);
  assert.equal(await run(url, store, []), 0);
  site.close();
  assert.deepEqual(got.map((a) => a.title), ["Gate open", "Gate shut", "Water low"]);
  assert.ok(got[0].seq < got[1].seq && got[1].seq < got[2].seq);
  assert.ok(got.every((a) => !Number.isNaN(Date.parse(a.at))));
});
