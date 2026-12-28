// The data API (PostgREST subset): tables, views and functions run as the caller.
import { ApiError } from "./errors.mjs";
import { SCHEMAS } from "./config.mjs";
import { resetAliases, embedFilters, RESERVED, argValue, ident, parseSelect, whereSql, relation, projection, orderSql } from "./query.mjs";
import { send } from "./send.mjs";
import { callerOf, asCaller, meta } from "./db-access.mjs";

export function pgError(e, caller) {
  if (e instanceof ApiError) return e;
  const code = e.code ?? "XX000";
  const status = code === "42501" ? (caller.role === "anon" ? 401 : 403) : ["23505", "23503"].includes(code) ? 409
    : code === "P0001" || code.startsWith("22") || code.startsWith("23") ? 400 : code === "42883" || code === "42P01" ? 404 : 400;
  const err = new ApiError(status, code, e.message, e.detail ?? null);
  err.hint = e.hint ?? null;
  return err;
}
export async function rest(req, res, url, body) {
  const caller = callerOf(req);
  const m = await meta();
  const schema = (req.method === "GET" || req.method === "HEAD" ? req.headers["accept-profile"] : req.headers["content-profile"]) ?? "public";
  if (!SCHEMAS.includes(schema)) throw new ApiError(406, "PGRST106", `The schema must be one of the following: ${SCHEMAS.join(", ")}`);
  const q = url.searchParams;
  const prefer = String(req.headers.prefer ?? "");
  const wantObject = /vnd\.pgrst\.object/.test(req.headers.accept ?? "");
  const path = url.pathname.replace(/^\/rest\/v1\/?/, "");
  resetAliases();

  if (path.startsWith("rpc/")) {
    const fname = path.slice(4);
    const overloads = m.fns.get(`${schema}.${fname}`);
    if (!overloads) throw new ApiError(404, "PGRST202", `Could not find the function ${schema}.${fname} in the schema cache`);
    const args = req.method === "GET" || req.method === "HEAD"
      ? Object.fromEntries([...q].filter(([k]) => !RESERVED.has(k)))
      : (body && body.length ? JSON.parse(body.toString()) : {});
    const keys = Object.keys(args);
    const o = overloads.find((x) => keys.every((k) => x.inputs.some((i) => i.n === k)) && [...x.required].every((r) => keys.includes(r)));
    if (!o) throw new ApiError(404, "PGRST202", `Could not find the function ${schema}.${fname}(${keys.join(", ")}) in the schema cache`);
    const params = []; const named = [];
    for (const k of keys) {
      const t = o.inputs.find((i) => i.n === k).t;
      params.push(argValue(t, args[k]));
      named.push(`${ident(k)} => $${params.length}::${t}`);
    }
    const call = `${schema}.${ident(fname)}(${named.join(", ")})`;
    const out = await asCaller(caller, async (c) => {
      if (o.set || o.composite) {
        // A subquery keeps one-column RETURNS TABLE rows as objects ({ col: value }), as PostgREST returns them.
        const rows = (await c.query(`select coalesce(json_agg(r), '[]'::json) as v from ${o.composite ? `(select * from ${call})` : call} r`, params)).rows[0].v;
        if (o.set) return rows;
        const one = rows[0] ?? null;
        return one && Object.values(one).every((v) => v === null) ? null : one;
      }
      return (await c.query(`select to_json(${call}) as v`, params)).rows[0].v;
    });
    if (o.void) return send(res, 204, null);
    if (wantObject && Array.isArray(out)) {
      if (out.length !== 1) throw new ApiError(406, "PGRST116", "JSON object requested, multiple (or no) rows returned", `The result contains ${out.length} rows`);
      return send(res, 200, out[0]);
    }
    return send(res, 200, out);
  }

  const table = path;
  if (!m.cols.has(`${schema}.${table}`)) throw new ApiError(404, "42P01", `relation "${schema}.${table}" does not exist`);
  const T = `${schema}.${ident(table)}`;
  const items = parseSelect(q.get("select") ?? "*");
  const params = [];
  const limit = q.get("limit"); const offset = q.get("offset");
  const page = `${limit ? `limit ${Number(limit)}` : ""} ${offset ? `offset ${Number(offset)}` : ""}`;
  const countWanted = /count=(exact|planned|estimated)/.test(prefer);
  const representation = /return=representation/.test(prefer);

  if (req.method === "GET" || req.method === "HEAD") {
    const inner = items.filter((i) => i.embed && i.inner);
    const where = whereSql(q, "t", params, new Set(inner.map((i) => i.alias)));
    const innerConds = inner.map((it) => {
      const rel = relation(m, schema, table, it.embed, it.hint);
      return `exists (select 1 from ${schema}.${ident(rel.table)} i where ${rel.on.map(([p, c]) => `i.${ident(c)} = t.${ident(p)}`).join(" and ")}${embedFilters(q, it.alias, "i", params)})`;
    });
    const whereAll = innerConds.length ? (where ? `${where} and ${innerConds.join(" and ")}` : `where ${innerConds.join(" and ")}`) : where;
    const { rows, count } = await asCaller(caller, async (c) => {
      const count = countWanted ? Number((await c.query(`select count(*) as n from ${T} t ${whereAll}`, params)).rows[0].n) : null;
      if (req.method === "HEAD") return { rows: [], count };
      const sql = `select coalesce(json_agg(x.j), '[]'::json) as v from (select json_build_object(${projection(m, schema, table, "t", items)}) as j from ${T} t ${whereAll} ${orderSql(q, "t")} ${page}) x`;
      return { rows: (await c.query(sql, params)).rows[0].v, count };
    }, { readOnly: true });
    const from = Number(offset ?? 0);
    res.setHeader("Content-Range", `${rows.length ? `${from}-${from + rows.length - 1}` : "*"}/${count ?? "*"}`);
    if (req.method === "HEAD") return send(res, 200, null);
    if (wantObject) {
      if (rows.length !== 1) throw new ApiError(406, "PGRST116", "JSON object requested, multiple (or no) rows returned", `The result contains ${rows.length} rows`);
      return send(res, 200, rows[0]);
    }
    return send(res, 200, rows);
  }

  const cols = m.cols.get(`${schema}.${table}`);
  const finish = async (c, sql) => {
    if (!representation) { await c.query(sql, params); return null; }
    // Like PostgREST: return only the columns asked for (select=id), so a table with column-level select grants still works.
    const ret = items.length && items.every((i) => !i.embed && i.col !== "*") ? [...new Set(items.map((i) => ident(i.col)))].join(", ") : "*";
    return (await c.query(`with r as (${sql} returning ${ret}) select coalesce(json_agg(json_build_object(${projection(m, schema, table, "r", items)})), '[]'::json) as v from r`, params)).rows[0].v;
  };
  let rows;
  if (req.method === "POST") {
    const input = JSON.parse(body.toString() || "null");
    const list = Array.isArray(input) ? input : [input];
    const keys = q.get("columns") ? q.get("columns").split(",").map((x) => x.replace(/"/g, "")) : [...new Set(list.flatMap((r) => Object.keys(r)))];
    keys.forEach((k) => { if (!cols.has(k)) throw new ApiError(400, "PGRST204", `Could not find the '${k}' column of '${table}' in the schema cache`); });
    params.push(JSON.stringify(list));
    const colList = keys.map(ident).join(", ");
    let sql = `insert into ${T} as t (${colList}) select ${colList} from json_populate_recordset(null::${T}, $1::json)`;
    if (/resolution=(merge|ignore)-duplicates/.test(prefer)) {
      const conflict = q.get("on_conflict") ? q.get("on_conflict").split(",") : m.pks.get(`${schema}.${table}`) ?? ["id"];
      const upd = keys.filter((k) => !conflict.includes(k));
      sql += ` on conflict (${conflict.map(ident).join(", ")}) do ${/ignore-duplicates/.test(prefer) || !upd.length ? "nothing" : `update set ${upd.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(", ")}`}`;
    }
    rows = await asCaller(caller, (c) => finish(c, sql));
    if (!representation) return send(res, 201, null);
    return wantObject ? send(res, 201, rows[0] ?? null) : send(res, 201, rows);
  }
  if (req.method === "PATCH") {
    const input = JSON.parse(body.toString() || "{}");
    const keys = Object.keys(input);
    keys.forEach((k) => { if (!cols.has(k)) throw new ApiError(400, "PGRST204", `Could not find the '${k}' column of '${table}' in the schema cache`); });
    params.push(JSON.stringify(input));
    const where = whereSql(q, "t", params);
    const sql = `update ${T} as t set ${keys.map((k) => `${ident(k)} = (json_populate_record(null::${T}, $1::json)).${ident(k)}`).join(", ")} ${where}`;
    rows = await asCaller(caller, (c) => finish(c, sql));
  } else if (req.method === "DELETE") {
    const where = whereSql(q, "t", params);
    rows = await asCaller(caller, (c) => finish(c, `delete from ${T} as t ${where}`));
  } else throw new ApiError(405, "PGRST117", `Unsupported method ${req.method}`);
  if (!representation) return send(res, 204, null);
  if (wantObject) {
    if (rows.length !== 1) throw new ApiError(406, "PGRST116", "JSON object requested, multiple (or no) rows returned", `The result contains ${rows.length} rows`);
    return send(res, 200, rows[0]);
  }
  return send(res, 200, rows);
}
