// Two branches that both add Spanish words at the bottom join without losing a word (saas_release_sop SR-2).
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { joinWords, WORDS, written } from "../../scripts/join-words.mjs";

const TOOL = fileURLToPath(new URL("../../scripts/join-words.mjs", import.meta.url));
const START = { Horse: "Caballo", Barn: "Establo", Old: "Viejo" };

/** A small repository where branch a and branch b each changed the words, stopped in the middle of joining b into a. */
function stopped(t, a, b, write = written) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "words-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
  for (const name of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE)$/.test(name)) delete env[name];
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", ...args], { cwd: root, env, encoding: "utf8", stdio: "pipe" });
  const save = (words) => {
    mkdirSync(dirname(join(root, WORDS)), { recursive: true });
    writeFileSync(join(root, WORDS), write(words));
    git("add", "."); git("commit", "-qm", "words");
  };
  git("init", "-q", "-b", "main"); save(START);
  git("checkout", "-qb", "b"); save(b);
  git("checkout", "-qb", "a", "main"); save(a);
  assert.throws(() => git("merge", "--no-edit", "b"), "git stops, which is why the tool is needed");
  return { root, git, run: () => spawnSync("node", [TOOL], { cwd: root, env, encoding: "utf8" }), read: () => readFileSync(join(root, WORDS), "utf8") };
}

for (const [form, write] of [["one key a line", written], ["the old single line", (w) => JSON.stringify(w)]]) {
  test(`two branches that both add words join, written as ${form}`, (t) => {
    const s = stopped(t, { ...START, Saddle: "Silla" }, { ...START, Bit: "Freno", Rein: "Rienda" }, write);
    const ran = s.run();
    assert.equal(ran.status, 0, ran.stderr);
    assert.equal(s.read(), written({ ...START, Saddle: "Silla", Bit: "Freno", Rein: "Rienda" }));
    s.git("commit", "-qm", "joined");
    assert.equal(s.git("status", "--porcelain"), "");
  });
}

test("the same word changed two ways stops the join and names it", (t) => {
  const s = stopped(t, { ...START, Barn: "Granero" }, { ...START, Barn: "Cuadra" });
  const before = s.read(), ran = s.run();
  assert.notEqual(ran.status, 0);
  assert.match(ran.stderr, /Barn/);
  assert.equal(s.read(), before);
});

test("a change, a removal and the same addition on both sides are kept", () => {
  assert.deepEqual(joinWords(START, { Horse: "Caballo", Barn: "Establo", New: "Nuevo" }, { ...START, Barn: "Granero", New: "Nuevo" }),
    { Horse: "Caballo", Barn: "Granero", New: "Nuevo" });
  assert.throws(() => joinWords(START, { Horse: "Caballo", Barn: "Establo" }, { ...START, Old: "Antiguo" }), /Old/);
  assert.throws(() => joinWords({}, { New: "Nuevo" }, { New: "Nueva" }), /New/);
});

test("the app's own Spanish file has one key a line and no key twice", () => {
  const text = readFileSync(new URL("../../src/core/i18n/es-ui.json", import.meta.url), "utf8");
  assert.equal(text, written(JSON.parse(text)), "run it through written() in scripts/join-words.mjs");
});
