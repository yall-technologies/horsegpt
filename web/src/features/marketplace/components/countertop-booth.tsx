"use client";
import { useEffect, useState } from "react";
import { Button, Card } from "@core/ui";
import { POS_DB, POS_DB_VERSION, POS_STORE, quoteToPayReady, type PosTicket } from "../domain/pos-offline";
import { YallsPayButton } from "@features/plans-billing";
import { centsAboveZero } from "@core/money/cents";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(POS_DB, POS_DB_VERSION);
    req.onupgradeneeded = () => { req.result.createObjectStore(POS_STORE, { keyPath: "offlineKey" }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function CounterTopBooth() {
  const [ticket, setTicket] = useState<PosTicket | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    void openDb().then((db) => {
      const tx = db.transaction(POS_STORE, "readonly");
      tx.objectStore(POS_STORE).getAll().onsuccess = (ev) => {
        const rows = (ev.target as IDBRequest<PosTicket[]>).result;
        if (rows[0]) setTicket(rows[0]);
      };
    }).catch(() => undefined);
  }, []);
  async function quote() {
    const quoteCents = centsAboveZero(amount);
    if (!quoteCents) { setNote("Enter the amount in dollars, like 45 or 45.50."); return; }
    const next: PosTicket = { offlineKey: crypto.randomUUID(), quoteCents, status: "quoted" };
    const db = await openDb();
    db.transaction(POS_STORE, "readwrite").objectStore(POS_STORE).put(next);
    setTicket(next);
  }
  async function pay() {
    if (!ticket) return;
    const res = await fetch("/pay/intent", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": ticket.offlineKey },
      body: JSON.stringify({ kind: "checkout", amount_cents: ticket.quoteCents }),
    });
    setNote(res.ok ? "Quote sent to Yalls Pay." : "Quote could not pay.");
  }
  return (
    <Card>
      <p className="mb-3">Booth POS works offline. Quotes stay in IndexedDB until quote-to-pay.</p>
      <label className="mb-3 grid gap-1 text-[15px]">Amount in dollars
        <input className="input min-h-12" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => void quote()}>Save quote</Button>
        <YallsPayButton disabled={!ticket || !quoteToPayReady(ticket)} onPay={() => void pay()} label="Quote to pay" />
      </div>
      {ticket ? <p className="mt-2 text-muted">Ticket {ticket.offlineKey}</p> : null}
      {note ? <p className="text-muted">{note}</p> : null}
    </Card>
  );
}
