// Reads the sizes of a pattern from the staff form. A turn is one line: feet across, feet up.
import type { PatternSize } from "../../domain/run-types.ts";

const TURNS_MAX = 9;
const SIZE_KEY = /^[a-z0-9_]{2,40}$/;

export const turnsText = (turns: [number, number][]) => turns.map((t) => t.join(", ")).join("\n");

function readTurns(text: string): [number, number][] | null {
  const out: [number, number][] = [];
  for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const [across = "", up = "", ...more] = line.split(",").map((x) => x.trim());
    if (!across || !up || more.length || !Number.isFinite(Number(across)) || !Number.isFinite(Number(up))) return null;
    out.push([Number(across), Number(up)]);
  }
  return out.length <= TURNS_MAX ? out : null;
}

/** The sizes the form asks to save. A size whose name is cleared is left out. Anything else a saved size holds is kept. */
export function readSizes(f: FormData, before: PatternSize[]): { sizes: PatternSize[] } | { error: string } {
  const text = (k: string) => String(f.get(k) ?? "").trim();
  const asked = before.map((size, i) => ({ size, key: size.key, name: text(`name_${i}`), turns: text(`turns_${i}`) })).filter((s) => s.name);
  const key = text("new_key");
  if (key || text("new_name")) asked.push({ size: { key, name: "", turns: [] }, key, name: text("new_name"), turns: text("new_turns") });
  const sizes: PatternSize[] = [];
  for (const a of asked) {
    if (!SIZE_KEY.test(a.key) || !a.name) return { error: "A new size needs a short key (small letters, numbers or _) and a name." };
    if (sizes.some((s) => s.key === a.key)) return { error: `Two sizes use the key ${a.key}.` };
    const turns = readTurns(a.turns);
    if (!turns) return { error: `Write up to ${TURNS_MAX} turns for ${a.name}, one on each line, like 45, 60.` };
    sizes.push({ ...a.size, name: a.name, turns });
  }
  return sizes.length ? { sizes } : { error: "A pattern needs at least one size." };
}
