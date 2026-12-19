"use client";
import { useId, useRef, useState } from "react";
import { buttonClass } from "@core/ui";

// Reply right from a message alert without opening the chat (BarnLine B-092). Used by the alerts list through
// Messages' public door; the same route answers the phone alert's Reply box.
export function QuickReply({ thread, name }: { thread: string; name: string }) {
  const id = useId();
  const clientId = useRef<string | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  async function send(form: HTMLFormElement) {
    const body = String(new FormData(form).get("body") ?? "").trim();
    if (!body || state === "sending") return;
    clientId.current ??= crypto.randomUUID();
    setState("sending");
    const res = await fetch("/api/messages/reply", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ thread, body, clientId: clientId.current }) }).catch(() => null);
    const out = (await res?.json().catch(() => null)) as { error?: string } | null;
    if (!res?.ok) { setError(out?.error ?? "Not sent. Check your signal and try again."); setState("error"); return; }
    clientId.current = null;
    form.reset();
    setState("sent");
  }
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void send(e.currentTarget); }}>
      <label htmlFor={id} className="sr-only">Reply to {name}</label>
      <input id={id} name="body" required placeholder={`Reply to ${name}`} className="input min-h-12 min-w-0 flex-1" />
      <button type="submit" disabled={state === "sending"} className={buttonClass("secondary", "md", "min-h-12")}>{state === "sending" ? "Sending…" : "Reply"}</button>
      {state === "sent" && <p role="status" className="w-full text-[14.5px] text-teal">Sent.</p>}
      {state === "error" && <p role="alert" className="w-full text-[14.5px]">{error}</p>}
    </form>
  );
}
