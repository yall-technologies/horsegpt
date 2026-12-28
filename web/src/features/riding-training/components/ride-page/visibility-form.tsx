"use client";
import { useActionState, useId } from "react";
import { Button } from "@core/ui/button";
import { FormNote } from "@/components/care/fields";
import { VisibilitySelect } from "../ride/visibility-select";
import { rideVisibilityAction } from "../../actions/ride-visibility";
import type { FormResult } from "../../data/action-shared";
import type { Visibility } from "../../domain/ride-rules";

export function VisibilityForm({ logId, current }: { logId: string; current: Visibility | null }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(rideVisibilityAction, null);
  const id = useId();
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={logId} />
      <VisibilitySelect id={id} current={current} label="Who can see this ride" />
      <Button type="submit" size="sm" className="justify-self-start" disabled={pending}>Save who can see it</Button>
      <FormNote result={result} />
    </form>
  );
}
