// No-magic-numbers ratchet (Kinnon, Dec 19: approved with ceiling 579, lowered to 499 on Dec 19; it can only go down).
// Counts bare numbers in the rebuilt code (web/src: core + mini-apps) with @typescript-eslint/no-magic-numbers.
// Allowed without a name: 0, 1, -1, 2, 100, HTTP status codes, array indexes, default values, enums, numeric
// literal types and readonly class fields. Everything else should be a named constant, or a setting on the admin
// panel when it is a business limit. When the count drops, lower CEILING to the new number in the same commit.
// Usage (from web/): node scripts/magic-numbers.mjs [--list]
import { ESLint } from "eslint";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const CEILING = 0;
const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const modeRun = spawnSync("python3", [join(WEB, "..", "scripts", "starter", "guard_mode.py"), "guard_bare_numbers", "rule_bare_numbers"], { encoding: "utf8" });
if (modeRun.status !== 0) { process.stdout.write(modeRun.stdout + modeRun.stderr); process.exit(1); }
const MODE = (modeRun.stdout || "").trim().split("\n").pop();
if (MODE === "off") { console.log("bare numbers: check off"); process.exit(0); }
const HTTP = [200, 201, 204, 301, 302, 303, 307, 308, 400, 401, 403, 404, 405, 409, 410, 413, 422, 429, 500, 502, 503, 504];

const eslint = new ESLint({
  cwd: WEB,
  overrideConfigFile: true,
  overrideConfig: [{
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { parser: (await import("@typescript-eslint/parser")).default, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "@typescript-eslint": (await import("@typescript-eslint/eslint-plugin")).default },
    rules: {
      "@typescript-eslint/no-magic-numbers": ["error", {
        ignore: [0, 1, -1, 2, 100, ...HTTP], ignoreArrayIndexes: true, ignoreDefaultValues: true, ignoreEnums: true,
        ignoreNumericLiteralTypes: true, ignoreReadonlyClassProperties: true, ignoreTypeIndexes: true, ignoreClassFieldInitialValues: true,
      }],
    },
  }],
});

const results = await eslint.lintFiles(["src/**/*.ts", "src/**/*.tsx"]);
let count = 0;
for (const r of results) for (const m of r.messages) {
  if (m.ruleId !== "@typescript-eslint/no-magic-numbers") continue;
  count++;
  if (process.argv.includes("--list")) console.log(`${r.filePath.slice(WEB.length + 1)}:${m.line}:${m.column} ${m.message}`);
}
console.log(`bare numbers in web/src: ${count} (ceiling ${CEILING}, can only go down)`);
if (count > CEILING) {
  console.log(`FAIL: ${count - CEILING} over the ceiling. Name them, or move business limits to admin settings.`);
  if (MODE === "warn") { console.log("rule_bare_numbers: warn"); process.exit(0); }
  process.exit(1);
}
if (count < CEILING) console.log(`Good: ${CEILING - count} under. Lower CEILING in web/scripts/magic-numbers.mjs to ${count}.`);
