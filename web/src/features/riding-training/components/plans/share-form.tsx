"use client";
import { useId } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, TextArea } from "@/components/care/fields";
import { planShareAction } from "../../actions/plan-share";
import { useRideAction } from "./use-ride-action";

export function SharePlan({ planId, shared, about }: { planId: string; shared: boolean; about: string | null }) {
  const id = useId();
  const [result, action, pending] = useRideAction(planShareAction);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="id" value={planId} />
      <input type="hidden" name="share" value={shared ? "0" : "1"} />
      <p className="text-[15px] text-muted">{shared ? "Other riders can find this plan and make their own copy." : "Sharing lets other riders see the plan's name, goal, your note and exercises, and copy it. Your horse and your log stay private."}</p>
      <Field label="About this plan (optional)" htmlFor={`${id}-about`}>
        <TextArea id={`${id}-about`} name="about" maxLength={500} defaultValue={about ?? ""} readOnly={shared} />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending} className="justify-self-start">{shared ? "Stop sharing" : "Share this plan"}</Button>
      <FormNote result={result} />
    </form>
  );
}
