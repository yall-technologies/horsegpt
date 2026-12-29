// Every horse with the same answer is one sentence, not six.
import { joined } from "./format.ts";
import { label, type Ctx } from "./scope.ts";

type Horse = Ctx["horses"][number];
const SLOT = "\u0000";

/** `line` writes the sentence about one horse; horses whose sentences differ only by name share one. */
export function grouped(ctx: Ctx, line: (h: Horse) => string): string {
  const groups = new Map<string, string[]>();
  for (const h of ctx.horses) {
    const name = label(ctx, h), key = line(h).split(name).join(SLOT);
    groups.set(key, [...(groups.get(key) ?? []), name]);
  }
  return [...groups].map(([key, names]) => {
    const all = joined(names);
    if (names.length === 1) return key.split(SLOT).join(all);
    return key.replace(`${SLOT} has `, `${all} each have `).split(SLOT).join(all);
  }).join(" ");
}
