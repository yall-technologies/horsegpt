"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "@core/i18n/client";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const noop = () => () => {};
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as { standalone?: boolean }).standalone);

// Android Chrome, Edge and laptop Chrome offer an install prompt; this shows our own Install button for it.
// iPhone Safari has no prompt, so the written steps on the page do the job there.
export function InstallButton() {
  const t = useT();
  const [ev, setEv] = useState<InstallEvent | null>(null);
  const [done, setDone] = useState(false);
  const installed = useSyncExternalStore(noop, standalone, () => false);
  const state = installed ? "installed" : done ? "done" : "idle";
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setEv(e as InstallEvent); };
    const onInstalled = () => { setEv(null); setDone(true); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (state !== "idle") return <p role="status" className="notice font-semibold">{t(state === "installed" ? "install.installed" : "install.done")}</p>;
  if (!ev) return null;
  return (
    <button type="button" className="btn btn-primary justify-self-start"
      onClick={async () => { await ev.prompt(); const c = await ev.userChoice; setEv(null); if (c.outcome === "accepted") setDone(true); }}>
      {t("install.button")}
    </button>
  );
}
