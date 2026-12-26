"use client";
import { ActionForm } from "@/components/community/action-form";
import { sendAskAction } from "../actions/send-ask";
import { ASK_REASONS, type AskReason } from "../domain/asks";

/** Ask the owner to show this horse's health records. The owner sees who asks and why. */
export function AskForm({ animalId }: { animalId: string }) {
  return (
    <ActionForm action={sendAskAction} submit="Ask the owner" hidden={{ horse: animalId }}>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Why do you want to see them?</legend>
        {(Object.keys(ASK_REASONS) as AskReason[]).map((key, i) => (
          <label key={key} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[10px] border border-line px-3 text-[16px] has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
            <input type="radio" name="why" value={key} defaultChecked={i === 0} className="h-5 w-5 accent-[#095751]" />{ASK_REASONS[key].label}
          </label>
        ))}
      </fieldset>
    </ActionForm>
  );
}
