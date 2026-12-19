"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@core/supabase/client";

type State = { name: string; typing: boolean; online: boolean };
const TYPING_IDLE_MS = 4000;

// "Typing…" and "Online" for one conversation over its private live channel (dm:<thread>; members only, checked by
// the database). Nothing is stored and no message text is sent. Each member's own choices decide what they share.
export function LivePresence({ threadId, me, name, shareTyping, shareOnline }: {
  threadId: string; me: string; name: string; shareTyping: boolean; shareOnline: boolean;
}) {
  const [others, setOthers] = useState<State[]>([]);
  useEffect(() => {
    const sb = supabaseBrowser();
    const ch = sb.channel(`dm:${threadId}`, { config: { private: true, presence: { key: me } } });
    let typing = false;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const send = () => ch.track({ name, typing: shareTyping && typing, online: shareOnline });
    ch.on("presence", { event: "sync" }, () => {
      const all = ch.presenceState<State>();
      setOthers(Object.entries(all).filter(([k]) => k !== me).flatMap(([, v]) => v.slice(0, 1)));
    });
    ch.subscribe((s) => { if (s === "SUBSCRIBED" && (shareTyping || shareOnline)) void send(); });
    const box = document.querySelector<HTMLTextAreaElement>("textarea[name=body]");
    const onInput = () => {
      if (!shareTyping) return;
      if (!typing) { typing = true; void send(); }
      clearTimeout(idle);
      idle = setTimeout(() => { typing = false; void send(); }, TYPING_IDLE_MS);
    };
    box?.addEventListener("input", onInput);
    return () => { box?.removeEventListener("input", onInput); clearTimeout(idle); void sb.removeChannel(ch); };
  }, [threadId, me, name, shareTyping, shareOnline]);
  const typingNow = others.filter((o) => o.typing).map((o) => o.name);
  const online = others.filter((o) => o.online).length;
  if (typingNow.length === 0 && online === 0) return null;
  return (
    <p role="status" aria-live="polite" className="px-1 text-[14px] text-muted">
      {typingNow.length > 0 ? `${typingNow.join(", ")} ${typingNow.length === 1 ? "is" : "are"} typing…` : `${online} online now`}
    </p>
  );
}
