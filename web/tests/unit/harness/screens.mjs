// Lets a unit test read the words on a server screen (.tsx) without a browser. Import after app-modules.mjs.
import { registerHooks } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const WEB = fileURLToPath(new URL("../../../", import.meta.url));
const PATHS = [["@/", ""], ["@core/", "src/core/"], ["@features/", "src/features/"]];
const JSX = "export const Fragment='f',jsx=(type,props)=>({type,props}),jsxs=jsx;";

/** Loads .tsx files; the names in stubs answer with the code given for them. */
export function screens(stubs = {}) {
  const all = { "react/jsx-runtime": JSX, "next/link": "export default (p)=>p.children;", ...stubs };
  registerHooks({
    resolve(name, context, next) {
      if (Object.hasOwn(all, name)) return { url: `data:text/javascript,${encodeURIComponent(all[name])}`, shortCircuit: true };
      const [from, to] = PATHS.find(([p]) => name.startsWith(p)) ?? [];
      const base = from ? WEB + to + name.slice(from.length) : name.startsWith(".") && context.parentURL?.startsWith("file:") ? fileURLToPath(new URL(name, context.parentURL)) : null;
      return base && existsSync(`${base}.tsx`) ? { url: pathToFileURL(`${base}.tsx`).href, format: "module", shortCircuit: true } : next(name, context);
    },
    load(url, context, next) {
      if (!url.endsWith(".tsx")) return next(url, context);
      const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
      return { format: "module", source: outputText, shortCircuit: true };
    },
  });
}

/** Every word a screen shows, in order. */
export async function wordsOn(node) {
  const n = await node;
  if (n == null || typeof n === "boolean") return "";
  if (Array.isArray(n)) return (await Promise.all(n.map(wordsOn))).join("");
  if (typeof n !== "object") return String(n);
  return typeof n.type === "function" ? wordsOn(n.type(n.props)) : `${await wordsOn(n.props.children)} `;
}
