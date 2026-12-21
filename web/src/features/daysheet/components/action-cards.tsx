import { Button, Card } from "@core/ui";
import { addReminderAction } from "../actions/add-reminder";

export function ActionCards() {
  return (
    <div className="grid gap-3">
      <Card>
        <form action={addReminderAction} className="grid gap-2">
          <p>File a staff reminder by push, SMS, or email.</p>
          <label className="grid gap-1">
            Reminder
            <input className="input min-h-12" name="title" placeholder="Coggins renewal due" required />
          </label>
          <label className="grid gap-1">
            Channel
            <select className="input min-h-12" name="channel" defaultValue="push" required>
              <option value="push">Push</option>
              <option value="sms">SMS</option>
              <option value="email">Email</option>
            </select>
          </label>
          <Button type="submit" variant="primary">Add reminder</Button>
        </form>
      </Card>
    </div>
  );
}
