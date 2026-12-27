import { Badge } from "@core/ui/badge";
import type { CrewPerson } from "../services/load-crew";

/** What sets one person apart: how they are hired, their age, their visa. */
export function CrewBadges({ p }: { p: CrewPerson }) {
  return (
    <>
      {p.w.worker_type !== "employee" && <Badge>{p.w.worker_type === "trade" ? "Vet, farrier or other trade" : "Contractor"}</Badge>}
      {p.w.worker_type === "employee" && <Badge>Employee</Badge>}
      {p.young && <Badge tone="warn">Under 18</Badge>}
      {p.t?.h2a && <Badge>H-2A</Badge>}
      {p.t?.student && <Badge>Working student</Badge>}
    </>
  );
}
