import type { ReactNode } from "react";
import { EmptyState } from "@core/ui";
import { barnOn, OFF_NOTE } from "../data/barn-on";

/** Short note when Barn is switched off. Saved work stays. */
export async function BarnGate({ children }: { children: ReactNode }) {
  if (await barnOn()) return children;
  return <EmptyState icon="farm" title="Barn is switched off" body={OFF_NOTE} />;
}
