import { OfficeForm } from "@/components/producer/office-form";
import { removeAction } from "../../../office-actions";

// Small "Remove" button for a line in one of the event's lists.
export function RemoveButton({ eventId, table, id, what }: { eventId: string; table: string; id: string; what: string }) {
  return (
    <OfficeForm action={removeAction} sure="Tap again to remove" hidden={{ event: eventId, table, id }} variant="ghost" size="sm" reset={false} inline label={`Remove ${what}`}
      submit={<>Remove<span className="sr-only">: {what}</span></>} />
  );
}
