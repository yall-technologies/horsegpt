"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { saveOwnKey, type SaveState } from "../actions/save-own-key";
import { deleteOwnKey } from "../actions/delete-own-key";
import type { OwnKeyStatus } from "../domain/own-key-form";

const field = "mt-1 block min-h-12 w-full rounded-[12px] border border-line bg-card px-3 text-base focus-visible:outline focus-visible:outline-3 focus-visible:outline-teal";
const CAPS = [["supports_tools", "Can use tools"], ["supports_vision", "Can read photos"], ["supports_json", "Can answer in JSON"]] as const;

// Settings > AI: use your own AI key. The key box is write-only: after saving, only its last 4 show.
export function OwnKeyCard({ status }: { status: OwnKeyStatus }) {
  const [state, save, saving] = useActionState<SaveState, FormData>(saveOwnKey, {});
  const last4 = state.last4 ?? (status.hasKey ? status.last4 : null);
  return (
    <section id="own-ai-key" aria-labelledby="h-own-key" className="rounded-[16px] border border-line bg-card p-4 md:p-6">
      <h2 id="h-own-key" className="mb-1">Use your own AI key</h2>
      <p className="text-[15px] text-muted">Your key is locked on our server and never shown again. Your own provider bills you for these answers.</p>
      {last4 && <p className="mt-3 text-[15px] text-teal" aria-live="polite">Key saved, ending in {last4}.</p>}
      <form action={save} className="mt-4 grid gap-4">
        <label className="block font-semibold">Provider
          <select name="kind" defaultValue={status.hasKey ? status.kind : "anthropic"} className={field}>
            <option value="anthropic">Anthropic</option><option value="gemini">Google Gemini</option>
            <option value="openai-compat">OpenAI-compatible</option><option value="byok-custom">My own address</option>
          </select>
        </label>
        <label className="block font-semibold">Address (only for OpenAI-compatible or your own)
          <input name="base_url" type="url" inputMode="url" placeholder="https://" defaultValue={status.hasKey ? status.baseUrl ?? "" : ""} className={field} />
        </label>
        <label className="block font-semibold">Model name
          <input name="model" required defaultValue={status.hasKey ? status.model : ""} className={field} />
        </label>
        <label className="block font-semibold">API key
          <input name="api_key" type="password" required autoComplete="off" placeholder={last4 ? `•••• ${last4}` : ""} className={field} />
        </label>
        <fieldset className="space-y-2">
          {CAPS.map(([name, label]) => (
            <label key={name} className="flex min-h-12 items-center gap-3"><input type="checkbox" name={name} className="size-5" />{label}</label>
          ))}
          <label className="block font-semibold">Longest input (tokens)
            <input name="max_context" type="number" inputMode="numeric" min={1} required className={field} />
          </label>
        </fieldset>
        {state.error && <p role="alert" className="text-[15px] text-red-700">{state.error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save key"}</Button>
          {last4 && <Button type="button" variant="secondary" onClick={() => void deleteOwnKey()}>Remove key</Button>}
        </div>
      </form>
    </section>
  );
}
