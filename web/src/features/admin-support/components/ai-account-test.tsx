"use client";
import { useId, useState, useTransition } from "react";
import { Button } from "@core/ui";
import { testAiAccountAction } from "../services/test-ai-account-action";

type Said = { ok: boolean; words: string };

/** Test connection: asks one saved model on this account one tiny question and says plainly how it went. */
export function AiAccountTest({ account, label, models }: { account: string; label: string; models: readonly { id: string; name: string }[] }) {
  const id = useId();
  const [model, setModel] = useState(models[0]?.id ?? "");
  const [said, setSaid] = useState<Said | null>(null);
  const [pending, start] = useTransition();
  if (models.length === 0) return <p className="hint">Add a model to test the connection.</p>;
  const test = () => start(async () => { setSaid(null); setSaid(await testAiAccountAction(account, model)); });
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <div className="field"><label htmlFor={`${id}-model`}>Model to test</label>
          <select id={`${id}-model`} className="input" value={model} onChange={(e) => { setModel(e.target.value); setSaid(null); }}>
            {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
        <Button type="button" variant="secondary" onClick={test} disabled={pending} aria-label={`Test connection to ${label}`}>{pending ? "Asking it…" : "Test connection"}</Button>
      </div>
      <div aria-live="polite">{said && <p className={said.ok ? "font-semibold text-ok" : "error-box"}>{said.words}</p>}</div>
    </div>
  );
}
