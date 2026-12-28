import { dayLabel } from "@/lib/incentives";
import { loadIncentives } from "../services/load-incentives";
import { IncentiveComing } from "./incentive-coming";
import { IncentiveProgramList, type ProgramListProps } from "./incentive-program-list";

export async function IncentiveDeadlines(props: ProgramListProps) {
  const data = await loadIncentives(props.animalId);
  const next: Record<string, string> = {};
  for (const c of data.coming) for (const row of c.rows) next[row] ??= `Next: ${c.label}, ${dayLabel(c.due)}${c.soon ? " (soon)" : ""}`;
  return (
    <IncentiveProgramList {...props} next={next}>
      <IncentiveComing data={data} animalId={props.animalId} horse={props.horse} canAdd={props.canAdd} enrolled={props.rows.length > 0} />
    </IncentiveProgramList>
  );
}
