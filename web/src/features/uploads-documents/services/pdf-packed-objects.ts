import "server-only";
import type { PdfObject } from "./pdf-objects";

/** The objects kept together in one packed stream: pairs of number and place first, then the objects themselves. */
export function packedObjects(data: string, holder: PdfObject): PdfObject[] {
  const first = Number(/\/First\s+(\d+)/.exec(holder.body)?.[1] ?? 0);
  const pairs = [...data.slice(0, first).matchAll(/(\d+)\s+(\d+)/g)].map((m) => ({ number: Number(m[1]), from: first + Number(m[2]) }));
  return pairs.map(({ number, from }, i) => ({ number, at: holder.at, save: holder.save, body: data.slice(from, pairs[i + 1]?.from) }));
}
