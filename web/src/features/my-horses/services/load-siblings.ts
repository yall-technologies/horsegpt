import "server-only";
import { getOffspring } from "@/lib/data/horses";
import type { Foal } from "@/lib/registry";
import { siblings, type Siblings } from "../domain/pedigree";

const known = (name: string | null | undefined): name is string => Boolean(name && name !== "UNKNOWN");
const NOBODY = { rows: [] as Foal[], problem: null };

/** Brothers and sisters from the registry, by the parents' registered names. */
export async function loadSiblings(self: string, sire: string | null | undefined, dam: string | null | undefined): Promise<Siblings<Foal> & { problem: string | null }> {
  const [bySire, byDam] = await Promise.all([known(sire) && known(dam) ? getOffspring(sire) : NOBODY, known(dam) ? getOffspring(dam) : NOBODY]);
  return { ...siblings(bySire.rows.filter((f) => f.parent === "S"), byDam.rows.filter((f) => f.parent === "D"), self), problem: byDam.problem ?? bySire.problem };
}
