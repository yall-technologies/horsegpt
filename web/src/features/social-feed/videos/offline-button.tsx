"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import type { OfflineCard } from "../domain/offline-video";
import { offlineSupported, removeOffline, saveOffline } from "./offline-store";
import { offlineChanged, useOfflineCopy } from "./use-offline-copy";
import { useBrowserValue } from "@core/ui/use-browser-value";

// "Save for offline": the video and its edit go onto this phone and play in the barn with no signal.
export function OfflineButton({ card, url }: { card: OfflineCard; url: string | null }) {
  const saved = useOfflineCopy(card.member, card.id) !== null;
  const can = useBrowserValue(offlineSupported, false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!can || (!url && !saved)) return null;
  const toggle = async () => {
    setBusy(true);
    setError(null);
    if (saved) await removeOffline(card.member, card.id);
    else if (url) {
      const r = await saveOffline({ ...card, savedAt: new Date().toISOString() }, url);
      if (!r.ok) setError(r.error);
    }
    offlineChanged();
    setBusy(false);
  };
  return (
    <div className="grid gap-1">
      <Button type="button" icon={saved ? "check" : "bookmark"} aria-pressed={saved} disabled={busy} onClick={() => void toggle()}>
        {busy ? (saved ? "Removing…" : "Saving to this phone…") : saved ? "Saved for offline" : "Save for offline"}
      </Button>
      {saved && !busy && <p className="text-[14.5px] text-muted">Plays with no signal. Tap again to remove it from this phone.</p>}
      {error && <p role="alert" className="text-[14.5px] text-error">{error}</p>}
    </div>
  );
}
