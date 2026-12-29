// Follows the code from a page to everything it can run, and says where that reaches an AI. It reads the source
// (functions, components, server actions, and the app's own /api addresses a screen calls), so a shared file that
// also holds an AI function counts only when the page can really run that function. Used by core-lookups-no-ai.test.mjs.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const WEB = fileURLToPath(new URL("../../..", import.meta.url)).replace(/\/$/, "");
const AI_CORE = `${WEB}/src/core/ai/`;
const AI_PACKAGE = /^(ai|@ai-sdk\/.+|openai|ollama|@anthropic-ai\/.+|@google\/genai)$/;
// Asking an AI without its package: an address only an AI answers on.
const AI_ADDRESS = /\/chat\/completions|\/v1\/(embeddings|messages|responses)\b|ollama\.com|\/api\/(generate|embed)\b/;
const AI_ASKERS = new Set(["generateText", "streamText", "generateObject", "streamObject", "embed", "embedMany", "generateImage"]);
const OWN_ADDRESS = /\/api\/[\w\-/]*/g;
const ALL = "*";
const ON_LOAD = "(load)";

const config = ts.parseJsonConfigFileContent(ts.readConfigFile(`${WEB}/tsconfig.json`, ts.sys.readFile).config, ts.sys, WEB).options;
const resolved = ts.createModuleResolutionCache(WEB, (f) => f, config);
const id = (file, name) => `${file}#${name}`;
export const short = (x) => x.replace(`${WEB}/`, "");

/** Page, layout, loading, error and route files under an app folder. */
export function screensUnder(folder) {
  const at = `${WEB}/app/${folder}`;
  return readdirSync(at, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /^(page|layout|loading|error|route)\.tsx?$/.test(e.name)).map((e) => `${e.parentPath}/${e.name}`).sort();
}

/** The route files an /api address in the code can open. One that ends in "/" is the start of a longer address. */
function routesFor(address) {
  const parts = address.split("/").filter(Boolean);
  let at = [`${WEB}/app`];
  for (const p of parts) at = at.flatMap((d) => (existsSync(`${d}/${p}`) ? [`${d}/${p}`] : readdirSync(d).filter((x) => x.startsWith("[")).map((x) => `${d}/${x}`)));
  if (address.endsWith("/")) at = at.flatMap((d) => readdirSync(d, { withFileTypes: true, recursive: true }).filter((e) => e.name === "route.ts").map((e) => e.parentPath));
  return at.map((d) => `${d}/route.ts`).filter((f) => existsSync(f));
}

/** What one piece of code names: other names, "a.b" pairs, files it loads later, /api addresses, AI addresses. */
function namesIn(node) {
  const out = new Set();
  const visit = (n) => {
    if (ts.isTypeNode(n) && !ts.isExpressionWithTypeArguments(n)) return;
    if (ts.isIdentifier(n)) {
      const p = n.parent;
      const isMember = ts.isPropertyAccessExpression(p) && p.name === n;
      if (isMember && ts.isIdentifier(p.expression)) out.add(`${p.expression.text}.${n.text}`);
      else if (!isMember && !(ts.isPropertyAssignment(p) && p.name === n) && !ts.isJsxAttribute(p)) out.add(ts.isPropertyAccessExpression(p) ? `of:${n.text}` : n.text);
    }
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(n.arguments[0])) out.add(`import:${n.arguments[0].text}`);
    if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) {
      for (const [address] of n.text.matchAll(OWN_ADDRESS)) out.add(`route:${address}`);
      if (AI_ADDRESS.test(n.text)) out.add(`address:${n.text}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return out;
}

/** A tracer over the source. `changed` swaps a file's text, so a test can plant an AI call and see it caught. */
export function tracer(changed = new Map()) {
  const files = new Map();
  const find = (spec, from) => {
    const to = ts.resolveModuleName(spec, from, config, ts.sys, resolved).resolvedModule?.resolvedFileName;
    return to && !to.includes("/node_modules/") ? to : `pkg:${spec}`;
  };

  function read(file) {
    if (files.has(file)) return files.get(file);
    const m = { imports: new Map(), code: new Map(), exports: new Map(), stars: [] };
    files.set(file, m);
    if (!/\.(ts|tsx|mjs|js)$/.test(file)) return m;
    const add = (name, node) => m.code.set(name, new Set([...(m.code.get(name) ?? []), ...namesIn(node)]));
    const source = ts.createSourceFile(file, changed.get(file) ?? readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    for (const s of source.statements) readStatement(m, s, add, (spec) => find(spec, file));
    return m;
  }

  /** Where a name a file exports is really written. */
  function origin(file, name, seen = new Set()) {
    if (file.startsWith("pkg:")) return [id(file, name)];
    if (seen.has(id(file, name))) return [];
    seen.add(id(file, name));
    const m = read(file);
    if (name === ALL) return [...m.exports.keys()].flatMap((n) => origin(file, n, seen)).concat(m.stars.flatMap((s) => origin(s, ALL, seen)));
    const e = m.exports.get(name);
    if (!e) return m.stars.flatMap((s) => origin(s, name, seen));
    if (e.file) return origin(e.file, e.name, seen);
    const i = m.code.has(e.name) ? null : m.imports.get(e.name);
    return i ? origin(i.file, i.name, seen) : [id(file, e.name)];
  }

  function next(at) {
    const cut = at.lastIndexOf("#");
    const [file, name] = [at.slice(0, cut), at.slice(cut + 1)];
    if (file.startsWith("pkg:") || file.startsWith("ai:")) return [];
    const m = read(file);
    const own = (n) => (m.code.has(n) ? [id(file, n)] : m.imports.has(n) ? origin(m.imports.get(n).file, m.imports.get(n).name) : []);
    const follow = (n) => {
      const [kind, rest] = [n.slice(0, n.indexOf(":")), n.slice(n.indexOf(":") + 1)];
      if (kind === "address") return [`ai:address#${rest}`];
      if (kind === "import") { const to = find(rest, file); return AI_PACKAGE.test(rest) ? ["ai:package#" + rest] : to.startsWith("pkg:") ? [] : origin(to, ALL); }
      if (kind === "route") return routesFor(rest).flatMap((r) => origin(r, ALL));
      if (kind === "of") return m.imports.get(rest)?.name === ALL ? [] : own(rest); // "a" in "a.b": the pair says which part
      if (n.includes(".")) { const [a, b] = n.split("."); const i = m.imports.get(a); return i?.name === ALL ? origin(i.file, b) : []; }
      if (n === "fetch" && file.startsWith(AI_CORE)) return ["ai:address#fetch"];
      return own(n);
    };
    return [...(m.code.get(name) ?? [])].flatMap(follow).concat(name !== ON_LOAD && m.code.has(ON_LOAD) ? [id(file, ON_LOAD)] : []);
  }

  const asksAi = (at) => {
    if (at.startsWith("ai:")) return true;
    const [pkg, name] = at.startsWith("pkg:") ? [at.slice("pkg:".length, at.lastIndexOf("#")), at.slice(at.lastIndexOf("#") + 1)] : [];
    return pkg !== undefined && AI_PACKAGE.test(pkg) && (pkg !== "ai" || AI_ASKERS.has(name));
  };

  /** Every way from these files to an AI, one line each. `except` names code a person has to tap first. */
  function waysToAi(starts, except = []) {
    const from = new Map(starts.flatMap((s) => (s.includes("#") ? [s] : [...origin(s, ALL), id(s, ON_LOAD)])).map((s) => [s, null]));
    const queue = [...from.keys()];
    const found = [];
    for (let at = queue.shift(); at; at = queue.shift()) {
      if (except.includes(short(at))) continue;
      for (const to of next(at)) {
        if (from.has(to)) continue;
        if (asksAi(to)) {
          const way = [to];
          for (let c = at; c; c = from.get(c)) way.unshift(short(c));
          found.push(way.join(" > "));
        } else { from.set(to, at); queue.push(to); }
      }
    }
    return { found, seen: new Set([...from.keys()].map(short)) };
  }
  return { waysToAi };
}

function readStatement(m, s, add, find) {
  const modifiers = (ts.canHaveModifiers(s) && ts.getModifiers(s)) || [];
  const has = (k) => modifiers.some((x) => x.kind === k);
  const out = (name, as = name) => { if (has(ts.SyntaxKind.ExportKeyword)) m.exports.set(has(ts.SyntaxKind.DefaultKeyword) ? "default" : as, { name }); };
  if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) return;
  if (ts.isImportDeclaration(s)) return readImport(m, s, find);
  if (ts.isExportDeclaration(s)) return readExport(m, s, find);
  if (ts.isVariableStatement(s)) {
    const names = (n) => (ts.isIdentifier(n) ? [n.text] : n.elements.flatMap((e) => (e.name ? names(e.name) : [])));
    for (const d of s.declarationList.declarations) for (const n of names(d.name)) { add(n, d); out(n); }
    return;
  }
  if (ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isEnumDeclaration(s)) {
    const n = s.name?.text ?? "default";
    add(n, s);
    return out(n);
  }
  if (ts.isExportAssignment(s)) { add("default", s); m.exports.set("default", { name: "default" }); return; }
  add(ON_LOAD, s);
}

function readImport(m, s, find) {
  const c = s.importClause;
  if (c?.isTypeOnly) return;
  const file = find(s.moduleSpecifier.text);
  if (!c) return void (file.startsWith("pkg:") || m.code.set(ON_LOAD, new Set([...(m.code.get(ON_LOAD) ?? []), `import:${s.moduleSpecifier.text}`])));
  if (c.name) m.imports.set(c.name.text, { file, name: "default" });
  if (!c.namedBindings) return;
  if (ts.isNamespaceImport(c.namedBindings)) return void m.imports.set(c.namedBindings.name.text, { file, name: ALL });
  for (const e of c.namedBindings.elements) if (!e.isTypeOnly) m.imports.set(e.name.text, { file, name: (e.propertyName ?? e.name).text });
}

function readExport(m, s, find) {
  if (s.isTypeOnly) return;
  const file = s.moduleSpecifier && find(s.moduleSpecifier.text);
  if (!s.exportClause) return void m.stars.push(file);
  if (ts.isNamespaceExport(s.exportClause)) return void m.exports.set(s.exportClause.name.text, { file, name: ALL });
  for (const e of s.exportClause.elements) if (!e.isTypeOnly) m.exports.set(e.name.text, { file, name: (e.propertyName ?? e.name).text });
}
