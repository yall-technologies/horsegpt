"use client";
import { useState } from "react";

export function CopyButton({ path, label }: { path: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn btn-secondary justify-self-start"
      onClick={async () => { await navigator.clipboard.writeText(`${window.location.origin}${path}`); setDone(true); }}>
      {done ? "Copied" : label}
    </button>
  );
}
