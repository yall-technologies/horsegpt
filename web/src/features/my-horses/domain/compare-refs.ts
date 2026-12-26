import { isBareId, ownRef } from "../../../../lib/horse-ref.ts";

export type CompareRef = { ref: string; name?: string };
const REGISTRY = /^([\w-]{1,40})~(.{1,120})$/;

/** The horses in the address, each once and no more than Admin allows. A registry horse travels as "record~name". */
export function compareRefs(typed: string | string[] | undefined, most: number): CompareRef[] {
  const seen = new Map<string, CompareRef>();
  for (const t of [typed ?? []].flat()) {
    const own = ownRef(t);
    const reg = own ? null : REGISTRY.exec(t);
    if (own) seen.set(own, { ref: isBareId(t) ? `a-${own}` : t });
    else if (reg) seen.set(reg[1]!, { ref: reg[1]!, name: reg[2] });
  }
  return [...seen.values()].slice(0, most);
}
export const compareValue = (ref: string, name: string) => (ownRef(ref) ? ref : `${ref}~${name}`);
