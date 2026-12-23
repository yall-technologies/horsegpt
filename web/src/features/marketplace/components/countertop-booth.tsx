"use client";
import { useEffect, useState } from "react";
import { Button, Card } from "@core/ui";
import { POS_DB, POS_DB_VERSION, POS_STORE, quoteToPayReady, type PosTicket } from "../domain/pos-offline";
import { YallsPayButton } from "@features/plans-billing";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(POS_DB, POS_DB_VERSION);
    req.onupgradeneeded = () => { req.result.createObjectStore(POS_STORE, { keyPath: "offlineKey" }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const CENTS_PER_DOLLAR = 100;
const usd = (cents: number) => (cents / CENTS_PER_DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" });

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
    const quoteCents = Math.round(Number(amount.replace(/[$,\s]/g, "")) * CENTS_PER_DOLLAR);
    if (!Number.isFinite(quoteCents) || quoteCents <= 0) { setNote("Enter an amount."); return; }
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
    setNote(res.ok ? "Payment started." : "That payment didn't start. Your sale is still saved.");
  }
  return (
    <Card>
      <label className="mb-4 grid gap-1.5 text-center text-[15px] text-muted">Amount
        <input className="num w-full bg-transparent text-center text-[52px] font-bold leading-tight tracking-[-.04em] text-ink outline-none placeholder:text-muted" inputMode="decimal" placeholder="$0" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <div className="grid gap-2">
        <Button type="button" onClick={() => void quote()}>Save for later</Button>
        <YallsPayButton disabled={!ticket || !quoteToPayReady(ticket)} onPay={() => void pay()} label="Take payment" />
      </div>
      {ticket ? <p className="mt-3 text-center text-[15px] text-muted">{usd(ticket.quoteCents)} saved on this phone, even with no signal.</p> : null}
      {note ? <p role="status" className="mt-2 text-center text-[15px]">{note}</p> : null}
    </Card>
  );
}
