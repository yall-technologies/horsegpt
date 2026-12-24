"use client";
import { useEffect } from "react";
import { errorNote } from "./error-print";

/** Tells the server about an error on this screen. An error with a digest came from the server, which counted it already. */
export function useNoteError(error: Error & { digest?: string }): void {
  useEffect(() => {
    if (error.digest) return;
    errorNote(error, window.location.pathname)
      .then((note) => fetch("/api/errors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(note), keepalive: true }))
      .catch(() => undefined);
  }, [error]);
}
