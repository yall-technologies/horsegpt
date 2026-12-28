import { Card } from "@core/ui/card";
import { ConfirmButton } from "@core/ui/confirm-button";
import { deleteLogAction } from "../../actions/delete-log";

/** Deletes a session after a second tap. `what` says what goes with it. */
export function DeleteCard({ logId, what }: { logId: string; what: string }) {
  return (
    <Card>
      <form action={deleteLogAction} className="grid gap-2">
        <input type="hidden" name="id" value={logId} />
        <p className="text-[15px] text-muted">{what}</p>
        <ConfirmButton label="Delete session" confirmLabel="Tap again to delete" className="btn btn-danger justify-self-start" />
      </form>
    </Card>
  );
}
