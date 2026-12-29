// The type check of npm run typecheck (tsc --noEmit), in a few shares side by side, since every click test part waits
// for it (web-ci.yml). Every share reads the whole app, and each file is checked in exactly one share.
// Usage, from the folder web/: node ../scripts/playbook/types_side_by_side.mjs [shares]
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ts = createRequire(join(process.cwd(), "package.json"))("typescript");
const ME = fileURLToPath(import.meta.url);
const [shares = "3", share] = process.argv.slice(2);

/** The faults one share finds: those of the files it holds, and in the first share those of the app as a whole. */
function check(of, mine) {
  const found = [];
  const host = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => found.push(d) };
  const config = ts.getParsedCommandLineOfConfigFile("tsconfig.json", { noEmit: true, incremental: false }, host);
  if (!config) return found;
  const program = ts.createProgram({
    rootNames: config.fileNames, options: config.options, configFileParsingDiagnostics: config.errors,
  });
  if (mine === 0) {
    found.push(...program.getConfigFileParsingDiagnostics(), ...program.getOptionsDiagnostics(),
      ...program.getSyntacticDiagnostics());
  }
  const files = program.getSourceFiles().filter((_, i) => i % of === mine);
  for (const file of files) found.push(...program.getSemanticDiagnostics(file));
  found.push(...program.getGlobalDiagnostics()); // complete only after the files were checked
  console.log(`share ${mine + 1} of ${of}: ${files.length} files`);
  return found;
}

/** Runs one share in its own process; a share that crashes counts as red. */
const run = (mine) => new Promise((done) => {
  spawn(process.execPath, ["--max-old-space-size=4096", ME, shares, String(mine)], { stdio: "inherit" })
    .on("close", (code) => done(code ?? 1));
});

if (share === undefined) {
  const codes = await Promise.all(Array.from({ length: Number(shares) }, (_, i) => run(i)));
  process.exitCode = codes.length && codes.every((c) => c === 0) ? 0 : 1;
} else {
  const found = ts.sortAndDeduplicateDiagnostics(check(Number(shares), Number(share)));
  if (found.length) {
    console.log(ts.formatDiagnostics(found, {
      getCurrentDirectory: ts.sys.getCurrentDirectory, getCanonicalFileName: (f) => f, getNewLine: () => "\n",
    }));
    process.exitCode = 1;
  }
}
