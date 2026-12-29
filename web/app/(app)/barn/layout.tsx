import type { ReactNode } from "react";
import { BarnGate } from "@features/barn-manager/server";

export default function BarnLayout({ children }: { children: ReactNode }) {
  return <BarnGate>{children}</BarnGate>;
}
