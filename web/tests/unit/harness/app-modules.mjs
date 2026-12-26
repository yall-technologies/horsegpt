// Lets a unit test load a server file as it is: the app's own paths resolve, and the parts that need a running server answer from globalThis.app.
//   app = { service, server, userId }: the two database clients the file would get, and who is signed in.
import { registerHooks } from "node:module";
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const WEB = fileURLToPath(new URL("../../../", import.meta.url));
const STUBS = {
  "server-only": "",
  react: "export const cache=(f)=>f;",
  "next/cache": "export const revalidatePath=()=>{},revalidateTag=()=>{},unstable_cache=(f)=>f;",
  "next/headers": "export const cookies=async()=>({get:()=>undefined,getAll:()=>[],set:()=>{}}),headers=async()=>new Headers();",
  "@core/supabase/service": "export const supabaseService=()=>globalThis.app.service;",
  "@core/supabase/server": "export const supabaseServer=async()=>globalThis.app.server;",
  "@features/uploads-documents/server": 'export const BUCKET="records";',
  "@core/data/db": "export const db=async()=>({sb:globalThis.app.server,userId:globalThis.app.userId}),savedError=(e)=>({ok:false,error:String(e?.message)});",
};
const PATHS = [["@/", ""], ["@core/", "src/core/"], ["@features/", "src/features/"]];
const isFile = (p) => existsSync(p) && statSync(p).isFile();

registerHooks({
  resolve(name, context, next) {
    if (Object.hasOwn(STUBS, name)) return { url: `data:text/javascript,${encodeURIComponent(STUBS[name])}`, shortCircuit: true };
    const [from, to] = PATHS.find(([p]) => name.startsWith(p)) ?? [];
    const base = from ? WEB + to + name.slice(from.length) : name.startsWith(".") && context.parentURL?.startsWith("file:") ? fileURLToPath(new URL(name, context.parentURL)) : null;
    const file = base && ["", ".ts", "/index.ts"].map((end) => base + end).find(isFile);
    return next(file ? pathToFileURL(file).href : name, context);
  },
});

/** A database client whose every read ends in this answer, whatever is asked of it. */
export function answers(answer) {
  const chain = new Proxy(() => {}, { get: (_, key) => (key === "then" ? (done) => done(answer) : () => chain) });
  return { from: () => chain, rpc: async () => answer };
}
