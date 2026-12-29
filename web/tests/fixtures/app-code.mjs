// Lets a unit test load the app's own server code as it is: finds "@core/…", "@features/…", "@/…" and imports with no
// ending, and answers "server-only" with an empty module. Nothing in the app is replaced.
import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const WEB = fileURLToPath(new URL("../../", import.meta.url));
const HOMES = [["@core/", `${WEB}src/core/`], ["@features/", `${WEB}src/features/`], ["@/", WEB]];
const isFile = (p) => existsSync(p) && statSync(p).isFile();
const found = (base) => [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find(isFile);

registerHooks({
  resolve(name, context, next) {
    if (name === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    const home = HOMES.find(([prefix]) => name.startsWith(prefix));
    const ours = context.parentURL?.startsWith("file:") && !context.parentURL.includes("/node_modules/");
    const base = home ? home[1] + name.slice(home[0].length) : ours && name.startsWith(".") ? fileURLToPath(new URL(name, context.parentURL)) : null;
    const file = base && found(base);
    if (file) return next(pathToFileURL(file).href, context);
    return next(/^next\/[a-z]+$/.test(name) ? `${name}.js` : name, context);
  },
});
