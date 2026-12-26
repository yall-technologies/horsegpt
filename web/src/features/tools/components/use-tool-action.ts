"use client";
import { useActionState } from "react";
import { OFFLINE, type ToolResult } from "../actions/shared";

/** useActionState for a Tools server action, with a plain-words message when the network fails. */
export function useToolAction(action: (prev: ToolResult, f: FormData) => Promise<ToolResult>, onOk?: (r: NonNullable<ToolResult>) => void) {
  return useActionState<ToolResult, FormData>(async (prev, fd) => {
    let r: ToolResult;
    try { r = await action(prev, fd); } catch { r = { ok: false, message: OFFLINE }; }
    if (r?.ok) onOk?.(r);
    return r;
  }, null);
}
