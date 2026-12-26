"use client";
import { ReasonForm } from "@features/admin-support";
import { readAgainAction } from "../services/read-again-action";

export function PutBackForm({ job }: { job: string }) {
  return (
    <ReasonForm action={readAgainAction} hidden={{ job }} rows={1}
      buttons={[{ value: "again", label: "Put back in line" }]} />
  );
}
