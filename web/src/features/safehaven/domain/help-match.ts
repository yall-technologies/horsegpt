type Program = { needs: string[]; states: string[]; name: string };
/** How many of the needs a program helps with, or 0 when it doesn't work in that state. A program with no states listed works everywhere. */
export const helpsWith = (p: Program, needs: string[], state: string): number =>
  (p.states.length > 0 && !p.states.includes(state) ? 0 : p.needs.filter((n) => needs.includes(n)).length);
/** The programs that fit, the ones that cover the most needs first, and local ones before ones that work everywhere. */
export function matching<T extends Program>(programs: T[], needs: string[], state: string): T[] {
  return programs.map((p) => ({ p, n: helpsWith(p, needs, state) })).filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || Number(b.p.states.length > 0) - Number(a.p.states.length > 0) || a.p.name.localeCompare(b.p.name)).map((x) => x.p);
}
