"use client";
import { useActionState } from "react";
import type { ToolResult } from "@/app/(app)/tools/actions";

export const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again when you're back online.";

/** useActionState for a Tools server action, with a plain-words message when the network fails. */
export function useToolAction(action: (prev: ToolResult, f: FormData) => Promise<ToolResult>, onOk?: (r: NonNullable<ToolResult>) => void) {
  return useActionState<ToolResult, FormData>(async (prev, fd) => {
    let r: ToolResult;
    try { r = await action(prev, fd); } catch { r = { ok: false, message: OFFLINE }; }
    if (r?.ok) onOk?.(r);
    return r;
  }, null);
}
