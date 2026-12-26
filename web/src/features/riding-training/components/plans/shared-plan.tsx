"use client";
import { useId } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, Select } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { planCopyAction } from "../../actions/plan-copy";
import { useRideAction } from "./use-ride-action";

/** Makes my own copy of a shared plan, for a horse or for me. */
export function UsePlan({ planId, title, subject, horses }: { planId: string; title: string; subject: "horse" | "rider"; horses: { id: string; name: string }[] }) {
  const id = useId();
  const [result, action, pending] = useRideAction(planCopyAction);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={planId} />
      <Field label="Use it for" htmlFor={`${id}-horse`}>
        <Select id={`${id}-horse`} name="horse" defaultValue={subject === "horse" ? horses[0]?.id ?? "" : ""}>
          <option value="">Me</option>
          <HorseOptions horses={horses} />
        </Select>
      </Field>
      <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Copying…" : <>Use this plan<span className="sr-only">: {title}</span></>}</Button>
      <FormNote result={result} />
    </form>
  );
}
