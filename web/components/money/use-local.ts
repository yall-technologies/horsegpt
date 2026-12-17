"use client";
import { useSyncExternalStore } from "react";

// Reads one localStorage value without an effect (empty on the server). set() writes it and tells every reader on the page.
const EVT = "hg-local-change";
const listen = (cb: () => void) => { window.addEventListener(EVT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); }; };
export function useLocal(key: string): [string | null, (v: string) => void] {
  const v = useSyncExternalStore(listen, () => { try { return localStorage.getItem(key); } catch { return null; } }, () => null);
  const set = (next: string) => { try { localStorage.setItem(key, next); } catch { /* private mode: it just won't stick */ } window.dispatchEvent(new Event(EVT)); };
  return [v, set];
}
