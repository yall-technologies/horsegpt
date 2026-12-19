"use client";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

const KEY = "hg_my_horses_outbox";
type Op = { op: string; kind: string; made_at: string; fields: Record<string, string> };
const read = (): Op[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Op[]; } catch { return []; } };
const write = (ops: Op[]) => localStorage.setItem(KEY, JSON.stringify(ops));
const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb); window.addEventListener("offline", cb);
  return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); };
};

async function flush(): Promise<number> {
  const ops = read();
  if (!ops.length || !navigator.onLine) return ops.length;
  const r = await fetch("/api/my-horses/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ops }) }).catch(() => null);
  if (!r?.ok) return ops.length;
  const done = new Set(((await r.json()) as { results: { op: string }[] }).results.map((x) => x.op));
  const left = read().filter((o) => !done.has(o.op));
  write(left);
  return left.length;
}

// Offline outbox for a My Horses form: with no signal, a submit is kept on this phone with an id made here and sent
// when the signal is back (a repeat never saves twice). Text fields only; photos wait for signal.
export function OfflineOutbox({ kind, children }: { kind: string; children: ReactNode }) {
  const [waiting, setWaiting] = useState(0);
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  useEffect(() => {
    const send = () => { void flush().then(setWaiting); };
    send();
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, []);
  const onSubmit = (e: React.FormEvent<HTMLDivElement>) => {
    if (navigator.onLine || !(e.target instanceof HTMLFormElement)) return;
    e.preventDefault();
    e.stopPropagation();
    const fields: Record<string, string> = {};
    new FormData(e.target).forEach((v, k) => { if (typeof v === "string") fields[k] = v; });
    write([...read(), { op: crypto.randomUUID(), kind, made_at: new Date().toISOString(), fields }]);
    setWaiting(read().length);
  };
  return (
    <div onSubmitCapture={onSubmit}>
      {(!online || waiting > 0) && (
        <p role="status" className="notice mb-3">
          {waiting > 0 ? `${waiting} ${waiting === 1 ? "change is" : "changes are"} saved on this phone and will send when you have signal.` : "No signal. Changes you save stay on this phone and send when you have signal."}
        </p>
      )}
      {children}
    </div>
  );
}
