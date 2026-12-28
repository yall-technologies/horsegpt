// The browser's allow list sent with every page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contentPolicy } from "../../src/core/net/content-policy.ts";

const parse = (text) => Object.fromEntries(text.split("; ").map((r) => { const [name, ...rest] = r.split(" "); return [name, rest]; }));
const page = (over = {}) => parse(contentPolicy({ path: "/today", code: "abc123", supabaseUrl: "https://db.example.co", ...over }));
const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

test("a page's scripts need that load's one-time code", () => {
  const s = page()["script-src"];
  assert.ok(s.includes("'nonce-abc123'"));
  assert.ok(!s.includes("'unsafe-inline'"));
  assert.ok(!s.includes("'unsafe-eval'"));
  assert.ok(!s.includes("https:") && !s.includes("*"));
  assert.deepEqual(page()["script-src-attr"], ["'none'"]);
});

test("eval is allowed only while developing", () => {
  assert.ok(page({ development: true })["script-src"].includes("'unsafe-eval'"));
});

test("only pages built ahead of time go without a code, and each of them is listed", () => {
  for (const path of ["/legal", "/offline"]) {
    assert.match(read(`app${path}/page.tsx`), /dynamic = "force-static"/);
    const s = page({ path })["script-src"];
    assert.ok(s.includes("'unsafe-inline'") && !s.some((x) => x.startsWith("'nonce-")));
  }
  assert.match(read("app/help/page.tsx"), /dynamic = "force-dynamic"/); // Help reads its articles on each visit, so it carries a code.
  for (const path of ["/", "/help", "/sign-in", "/help/install", "/legal/corrections", "/offline/x"]) assert.ok(!page({ path })["script-src"].includes("'unsafe-inline'"));
});

test("no one can frame us, plug in objects or move our base address", () => {
  const p = page();
  assert.deepEqual([p["frame-ancestors"], p["object-src"], p["base-uri"]], [["'none'"], ["'none'"], ["'self'"]]);
});

test("frames open only for the video players and the robot check the app uses", () => {
  const frames = page()["frame-src"];
  for (const file of ["lib/event-media.ts", "lib/learn-core.ts"])
    for (const [, origin] of read(file).matchAll(/`(https:\/\/[^/`]+)\/[^`]*embed|`(https:\/\/player[^/`]+)\//g)) if (origin) assert.ok(frames.includes(origin), `${origin} from ${file}`);
  assert.ok(frames.includes("https://challenges.cloudflare.com"));
  assert.ok(!frames.includes("https:"));
});

test("our database's address is allowed, live updates included; a bad address adds nothing", () => {
  const c = page()["connect-src"];
  assert.ok(c.includes("https://db.example.co") && c.includes("wss://db.example.co"));
  assert.ok(page({ supabaseUrl: "http://localhost:4011" })["connect-src"].includes("ws://localhost:4011"));
  assert.ok(!contentPolicy({ path: "/", code: "a", supabaseUrl: "nope" }).includes("nope"));
});

test("proxy sets the policy on every page it lets through, with a new code each time", () => {
  const src = read("proxy.ts");
  assert.match(src, /const code = btoa\(crypto\.randomUUID\(\)\)/);
  assert.match(src, /out\.headers\.set\("content-security-policy", policy\)/);
  assert.match(src, /request\.headers\.set\("content-security-policy", policy\)/);
});
