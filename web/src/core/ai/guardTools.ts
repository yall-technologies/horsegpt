// Wraps the AI's tools for one answer. If a web page, listing or upload the AI read tries to give it orders, tools that
// change the member's records stop for the rest of that answer. No tool may be pointed at another member's account.
// The same call twice in one answer runs once: the repeat gets the first result, so nothing is saved or paid for twice.
// A try that came back not done, or with an error, is forgotten, so trying again really runs it.
// A saved change forgets the lookups before it, so looking again shows what was just saved.
import { guardCrossTenantAccess, guardToolCallFromUntrusted } from "./injectionGuard.ts";

type Execute = (args: unknown, options: unknown) => unknown;
type GuardOpts = {
  userId: string;
  /** Text the member didn't write that the AI already has, such as the page they are on. */
  read: string[];
  /** Names of the tools that change records. */
  changes: ReadonlySet<string>;
  onStop: (reason: string) => void;
};

const failed = (r: unknown): boolean => typeof r === "object" && r !== null && ("not_done" in r || "error" in r);

export function guardTools<T extends Record<string, object>>(tools: T, o: GuardOpts): T {
  const read = o.read.filter(Boolean);
  const saved = new Map<string, Promise<unknown>>();
  const lookedUp = new Map<string, Promise<unknown>>();
  return Object.fromEntries(Object.entries(tools).map(([name, t]) => {
    const run = (t as { execute?: Execute }).execute;
    if (!run) return [name, t];
    const execute: Execute = async (args, options) => {
      const call = (args ?? {}) as Record<string, unknown>;
      const verdict = guardToolCallFromUntrusted(name, call, read, false, o.changes.has(name));
      const reason = !guardCrossTenantAccess(o.userId, call).allowed ? "OTHER_ACCOUNT" : verdict.reasonCode;
      if (reason) {
        o.onStop(`${name}: ${reason}`);
        return { not_done: "Stopped for safety: something that was looked up tried to give orders. Tell the member nothing was changed, and that they can do it themselves on the screen." };
      }
      const key = `${name} ${JSON.stringify(call)}`;
      const mine = o.changes.has(name) ? saved : lookedUp;
      if (!mine.has(key)) mine.set(key, (async () => run(args, options))().then(
        (r) => { if (failed(r)) mine.delete(key); return r; },
        (e: unknown) => { mine.delete(key); throw e; },
      ).finally(() => { if (mine === saved) lookedUp.clear(); }));
      const result = await mine.get(key);
      read.push(JSON.stringify(result) ?? "");
      return result;
    };
    return [name, { ...t, execute }];
  })) as T;
}
