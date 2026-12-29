// Lets a unit test run the server's own files (actions and reads) with a made-up database: names like @core/... are found the way the app finds them,
// and the few pieces that need a running app are swapped for the ones a test hands in through `world`.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const web = new URL("../../../", import.meta.url);
export const world = { db: null, userId: null, tz: "America/Chicago", on: true };
globalThis.__world = world;
const STAND_INS = {
  "server-only": "export {};",
  react: "export const cache = (f) => f;",
  "next/cache": "export const revalidatePath = () => {};",
  "@core/data/db": "export const db = async () => ({ sb: globalThis.__world.db, userId: globalThis.__world.userId });",
  "@core/config/tz": "export const getTz = async () => globalThis.__world.tz;",
  "@core/switches/app-switch": "export const appSwitch = async () => globalThis.__world.on;",
};
const find = (url) => ["", ".ts", ".tsx", "/index.ts"].map((end) => url.href + end).find((u) => /\.\w+$/.test(u) && existsSync(fileURLToPath(u)));
registerHooks({
  resolve(name, context, next) {
    if (name in STAND_INS) return { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true };
    const at = name.startsWith("@core/") ? new URL(`src/core/${name.slice(6)}`, web) : name.startsWith("@features/") ? new URL(`src/features/${name.slice(10)}`, web)
      : name.startsWith("@/") ? new URL(name.slice(2), web) : name.startsWith(".") && context.parentURL?.startsWith("file:") ? new URL(name, context.parentURL) : null;
    const file = at && find(at);
    return next(file ?? name, context);
  },
});

/** A made-up database client: every question ends in `answer(question)`, where question is the list of steps asked, like ["from:race_picks", "delete", "eq:id=1"]. */
export function client(answer) {
  const ask = (steps) => new Proxy(() => {}, {
    get: (_, key) => key === "then" ? (ok, no) => Promise.resolve().then(() => answer(steps)).then(ok, no)
      : (...args) => ask([...steps, [String(key), ...args]]),
  });
  return { from: (table) => ask([["from", table]]), rpc: (name, args) => ask([["rpc", name, args]]) };
}
/** The arguments of one step of a question, or undefined. */
export const step = (steps, name) => steps.find((s) => s[0] === name)?.slice(1);
export const form = (fields) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.set(k, v); return f; };
