"use client";
import { useEffect } from "react";

/** On a phone an office's tabs run past the edge: this slides the open one into view. */
export function ShowTab({ label, current }: { label: string; current: string }) {
  useEffect(() => {
    document.querySelector(`nav[aria-label="${label}"] a[aria-current="page"]`)?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [label, current]);
  return null;
}
