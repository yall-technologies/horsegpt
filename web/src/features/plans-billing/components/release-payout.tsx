"use client";
import { useState } from "react";
import { checkFaceId } from "@features/accounts-signin";
import { Button } from "@core/ui";

const FACE_ID_NEEDED = 403;

/** Lets go of a payout that passed every check. The server asks for Face ID first when Admin has that rule on. */
export function ReleasePayout({ payoutId }: { payoutId: string }) {
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = () => fetch("/wallet/release", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ payout_id: payoutId }) });
  async function release() {
    let res = await ask();
    if (res.status === FACE_ID_NEEDED) {
      const face = await checkFaceId();
      if (!face.ok) return face.message;
      res = await ask();
    }
    return res.ok ? "Done. Your payout is cleared to go out." : "It didn't go through. Your payout is still being checked.";
  }
  async function tap() {
    setBusy(true);
    setNote(await release().catch(() => "It didn't go through. Check your signal and try again."));
    setBusy(false);
  }
  return (
    <div className="grid justify-items-start gap-2">
      <Button variant="primary" disabled={busy} onClick={() => void tap()}>{busy ? "Checking…" : "Get paid"}</Button>
      {note && <p role="status">{note}</p>}
    </div>
  );
}
