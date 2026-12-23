"use client";
import { useState } from "react";
import { Button } from "@core/ui";

export function SettleOrderForm() {
  const [orderId, setOrderId] = useState("");
  const [note, setNote] = useState<string | null>(null);
  async function settle() {
    const res = await fetch("/market/settle", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify({ order_id: orderId }),
    });
    const reply = (await res.json().catch(() => null)) as { error?: string } | null;
    setNote(res.ok ? "Sale settled." : reply?.error ?? "Sale could not settle.");
  }
  return (
    <div className="mt-3 grid gap-2">
      <label className="grid gap-1 text-[15px]">Order id
        <input className="input min-h-12" value={orderId} onChange={(e) => setOrderId(e.target.value)} />
      </label>
      <Button type="button" onClick={() => void settle()}>Settle sale</Button>
      {note ? <p role="status" className="text-muted">{note}</p> : null}
    </div>
  );
}
