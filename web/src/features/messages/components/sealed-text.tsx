"use client";
import { useEffect, useState } from "react";
import { unseal, type PublicJwk } from "../domain/sealed-crypto";
import { loadDeviceKey } from "./sealed-key-store";

// The words of one sealed message, opened on this device. Other devices (and HorseGPT) only see the locked box.
export function SealedText({ me, box, keys }: { me: string; box: string; keys: { id: string; jwk: PublicJwk }[] }) {
  const [text, setText] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void (async () => {
      const mine = await loadDeviceKey(me).catch(() => undefined);
      const from = (JSON.parse(box) as { from?: string }).from;
      const out = mine ? await unseal(box, mine, keys.find((k) => k.id === from)?.jwk) : null;
      if (live) setText(out);
    })().catch(() => live && setText(null));
    return () => { live = false; };
  }, [me, box, keys]);
  if (text === undefined) return <p className="text-muted">Opening…</p>;
  if (text === null) return <p className="text-muted">Locked. Open this chat on the device it was sent to.</p>;
  return <p className="whitespace-pre-line break-words">{text}</p>;
}
