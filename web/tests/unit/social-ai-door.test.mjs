// Corral W35: the AI reads posts only through Corral's server door, and the answer helper returns links to posts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const WEB = new URL("../../", import.meta.url).pathname;
const door = readFileSync(`${WEB}src/features/social-feed/server.ts`, "utf8");
const data = readFileSync(`${WEB}src/features/social-feed/explore/explore-data.ts`, "utf8");

test("postsForAnswer is on the server door, not the phone door", () => {
  assert.match(door, /export \{ postsForAnswer \} from "\.\/explore\/explore-data"/);
  assert.doesNotMatch(readFileSync(`${WEB}src/features/social-feed/index.ts`, "utf8"), /postsForAnswer/);
});
test("answers carry a link to the post and run as the asking member", () => {
  assert.match(data, /href: `\/feed\/\$\{x\.id\}`/);
  assert.match(data, /supabaseServer\(\)/);
  assert.doesNotMatch(data.slice(data.indexOf("postsForAnswer")), /supabaseService/);
});
