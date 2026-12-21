import { Button, Card } from "@core/ui";

export function ActionCards() {
  return (
    <div className="grid gap-3">
      <Card>
        <p>Coggins is coming due. One tap files the reminder for barn staff by push, SMS or email.</p>
        <Button type="button" variant="primary">Add reminder</Button>
      </Card>
    </div>
  );
}
