"use client";
import { useActionState } from "react";
import { reactivateAction, type ReState } from "../actions/reactivate";
import { Button } from "@/components/ui";

export function ReactivateForm() {
  const [s, run, pending] = useActionState<ReState>(reactivateAction, {});
  return (
    <form action={run} className="grid gap-3">
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">{pending ? "Reactivating…" : "Reactivate my account"}</Button>
    </form>
  );
}
