"use client";
import { useState } from "react";
import { YallsPayButton } from "./yalls-pay-button";

export function PayIntentForm() {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState<string | null>(null);
  async function pay() {
    const amountCents = Number(amount);
    if (!Number.isFinite(amountCents) || amountCents <= 0) { setNote("Enter an amount in cents."); return; }
    const key = crypto.randomUUID();
    const res = await fetch("/pay/intent", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": key },
      body: JSON.stringify({ kind: "checkout", amount_cents: amountCents }),
    });
    setNote(res.ok ? "Yalls Pay started." : "Yalls Pay could not start.");
  }
  return (
    <div className="grid gap-2">
      <label className="grid gap-1 text-[15px]">Amount in cents
        <input className="input min-h-12" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <YallsPayButton onPay={() => void pay()} />
      {note ? <p className="text-muted">{note}</p> : null}
    </div>
  );
}
