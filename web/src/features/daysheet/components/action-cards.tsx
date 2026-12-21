import { Button, Card } from "@core/ui";
import { addReminderAction } from "../actions/add-reminder";

export function ActionCards() {
  return (
    <div className="grid gap-3">
      <Card>
        <p>Coggins is coming due. One tap files the reminder for barn staff by push, SMS or email.</p>
        <form action={addReminderAction}>
          <Button type="submit" variant="primary">Add reminder</Button>
        </form>
      </Card>
    </div>
  );
}
