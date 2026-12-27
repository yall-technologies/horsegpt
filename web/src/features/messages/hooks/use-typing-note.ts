"use client";
import { useCallback, useRef } from "react";
import { TYPING_TELL_MS } from "../config/ui";
import { tellTyping } from "../actions/tell-typing";

/** Tells the others someone is writing, at most once every few seconds. */
export function useTypingNote(chat: string) {
  const at = useRef(0);
  return useCallback(() => {
    if (Date.now() - at.current < TYPING_TELL_MS) return;
    at.current = Date.now();
    void tellTyping(chat).catch(() => undefined);
  }, [chat]);
}
