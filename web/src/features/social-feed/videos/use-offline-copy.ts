"use client";
import { useEffect, useState } from "react";
import { offlineFile } from "./offline-store";

export const OFFLINE_CHANGED = "corral-offline-changed";
export const offlineChanged = () => window.dispatchEvent(new Event(OFFLINE_CHANGED));

// The saved copy of one video on this phone, as a playable address, kept current when it is saved or removed.
export function useOfflineCopy(member: string | undefined, id: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!member) return;
    let live = true;
    let made: string | null = null;
    const load = () => offlineFile(member, id).then((blob) => {
      if (!live) return;
      if (made) URL.revokeObjectURL(made);
      made = blob ? URL.createObjectURL(blob) : null;
      setUrl(made);
    }).catch(() => {});
    void load();
    window.addEventListener(OFFLINE_CHANGED, load);
    return () => { live = false; window.removeEventListener(OFFLINE_CHANGED, load); if (made) URL.revokeObjectURL(made); };
  }, [member, id]);
  return url;
}
