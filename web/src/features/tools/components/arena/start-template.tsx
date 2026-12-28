"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { Note } from "@/components/riding/dialog";
import { createLayoutAction } from "../../actions/create-layout";

/** One button that makes a new layout from a template and opens it. */
export function StartTemplate({ template, label }: { template: string; label: string }) {
  const [r, action, pending] = useActionState(createLayoutAction, null);
  return (
    <form action={action} className="grid justify-items-start gap-2">
      <input type="hidden" name="template" value={template} />
      <Button type="submit" icon="plus" disabled={pending}>{label}</Button>
      <Note r={r} />
    </form>
  );
}
