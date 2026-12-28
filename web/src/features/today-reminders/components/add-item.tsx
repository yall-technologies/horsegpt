"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/riding/dialog";
import { Button, type ButtonVariant } from "@core/ui/button";
import type { FormChoices } from "../data/item-types";
import { ItemForm } from "./item-form/item-form";
import type { StartValues } from "./item-form/start-values";
import { say } from "./undo-bar";

/** "Add a date" on any screen: the full form in a sheet, then one line saying what was saved. */
export function AddItem({ start, choices, alertsMax, label = "Add a date", variant = "primary", className, startOpen = false }: {
  start: StartValues; choices: FormChoices; alertsMax: number; label?: string; variant?: ButtonVariant; className?: string; startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const router = useRouter();
  return (
    <>
      <Button size="sm" variant={variant} icon="plus" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}>{label}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={label}>
        <ItemForm start={start} choices={choices} alertsMax={alertsMax} onSaved={(r) => { setOpen(false); say(r); router.refresh(); }} />
      </Dialog>
    </>
  );
}
