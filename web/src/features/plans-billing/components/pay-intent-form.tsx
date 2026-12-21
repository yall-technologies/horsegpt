"use client";
import { useState } from "react";
import { YallsPayButton } from "./yalls-pay-button";

const SAMPLE_CENTS = 100;

export function PayIntentForm() {
  const [note, setNote] = useState<string | null>(null);
  async function pay() {
    const key = crypto.randomUUID();
    const res = await fetch("/pay/intent", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": key },
      body: JSON.stringify({ kind: "checkout", amount_cents: SAMPLE_CENTS }),
    });
    setNote(res.ok ? "Yalls Pay started." : "Yalls Pay could not start.");
  }
  return (
    <div className="grid gap-2">
      <YallsPayButton onPay={() => void pay()} />
      {note ? <p className="text-muted">{note}</p> : null}
    </div>
  );
}
