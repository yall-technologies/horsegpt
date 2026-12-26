import { OfficeForm } from "@/components/producer/office-form";
import { tieRollAction } from "../actions/tie-roll";

/** "Roll for the prize" on a tied place. */
export function TieRoll({ eventId, classId, division, place }: { eventId: string; classId: string; division: string; place: number }) {
  return (
    <OfficeForm action={tieRollAction} hidden={{ event: eventId, class: classId, division, place: String(place) }} variant="secondary" size="sm" reset={false} inline
      label={`Roll for place ${place} in ${division}`} submit={<>Roll for the prize<span className="sr-only">: {division}, place {place}</span></>} />
  );
}
