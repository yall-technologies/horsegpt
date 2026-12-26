"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { memberLookEndAction } from "../services/member-look-end-action";
import type { FormState } from "./reason-form";

export function EndLook({ look }: { look: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(memberLookEndAction, {});
  if (s.done) return <p role="status" className="font-semibold">{s.done}</p>;
  return (
    <form action={run} className="grid justify-items-start gap-2">
      <input type="hidden" name="look" value={look} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <Button type="submit" variant="danger" disabled={pending}>{pending ? "Ending…" : "End this look"}</Button>
    </form>
  );
}
