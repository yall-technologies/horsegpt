"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { mergeNewest } from "../domain/lay-out";
import type { ChatMessage, ChatUpdate, Pulse } from "../domain/types";

const SECOND = 1000;
type Start = { chat: string; list: ChatMessage[]; pulse: Pulse; canSend: string; shown: number; refreshSeconds: number; still?: boolean };

/** Keeps an open chat fresh: a small question every few seconds while the page is in view, and the newest messages only when something changed. */
export function useChat({ chat, list: firstList, pulse: firstPulse, canSend: firstCan, shown, refreshSeconds, still }: Start) {
  const [list, setList] = useState(firstList);
  const [pulse, setPulse] = useState(firstPulse);
  const [canSend, setCanSend] = useState(firstCan);
  const [more, setMore] = useState(firstList.length >= shown);
  const [trouble, setTrouble] = useState<"offline" | "older" | null>(null);
  const [loading, setLoading] = useState(false);
  const since = useRef(firstPulse.changed_at ?? "");

  const ask = useCallback(async (query: string): Promise<ChatUpdate | null> => {
    const r = await fetch(`/api/messages/${chat}?${query}`, { cache: "no-store" }).catch(() => null);
    return r?.ok ? r.json() as Promise<ChatUpdate> : null;
  }, [chat]);

  const refresh = useCallback(async (force = true) => {
    const r = await ask(`since=${encodeURIComponent(force ? "" : since.current)}`);
    if (!r) { setTrouble((t) => t ?? "offline"); return; }
    setTrouble((t) => (t === "offline" ? null : t));
    setPulse(r.pulse);
    since.current = r.pulse.changed_at ?? "";
    if (r.messages) { const newest = r.messages; setList((now) => mergeNewest(now, newest, newest.length < shown)); }
    if (r.canSend) setCanSend(r.canSend);
  }, [ask, shown]);

  const older = useCallback(async () => {
    const at = list[0]?.created_at;
    if (!at || loading) return;
    setLoading(true);
    const r = await ask(`before=${encodeURIComponent(at)}`);
    setLoading(false);
    setTrouble(r ? null : "older");
    if (!r?.messages) return;
    const back = r.messages;
    setMore(back.length >= shown);
    setList((now) => [...back.filter((m) => !now.some((n) => n.id === m.id)), ...now]);
  }, [ask, list, loading, shown]);

  /** I muted or unmuted someone here: older messages already on the screen follow at once. */
  const mark = useCallback((sender: string, muted: boolean) => setList((now) => now.map((m) => (m.sender === sender ? { ...m, muted } : m))), []);

  useEffect(() => {
    if (still) return;
    const look = () => { if (document.visibilityState === "visible") void refresh(false); };
    const timer = setInterval(look, refreshSeconds * SECOND);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", look); };
  }, [refresh, refreshSeconds, still]);

  return { list, pulse, canSend, more, trouble, loading, refresh, older, mark };
}
