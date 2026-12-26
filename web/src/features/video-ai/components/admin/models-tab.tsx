import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { videoModels } from "../../data/admin-video";
import { setModelAction } from "../../actions/admin-model-set";
import { ReasonForm } from "./reason-form";
import { CARD, Check, LoadFailed } from "./parts";

export async function ModelsTab() {
  const { rows, failed } = await videoModels();
  if (failed) return <LoadFailed />;
  return (
    <div className="grid gap-4">
      <p className="text-[15px]">A model runs only when its licence is cleared, the proof is written down and it is turned on. Taking the proof away means it can&apos;t stay cleared or on.</p>
      {!rows.length && <EmptyState icon="video" title="No video models" body="Models are added with a database change. Ask the developer." />}
      <ul className="grid gap-3">
        {rows.map((m) => (
          <li key={m.id} className={CARD}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="long-text text-[17px]">{m.name}</h2>
              <Badge tone={m.enabled ? "ok" : "neutral"}>{m.enabled ? "On" : "Off"}</Badge>
              <Badge tone={m.cleared ? "ok" : "warn"}>{m.cleared ? "Licence cleared" : "Not cleared"}</Badge>
            </div>
            <p className="text-[15px] text-muted">{m.used_for}</p>
            {m.licence_url?.startsWith("https://") && (
              <a href={m.licence_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center justify-self-start">Read the licence</a>
            )}
            <ReasonForm action={setModelAction} hidden={{ id: m.id }} done="The model is saved." buttons={[{ label: "Save" }]}>
              <Field label="Licence" htmlFor={`${m.key}-licence`}><TextInput id={`${m.key}-licence`} name="licence" defaultValue={m.licence} required maxLength={80} /></Field>
              <Field label="Proof that the licence allows our use" htmlFor={`${m.key}-proof`}><TextArea id={`${m.key}-proof`} name="proof" defaultValue={m.proof ?? ""} maxLength={2000} /></Field>
              <Check label="The licence is cleared" name="cleared" defaultChecked={m.cleared} />
              <Check label="Turned on" name="enabled" defaultChecked={m.enabled} />
            </ReasonForm>
          </li>
        ))}
      </ul>
    </div>
  );
}
