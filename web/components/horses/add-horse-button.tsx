"use client";
import { useActionState } from "react";
import { addRegistryHorse, type AddState } from "@/app/(app)/horses/actions";
import { Button } from "@/components/ui";

export function AddHorseButton({ horse }: { horse: { ref: string; name: string; breed: string | null; color: string | null; sex: string | null; foaled: string | null } }) {
  const [s, action, pending] = useActionState<AddState, FormData>(addRegistryHorse, {});
  return (
    <form action={action} className="contents">
      {Object.entries(horse).map(([k, v]) => <input key={k} type="hidden" name={k} value={v ?? ""} />)}
      <Button type="submit" variant="primary" icon="plus" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Adding…" : "Add to my horses"}
      </Button>
      {s.error && <p role="alert" className="error-box basis-full">{s.error}</p>}
    </form>
  );
}
