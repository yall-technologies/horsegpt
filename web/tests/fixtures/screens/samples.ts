// A real address for each screen whose address holds an id or a name, so its picture shows that screen filled in.
// Every *.json file in this folder adds some: { "/horses/[id]": { "make": ["insert ..."], "address": "select ..." } }.
// make puts sample rows in the throwaway test database (:member is the signed-in sample member); address returns
// one address (a switch it turns on is read again within 15 seconds, so wait that out). { "under": "/horses/[id]" } reuses that screen's sample and adds the rest of the address.
// as says who looks: "member" (usual), "parent", "admin" or "visitor". Add a new file; never put a real name in one.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export type Who = "member" | "parent" | "admin" | "visitor";
export type Sample = { as?: Who; make?: string[]; under?: string; address?: string };

const HERE = join(__dirname);
const STAFF = /^\/(admin|studio)(\/|$)/;

export function loadSamples(): Record<string, Sample> {
  const out: Record<string, Sample> = {};
  for (const file of readdirSync(HERE).filter((f) => f.endsWith(".json")).sort()) {
    const rows = JSON.parse(readFileSync(join(HERE, file), "utf8")) as Record<string, Sample>;
    for (const [screen, sample] of Object.entries(rows)) {
      if (screen in out) throw new Error(`${screen} has two samples; ${file} may not replace the first`);
      out[screen] = sample;
    }
  }
  return out;
}

/** Who looks at a screen when its sample doesn't say. */
export function lookerOf(screen: string, samples: Record<string, Sample>): Who {
  const { as, under } = samples[screen] ?? {};
  return as ?? (under ? lookerOf(under, samples) : STAFF.test(screen) ? "admin" : "member");
}

/** Does an address belong to a screen? "/horses/[id]" matches "/horses/123" and nothing longer or shorter. */
export function belongs(screen: string, address: string): boolean {
  const want = screen.split("/");
  const got = address.split(/[?#]/)[0].split("/");
  return want.length === got.length && want.every((part, i) => (part.startsWith("[") ? got[i] !== "" : part === got[i]));
}
