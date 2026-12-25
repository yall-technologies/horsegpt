"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import { releaseWords } from "../domain/release-words";

export function WalletGateActions({ canRelease, isAdmin, ownerId }: { canRelease: boolean; isAdmin: boolean; ownerId: string }) {
  const [payoutId, setPayoutId] = useState(ownerId);
  const [txId, setTxId] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function release() {
    setBusy(true);
    try {
      const res = await fetch("/wallet/release", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ payout_id: payoutId }),
      });
      const said = (await res.json()) as { message?: string; error?: string };
      setNote(said.message ?? said.error ?? releaseWords(null));
    } catch {
      setNote(releaseWords(null));
    } finally {
      setBusy(false);
    }
  }
  async function reverse() {
    const res = await fetch("/wallet/reverse", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tx_id: txId, reason: "admin ledger reverse" }),
    });
    setNote(res.ok ? "Ledger reversed." : "Ledger reverse failed.");
  }
  return (
    <div className="mt-4 grid gap-2">
      <label className="grid gap-1 text-[15px]">Payout id
        <input className="input min-h-12" value={payoutId} onChange={(e) => setPayoutId(e.target.value)} />
      </label>
      <Button type="button" disabled={!canRelease || busy} onClick={() => void release()}>Release payout</Button>
      {isAdmin ? (
        <>
          <label className="grid gap-1 text-[15px]">Ledger tx id
            <input className="input min-h-12" value={txId} onChange={(e) => setTxId(e.target.value)} />
          </label>
          <Button type="button" variant="danger" onClick={() => void reverse()}>Reverse ledger</Button>
        </>
      ) : null}
      {note ? <p role="status" className="text-muted">{note}</p> : null}
    </div>
  );
}
