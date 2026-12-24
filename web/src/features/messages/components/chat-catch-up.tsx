"use client";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { useCatchUp } from "@core/net/use-catch-up";

const SLOW_CHECK = 60;
type Mark = { mark: string; every_seconds: number };

/** Keeps an open chat, or the inbox when no chat is named, current: the page is read again only when its mark changed. */
export function ChatCatchUp({ chat = null, shown }: { chat?: string | null; shown: Mark | null }) {
  const router = useRouter();
  const asked = useRef<string | null>(null);
  useCatchUp(async () => {
    const r = await fetch(`/api/messages/mark${chat ? `?chat=${chat}` : ""}`, { cache: "no-store" });
    if (!r.ok) return;
    const { mark } = (await r.json()) as Mark;
    if (mark === shown?.mark || mark === asked.current) return;
    asked.current = mark;
    router.refresh();
  }, shown?.every_seconds ?? SLOW_CHECK);
  return null;
}
