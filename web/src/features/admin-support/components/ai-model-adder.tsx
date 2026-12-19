"use client";
import { useId, useState, useTransition } from "react";
import { Button } from "@core/ui";
import { ReasonForm } from "@/components/admin/reason-form";
import { fetchAiModelsAction } from "../services/fetch-ai-models-action";
import { saveAiModelAction } from "../services/save-ai-model-action";

/** Adds models to one account: fetch its live list and tick some, or type a model id by hand. No fixed dropdown. */
export function AiModelAdder({ account, baseUrl, have }: { account: string; baseUrl: string; have: readonly string[] }) {
  const id = useId();
  const [list, setList] = useState<string[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fetchList = () => start(async () => {
    const r = await fetchAiModelsAction(account, baseUrl);
    if (r.ok) { setList(r.models.filter((m) => !have.includes(m))); setNote(null); } else { setList(null); setNote(r.reason); }
  });
  return (
    <div className="grid gap-3">
      <div><Button type="button" variant="secondary" onClick={fetchList} disabled={pending}>{pending ? "Asking the account…" : "Fetch models from this account"}</Button></div>
      {note && <p role="alert" className="error-box">{note}</p>}
      <ReasonForm action={saveAiModelAction} hidden={{ account }} idPrefix={id} rows={1} buttons={[{ value: "add", label: "Add models", variant: "primary" }]}>
        {list && (list.length === 0 ? <p className="text-[15px] text-muted">Every model on this account is already added.</p> : (
          <fieldset className="grid max-h-64 gap-1 overflow-y-auto rounded-[12px] border border-line p-3">
            <legend className="text-[14px] font-semibold">Models this account offers</legend>
            {list.map((m) => (
              <label key={m} className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" name="pick" value={m} className="size-5" />{m}</label>
            ))}
          </fieldset>
        ))}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="field"><label htmlFor={`${id}-model`}>Or type a model id</label>
            <input id={`${id}-model`} name="model_id" className="input" autoCapitalize="none" autoCorrect="off" placeholder="gemma4:31b" /></div>
          <div className="field"><label htmlFor={`${id}-img`}>Reads photos and papers</label>
            <select id={`${id}-img`} name="reads_images" className="input" defaultValue="false"><option value="false">No</option><option value="true">Yes</option></select></div>
        </div>
      </ReasonForm>
    </div>
  );
}
