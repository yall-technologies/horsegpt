import { ActionForm } from "@/components/community/action-form";
import { Field, Select } from "@/components/care/fields";
import { chooseFollow } from "../actions/choose-follow";
import type { Follow } from "../data/members";
import { TELL } from "../domain/news";

const HAS_RUNS = new Set<string>(["horse", "rider"]);
const Tick = ({ name, on, children }: { name: string; on: boolean; children: string }) => (
  <label className="flex min-h-12 cursor-pointer items-center gap-3 text-[16px]"><input type="checkbox" name={name} defaultChecked={on} className="h-5 w-5 accent-teal" />{children}</label>
);

/** What this follow tells me. */
export function FollowChoices({ f }: { f: Follow }) {
  return (
    <details className="rounded-[12px] border border-line px-4">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Choose what you hear<span className="sr-only"> about {f.name}</span></summary>
      <div className="grid gap-3 pb-4">
        <ActionForm key={`${f.tell}${f.quiet}${f.pinned}`} action={chooseFollow} hidden={{ id: f.id }} submit="Save" variant="secondary">
          {HAS_RUNS.has(f.kind) && <Field label="Which runs are news" htmlFor={`tell-${f.id}`}><Select id={`tell-${f.id}`} name="tell" defaultValue={f.tell}>{Object.entries(TELL).map(([k, words]) => <option key={k} value={k}>{words}</option>)}</Select></Field>}
          <div className="grid gap-1"><Tick name="quiet" on={f.quiet}>Hide the results until I tap to see them</Tick><Tick name="pinned" on={f.pinned}>Keep at the top</Tick></div>
        </ActionForm>
      </div>
    </details>
  );
}
