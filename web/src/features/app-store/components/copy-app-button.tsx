"use client";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";
import { copyMadeApp } from "../actions/made-copy";
import { useAppCall } from "./use-app-call";

/** The member's own copy, to change as they like. It carries nobody's entries. */
export function CopyAppButton({ id }: { id: string }) {
  const router = useRouter();
  const { error, busy, run } = useAppCall();
  return (
    <div className="grid justify-items-start gap-2">
      <Button size="sm" disabled={busy} onClick={() => run(() => copyMadeApp(id), (copy) => router.push(`/apps/made/${copy}/edit`))}>{busy ? "Copying" : "Make my own copy"}</Button>
      {error && <p role="alert" className="error-box">{error}</p>}
    </div>
  );
}
