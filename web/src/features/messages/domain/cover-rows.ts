import { scrubDm } from "./scrub-dm";

/** Lists show the same covered words as the chat a line came from. */
export const coverRows = <K extends string, T extends { covers: boolean } & Record<K, string | null>>(list: T[], field: K): T[] =>
  list.map((r) => (r.covers && r[field] ? { ...r, [field]: scrubDm(r[field]).text } : r));
