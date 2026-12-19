"use client";
import { useState } from "react";

// Copies a link to this site (path), or plain text when text is given.
export function CopyButton({ path, text, label }: { path?: string; text?: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn btn-secondary justify-self-start"
      onClick={async () => { await navigator.clipboard.writeText(text ?? `${window.location.origin}${path ?? "/"}`); setDone(true); }}>
      {done ? "Copied" : label}
    </button>
  );
}
