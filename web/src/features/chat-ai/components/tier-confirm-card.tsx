"use client";
import { Button, Card } from "@core/ui";

export function TierConfirmCard({ title, onConfirm, onCancel }: { title: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Card>
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-[15px] text-muted">This money or entry action waits for your confirm.</p>
      <div className="mt-3 flex gap-2">
        <Button type="button" onClick={onConfirm}>Confirm</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  );
}
