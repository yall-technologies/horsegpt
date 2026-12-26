import { Suspense } from "react";
import { IncentiveProgramList, type ProgramListProps } from "@features/breeding-stallions";
import { IncentiveDeadlines } from "@features/breeding-stallions/server";

// 1.32: "Bear is in Royal Crown, so show Royal Crown inside Bear." The horse page lists the incentive programs this
// horse is nominated to. The list shows at once; its deadlines fill in when they're read.
export type { HorseProgram } from "@features/breeding-stallions";

export function HorsePrograms(props: ProgramListProps) {
  return (
    <Suspense fallback={<IncentiveProgramList {...props} />}>
      <IncentiveDeadlines {...props} />
    </Suspense>
  );
}
