// Screen recordings of one flow test, for the launch checklist: runs the flow's spec with video on at phone
// size (390x844) and laptop size (1440x900) and copies each recording to the folder you name.
//
//   node scripts/record-flow.mjs <flow> <out-folder> [phone|laptop|both]
//   node scripts/record-flow.mjs my-horse ~/recordings          -> my-horse-phone.webm, my-horse-laptop.webm
//
// <flow> is a file in tests/e2e/flows (my-horse or my-horse.spec.ts) or any spec path. Needs the app running
// at BASE_URL with its test stand-ins, like `npm run test:e2e`. A spec with several tests gives one video per
// test: <flow>-<size>-<n>.webm. Run from web/. Playwright's video needs its ffmpeg (npx playwright install ffmpeg).
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const [flow, outArg, which = "both"] = process.argv.slice(2);
if (!flow || !outArg) {
  console.error("usage: node scripts/record-flow.mjs <flow> <out-folder> [phone|laptop|both]");
  process.exit(2);
}
const spec = existsSync(flow) ? flow : join("tests/e2e/flows", flow.endsWith(".spec.ts") ? flow : `${flow}.spec.ts`);
if (!existsSync(spec)) { console.error(`no such flow spec: ${spec}`); process.exit(2); }
const name = basename(spec).replace(/\.spec\.ts$/, "");
const out = resolve(outArg.replace(/^~(?=\/|$)/, process.env.HOME ?? "~"));
mkdirSync(out, { recursive: true });

const sizes = which === "both" ? ["phone", "laptop"] : [which];
let failed = false;
for (const size of sizes) {
  const results = join("test-results", `record-${name}-${size}`);
  rmSync(results, { recursive: true, force: true });
  const run = spawnSync("npx", ["playwright", "test", spec, `--project=record-${size}`, `--output=${results}`, "--reporter=list"],
    { stdio: "inherit", env: { ...process.env, PW_RECORD: "1" } });
  if (run.status !== 0) failed = true;
  // One folder per test. The accessibility check opens short-lived helper pages that get their own (blank)
  // videos, so keep the longest recording in each folder: the member's own page.
  const best = new Map();
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".webm") && statSync(p).size > (best.get(d)?.size ?? -1)) best.set(d, { p, size: statSync(p).size });
    }
  };
  if (existsSync(results)) walk(results);
  const videos = [...best.keys()].sort().map((d) => best.get(d).p);
  videos.forEach((v, i) => {
    const dest = join(out, videos.length === 1 ? `${name}-${size}.webm` : `${name}-${size}-${i + 1}.webm`);
    copyFileSync(v, dest);
    console.log(`recording: ${dest}`);
  });
  if (!videos.length) console.error(`no recording made for ${size}`);
}
process.exit(failed ? 1 : 0);
