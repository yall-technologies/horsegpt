// Data API query parsing (PostgREST subset): select lists, relations, filters, ordering and values.
import { ApiError } from "./errors.mjs";
import { join } from "node:path";

export const ident = (s) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(s)) throw new ApiError(400, "PGRST100", `bad name: ${s}`);
  return `"${s}"`;
};
export function splitTop(s, sep = ",") {
  const out = []; let depth = 0; let q = false; let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') q = !q;
    else if (!q && c === "(") depth++;
    else if (!q && c === ")") depth--;
    else if (!q && depth === 0 && c === sep) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim()).filter((x) => x !== "");
}
// select=a,b:c,d::text,emb(x,y),alias:emb!hint(z),rel(count)
export function parseSelect(s) {
  return splitTop(s || "*").map((part) => {
    const paren = part.indexOf("(");
    if (paren > 0 && part.endsWith(")")) {
      let head = part.slice(0, paren); let alias = null;
      if (head.includes(":")) [alias, head] = head.split(":");
      const [name, hint] = head.split("!");
      return { embed: name, alias: alias ?? name, hint: hint && hint !== "inner" && hint !== "left" ? hint : null, inner: hint === "inner", items: parseSelect(part.slice(paren + 1, -1)) };
    }
    let alias = null; let rest = part;
    const colon = rest.indexOf(":"); const dcolon = rest.indexOf("::");
    if (colon >= 0 && colon !== dcolon) { alias = rest.slice(0, colon); rest = rest.slice(colon + 1); }
    let cast = null;
    if (rest.includes("::")) [rest, cast] = rest.split("::");
    const json = /^([A-Za-z_][A-Za-z0-9_]*)((?:->>?[A-Za-z0-9_]+)+)$/.exec(rest);
    if (json) {
      const path = [...json[2].matchAll(/(->>?)([A-Za-z0-9_]+)/g)];
      return { col: json[1], json: path, alias: alias ?? path[path.length - 1][2], cast };
    }
    return { col: rest, alias: alias ?? rest, cast };
  });
}
export const singular = (t) => t.replace(/ies$/, "y").replace(/sses$/, "ss").replace(/s$/, "");
// How table `child` hangs off `parent`: { one: true } is many-to-one (an object), else one-to-many (an array).
export function relation(m, schema, parent, name, hint) {
  const fks = m.fks.filter((f) => f.schema === schema);
  const fit = (f) => !hint || f.conname === hint || f.cols.includes(hint) || f.ftbl === hint || f.tbl === hint;
  let f = fks.find((x) => x.tbl === parent && x.ftbl === name && fit(x));
  if (f) return { table: name, one: true, on: f.cols.map((c, i) => [c, f.fcols[i]]) };
  f = fks.find((x) => x.tbl === name && x.ftbl === parent && fit(x));
  if (f) return { table: name, one: false, on: f.fcols.map((c, i) => [c, f.cols[i]]) };
  f = fks.find((x) => x.tbl === parent && x.cols.length === 1 && x.cols[0] === name); // embed by column name
  if (f) return { table: f.ftbl, one: true, on: [[f.cols[0], f.fcols[0]]] };
  // Views have no keys of their own: guess the usual <thing>_id column.
  const pc = m.cols.get(`${schema}.${parent}`) ?? new Set(); const cc = m.cols.get(`${schema}.${name}`) ?? new Set();
  if (pc.has(`${singular(name)}_id`) && cc.has("id")) return { table: name, one: true, on: [[`${singular(name)}_id`, "id"]] };
  if (cc.has(`${singular(parent)}_id`) && pc.has("id")) return { table: name, one: false, on: [["id", `${singular(parent)}_id`]] };
  throw new ApiError(400, "PGRST200", `Could not find a relationship between '${parent}' and '${name}' in the schema cache`);
}
let aliasNo = 0;
export function resetAliases() {
  aliasNo = 0;
}
// SQL for one row's JSON object (as a select list) over relation alias `a` of table `table`.
export function projection(m, schema, table, a, items) {
  const parts = [];
  for (const it of items) {
    if (it.embed) {
      const rel = relation(m, schema, table, it.embed, it.hint);
      const b = `e${++aliasNo}`;
      const join = rel.on.map(([pcol, ccol]) => `${b}.${ident(ccol)} = ${a}.${ident(pcol)}`).join(" and ");
      if (it.items.length === 1 && it.items[0].col === "count") {
        parts.push(`'${it.alias}', (select json_build_array(json_build_object('count', count(*))) from ${schema}.${ident(rel.table)} ${b} where ${join})`);
        continue;
      }
      const inner = projection(m, schema, rel.table, b, it.items);
      parts.push(rel.one
        ? `'${it.alias}', (select json_build_object(${inner}) from ${schema}.${ident(rel.table)} ${b} where ${join} limit 1)`
        : `'${it.alias}', coalesce((select json_agg(json_build_object(${inner})) from ${schema}.${ident(rel.table)} ${b} where ${join}), '[]'::json)`);
      continue;
    }
    if (it.col === "*") {
      for (const c of m.cols.get(`${schema}.${table}`) ?? []) parts.push(`'${c}', ${a}.${ident(c)}`);
      continue;
    }
    let expr = `${a}.${ident(it.col)}`;
    if (it.json) for (const [, op, key] of it.json) expr = `(${expr} ${op} ${/^\d+$/.test(key) ? key : `'${key}'`})`;
    if (it.cast) expr = `(${expr})::${ident(it.cast)}`;
    parts.push(`'${it.alias.replace(/'/g, "")}', ${expr}`);
  }
  return parts.join(", ") || "'_', null";
}
// Values in in.(a,"b,c") and similar lists.
export const listValues = (s) => splitTop(s.replace(/^\(|\)$/g, "")).map((v) => (v.startsWith('"') ? v.slice(1, -1).replace(/\\"/g, '"') : v));
// One filter (col=op.value) to SQL with parameters.
export function filterSql(col, expr, a, params) {
  const p = (v) => { params.push(v); return `$${params.length}`; };
  let neg = false; let rest = expr;
  if (rest.startsWith("not.")) { neg = true; rest = rest.slice(4); }
  const dot = rest.indexOf(".");
  let op = rest.slice(0, dot); const val = rest.slice(dot + 1);
  let lang = null;
  const fm = /^(fts|plfts|phfts|wfts)\((\w+)\)$/.exec(op);
  if (fm) { op = fm[1]; lang = fm[2]; }
  const c = /->/.test(col) ? col.replace(/^([A-Za-z_][A-Za-z0-9_]*)/, (x) => `${a}.${ident(x)}`).replace(/(->>?)([A-Za-z0-9_]+)/g, (_, o, k) => ` ${o} '${k}'`) : `${a}.${ident(col)}`;
  const ops = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", cs: "@>", cd: "<@", ov: "&&", sl: "<<", sr: ">>" };
  let sql;
  if (ops[op]) sql = op === "ov" && val.startsWith("(") ? `${c} && ${p(`{${listValues(val).join(",")}}`)}` : `${c} ${ops[op]} ${p(val)}`;
  else if (op === "like" || op === "ilike") sql = `${c} ${op} ${p(val.replace(/\*/g, "%"))}`;
  else if (op === "match" || op === "imatch") sql = `${c} ${op === "match" ? "~" : "~*"} ${p(val)}`;
  else if (op === "is") {
    const v = val.toLowerCase();
    if (!["null", "true", "false", "unknown"].includes(v)) throw new ApiError(400, "PGRST100", `bad is value: ${val}`);
    sql = `${c} is ${v}`;
  } else if (op === "in") sql = `${c} = any(${p(listValues(val))})`;
  else if (["fts", "plfts", "phfts", "wfts"].includes(op)) {
    const f = { fts: "to_tsquery", plfts: "plainto_tsquery", phfts: "phraseto_tsquery", wfts: "websearch_to_tsquery" }[op];
    sql = `${c} @@ ${f}(${lang ? `${p(lang)}::regconfig, ` : ""}${p(val)})`;
  } else throw new ApiError(400, "PGRST100", `operator not supported here: ${op}`);
  return neg ? `not (${sql})` : sql;
}
// or=(a.eq.1,b.is.null,and(c.eq.2,d.gt.3))
export function logicSql(kind, body, a, params) {
  const parts = splitTop(body.replace(/^\(|\)$/g, "")).map((t) => {
    const m = /^(not\.)?(and|or)\((.*)\)$/.exec(t);
    if (m) return `${m[1] ? "not " : ""}(${logicSql(m[2], m[3], a, params)})`;
    const dot = t.indexOf(".");
    return filterSql(t.slice(0, dot), t.slice(dot + 1), a, params);
  });
  return parts.join(kind === "or" ? " or " : " and ") || "true";
}
export const RESERVED = new Set(["select", "order", "limit", "offset", "columns", "on_conflict"]);
/** `inner` names the !inner embeds: a filter on one of those (rel.col=op.value) belongs to its own exists clause, see embedFilters. */
export function whereSql(q, a, params, inner = new Set()) {
  const conds = [];
  for (const [k, v] of q) {
    if (RESERVED.has(k)) continue;
    if (k === "or" || k === "and") { conds.push(`(${logicSql(k, v, a, params)})`); continue; }
    if (k === "not.or" || k === "not.and") { conds.push(`not (${logicSql(k.slice(4), v, a, params)})`); continue; }
    if (inner.has(k.split(".")[0])) continue;
    if (k.includes(".") && !k.includes("->")) throw new ApiError(400, "PGRST100", `filters on embedded rows are not supported here: ${k}`);
    conds.push(filterSql(k, v, a, params));
  }
  return conds.length ? `where ${conds.join(" and ")}` : "";
}
// Filters on the rows of one !inner embed, for its exists clause.
export const embedFilters = (q, name, a, params) =>
  [...q].filter(([k]) => k.startsWith(`${name}.`)).map(([k, v]) => ` and ${filterSql(k.slice(name.length + 1), v, a, params)}`).join("");
export function orderSql(q, a) {
  const o = q.get("order");
  if (!o) return "";
  return "order by " + splitTop(o).map((t) => {
    const [col, ...mods] = t.split(".");
    const dir = mods.includes("desc") ? "desc" : "asc";
    const nulls = mods.includes("nullsfirst") ? " nulls first" : mods.includes("nullslast") ? " nulls last" : "";
    return `${a}.${ident(col)} ${dir}${nulls}`;
  }).join(", ");
}
export const pgArray = (arr) => `{${arr.map((v) => (v === null ? "NULL" : `"${String(typeof v === "object" ? JSON.stringify(v) : v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`)).join(",")}}`;
export const argValue = (type, v) => {
  if (v === null || v === undefined) return null;
  if (/^jsonb?$/.test(type)) return JSON.stringify(v);
  if (type.endsWith("[]") && Array.isArray(v)) return pgArray(v);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
};
