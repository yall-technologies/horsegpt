"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { saveLayoutAction, type SaveResult } from "../../actions/save-layout";
import type { Layout } from "../../domain/arena";

/**
 * Saving, the unsaved warning and the check against a newer copy saved somewhere else. The action is told when this
 * screen last saw the layout saved; it writes nothing if the row has changed since.
 */
export function useLayoutSaving(id: string, layout: Layout, updatedAt: string) {
  const [saved, setSaved] = useState(layout);
  const [note, setNote] = useState<SaveResult | null>(null);
  const [busy, start] = useTransition();
  const seenAt = useRef(updatedAt);
  const running = useRef(false);
  const leaving = useRef(false);
  const dirty = layout !== saved;

  const save = useCallback((over = false) => {
    if (running.current) return;
    running.current = true;
    start(async () => {
      try {
        const r = await saveLayoutAction(id, layout, over ? null : seenAt.current);
        setNote(r);
        if (r.ok && r.updatedAt) { seenAt.current = r.updatedAt; setSaved(layout); }
      } catch {
        setNote({ ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." });
      } finally { running.current = false; }
    });
  }, [id, layout]);

  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => { if (dirty && !leaving.current) e.preventDefault(); };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  /** The member chose to drop their changes: don't warn on the way out. */
  const forget = useCallback(() => { leaving.current = true; }, []);
  return { note, setNote, busy, dirty, save, forget };
}
export type LayoutSaving = ReturnType<typeof useLayoutSaving>;
