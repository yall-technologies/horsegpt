"use client";
import { useState } from "react";
import { Icon } from "@/components/ui/icons";

// A possible result that needs the member's yes before it is tied to the horse. Saved through the API.
export function RecordQuestion({ recordId, id, text }: { recordId?: string; id: string; text: string }) {
  const [state, setState] = useState<"ask" | "saving" | "yes" | "no" | "error">("ask");
  async function answer(a: "yes" | "no") {
    if (!recordId) { setState(a); return; }
    setState("saving");
    const res = await fetch(`/api/records/${recordId}/results`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resultId: id, answer: a }),
    }).catch(() => null);
    setState(res?.ok ? a : "error");
  }
  return (
    <div className="mt-4 rounded-[14px] border border-gold-line bg-gold-soft p-3.5">
      <p className="text-[15.5px]">{text}</p>
      <div aria-live="polite">
        {state === "yes" && <p className="mt-2 flex items-center gap-2 font-semibold"><Icon name="check" className="text-ok" />Added, marked &quot;You confirmed&quot;.</p>}
        {state === "no" && <p className="mt-2 font-semibold">Left out. It won&apos;t be counted for this horse.</p>}
        {state === "error" && <p className="mt-2 font-semibold text-error">That didn&apos;t save. Check your signal and try again.</p>}
      </div>
      {(state === "ask" || state === "saving" || state === "error") && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={state === "saving"} onClick={() => answer("yes")}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-teal px-5 font-semibold text-white hover:bg-teal-dark disabled:opacity-60">
            <Icon name="check" />Yes, add it
          </button>
          <button type="button" disabled={state === "saving"} onClick={() => answer("no")}
            className="inline-flex min-h-12 items-center rounded-full border-[1.5px] border-line bg-card px-5 font-semibold hover:bg-soft disabled:opacity-60">
            No, another horse
          </button>
        </div>
      )}
    </div>
  );
}
