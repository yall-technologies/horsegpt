"use client";
import { ReasonForm } from "@features/admin-support";
import { lookAgainAction } from "../services/look-again-action";

export function LookAgainForm() {
  return (
    <ReasonForm action={lookAgainAction} hidden={{}} rows={1}
      buttons={[{ value: "again", label: "Look at every page again" }]} />
  );
}
