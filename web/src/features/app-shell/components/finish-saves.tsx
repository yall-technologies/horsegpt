"use client";
import { useEffect } from "react";
import { savingFetch } from "../domain/saving-fetch";

/**
 * Nothing a member just tapped is lost when they leave the page fast: the save on its way finishes in the background,
 * and while more are waiting behind it the browser asks before closing or reloading the page.
 */
export function FinishSaves() {
  useEffect(() => {
    const real = window.fetch;
    let open = 0;
    const ask = (e: BeforeUnloadEvent) => { if (open > 0) e.preventDefault(); };
    const mine = savingFetch(real.bind(window), (step) => { open += step; });
    window.fetch = mine;
    window.addEventListener("beforeunload", ask);
    return () => {
      if (window.fetch === mine) window.fetch = real;
      window.removeEventListener("beforeunload", ask);
    };
  }, []);
  return null;
}
