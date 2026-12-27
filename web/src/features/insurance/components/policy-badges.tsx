import { Badge } from "@core/ui/badge";
import { addDays } from "@/lib/care-dates";
import type { Policy } from "../domain/policy";

export function PolicyBadges({ policy, kind, today, soonDays }: { policy: Policy; kind: string | null; today: string; soonDays: number }) {
  const { starts, ends } = policy;
  const ended = ends !== null && ends < today;
  return (
    <>
      {kind && <Badge>{kind}</Badge>}
      {!ended && ends !== null && ends <= addDays(today, soonDays) && <Badge tone="warn">Ends soon</Badge>}
      {ended && <Badge tone="danger">Ended</Badge>}
      {!ended && starts !== null && starts > today && <Badge>Not started yet</Badge>}
    </>
  );
}
