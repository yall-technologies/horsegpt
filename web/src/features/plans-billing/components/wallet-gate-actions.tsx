"use client";
import { useState } from "react";
import { checkFaceId } from "@features/accounts-signin";
import { Button } from "@core/ui";

const FACE_ID_NEEDED = 403;

export function WalletGateActions({ canRelease, isAdmin, ownerId }: { canRelease: boolean; isAdmin: boolean; ownerId: string }) {
  const [payoutId, setPayoutId] = useState(ownerId);
  const [txId, setTxId] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const ask = () => fetch("/wallet/release", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ payout_id: payoutId }),
  });
  async function release() {
    let res = await ask();
    if (res.status === FACE_ID_NEEDED) {
      const face = await checkFaceId();
      if (!face.ok) return setNote(face.message);
      res = await ask();
    }
    setNote(res.ok ? "Payout release requested." : "Payout is still locked.");
  }
  async function reverse() {
    const res = await fetch("/wallet/reverse", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tx_id: txId, reason: "admin ledger reverse" }),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    setNote(res.ok ? "Sale reversed." : body?.error ?? "The reversal didn't go through. Nothing was changed.");
  }
  return (
    <div className="mt-4 grid gap-2">
      <label className="grid gap-1 text-[15px]">Payout id
        <input className="input min-h-12" value={payoutId} onChange={(e) => setPayoutId(e.target.value)} />
      </label>
      <Button type="button" disabled={!canRelease} onClick={() => void release()}>Release payout</Button>
      {isAdmin ? (
        <>
          <label className="grid gap-1 text-[15px]">Ledger tx id
            <input className="input min-h-12" value={txId} onChange={(e) => setTxId(e.target.value)} />
          </label>
          <Button type="button" variant="danger" onClick={() => void reverse()}>Reverse ledger</Button>
        </>
      ) : null}
      {note ? <p className="text-muted">{note}</p> : null}
    </div>
  );
}
