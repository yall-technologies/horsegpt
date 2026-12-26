"use client";
import { useActionState, useRef } from "react";
import { OFFLINE, type ToolResult } from "../domain/form";

/** useActionState for a Tools server action: a plain-words message when the network fails, and a second tap while it is
 *  still sending is ignored, so nothing is saved twice. */
export function useToolAction(action: (prev: ToolResult, f: FormData) => Promise<ToolResult>, onOk?: (r: NonNullable<ToolResult>) => void) {
  const busy = useRef(false);
  const [result, dispatch, pending] = useActionState<ToolResult, FormData>(async (prev, fd) => {
    let r: ToolResult;
    try { r = await action(prev, fd); } catch { r = { ok: false, message: OFFLINE }; }
    busy.current = false;
    if (r?.ok) onOk?.(r);
    return r;
  }, null);
  const send = (fd: FormData) => {
    if (busy.current) return;
    busy.current = true;
    dispatch(fd);
  };
  return [result, send, pending] as const;
}
