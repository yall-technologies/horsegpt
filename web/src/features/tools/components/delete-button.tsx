"use client";
import { ConfirmButton } from "@core/ui/confirm-button";
import type { ToolResult } from "../domain/form";
import { useToolAction } from "./use-tool-action";

/** Delete or remove one saved row: the second tap does it, and a failure is said out loud. */
export function DeleteButton({ action, id, label, confirmLabel, name }: {
  action: (prev: ToolResult, f: FormData) => Promise<ToolResult>; id: string; label: string; confirmLabel: string; name: string;
}) {
  const [result, send] = useToolAction(action);
  return (
    <form action={send} className="grid gap-1">
      <input type="hidden" name="id" value={id} />
      <ConfirmButton label={label} confirmLabel={confirmLabel} aria={`${label} ${name}`} className="min-h-12 rounded-[12px] border-[1.5px] border-line bg-card px-4 text-[15px] font-semibold text-error hover:bg-error-soft" />
      <p role="alert" className="text-[14px] text-error">{result && !result.ok ? result.message : ""}</p>
    </form>
  );
}
