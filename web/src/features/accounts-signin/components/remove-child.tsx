"use client";
import { ConfirmButton } from "@core/ui";
import { buttonClass } from "@core/ui/button";
import { removeChildAction } from "../actions/remove-child-action";
import { CareForm } from "./care-form";

/** Taking a child rider off. It can't be undone, so it says what goes before the first tap. */
export function RemoveChild({ child, name }: { child: string; name: string }) {
  return (
    <CareForm action={removeChildAction} fields={{ child }} className="grid gap-3 border-t border-line pt-4">
      <p className="font-semibold"><span>Take off</span> <span>{name}</span></p>
      <p className="text-[15px] text-muted">Their rider page is deleted for good, and everything you agreed to for them is taken back.</p>
      <p className="text-[15px] text-muted">Their name stays in our records, where other members can&rsquo;t see it.</p>
      <ConfirmButton label="Take this child off" confirmLabel="Tap again to delete their rider page" className={buttonClass("danger", "md")} aria={`Take this child off ${name}`} />
    </CareForm>
  );
}
