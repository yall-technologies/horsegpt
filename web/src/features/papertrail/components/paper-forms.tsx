import type { PaperForm, PaperKind } from "../server/read-papers";
import { PaperFormEditor } from "./paper-form-editor";

const SUMMARY = "cursor-pointer py-3 font-semibold break-words";

/** Every kind of paper and the lines it has. Each one opens to change it. */
export function PaperForms({ forms, kinds, failed }: { forms: PaperForm[]; kinds: PaperKind[]; failed: boolean }) {
  return (
    <section aria-labelledby="paper-forms" className="mt-6 grid gap-2">
      <h2 id="paper-forms" className="text-[19px]">What each kind of paper has</h2>
      {failed ? <p role="alert" className="error-box">The kinds of paper couldn&rsquo;t load.</p> : (
        <>
          {forms.length === 0 && <p className="text-muted">No kinds of paper yet.</p>}
          {forms.map((form) => (
            <details key={form.id} className="rounded-[12px] border border-line px-3">
              <summary className={SUMMARY}>
                {form.name} · {kinds.find((k) => k.code === form.record_type)?.label ?? "Kind not known"} · {form.active ? "On" : "Off"} · Version {form.version} · Lines: {form.fields.length}
              </summary>
              <div className="pb-3"><PaperFormEditor form={form} kinds={kinds} /></div>
            </details>
          ))}
          <details className="rounded-[12px] border border-line px-3">
            <summary className={SUMMARY}>New kind of paper</summary>
            <div className="pb-3"><PaperFormEditor kinds={kinds} /></div>
          </details>
        </>
      )}
    </section>
  );
}
