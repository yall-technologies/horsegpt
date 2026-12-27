import { ActionForm } from "@/components/community/action-form";
import { Field, Select } from "@/components/care/fields";
import { saveSettings } from "../actions/save-settings";
import type { PlayerSettings } from "../data/me";

const Check = ({ name, label, on }: { name: string; label: string; on: boolean }) => (
  <label className="flex min-h-12 items-center gap-3">
    <input type="checkbox" name={name} defaultChecked={on} className="h-6 w-6 shrink-0 accent-teal" />
    <span>{label}</span>
  </label>
);

/** Who sees how I play, whether results stay hidden, and which notices I get. `soon` says whether close-to-post-time notices are on. */
export function GameSettings({ settings: s, soon }: { settings: PlayerSettings; soon: boolean }) {
  return (
    <section aria-labelledby="settings-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <h2 id="settings-h" className="text-[18px]">My settings</h2>
      <ActionForm action={saveSettings} submit="Save settings" hidden={!soon && s.tell_soon ? { tell_soon: "on" } : undefined}>
        <Field label="Who sees how you play" htmlFor="shows" hint="In a league you join, everyone in it always sees your name and your points there.">
          <Select id="shows" name="shows" defaultValue={s.shows} aria-describedby="shows-hint">
            <option value="members">Everybody on HorseGPT</option>
            <option value="friends">Friends</option>
            <option value="only_me">Only me</option>
          </Select>
        </Field>
        <Check name="hide_results" label="Hide results until I tap" on={s.hide_results} />
        <fieldset className="grid gap-1">
          <legend className="font-semibold">Tell me</legend>
          <p className="text-[15px] text-muted">These notices stay inside the app.</p>
          <Check name="tell_scored" label="When my picks get points" on={s.tell_scored} />
          <Check name="tell_scratched" label="When a horse I picked is scratched" on={s.tell_scratched} />
          <Check name="tell_entered" label="When a horse or rider I follow is entered" on={s.tell_entered} />
          {soon && <Check name="tell_soon" label="When a race I picked is about to start" on={s.tell_soon} />}
        </fieldset>
      </ActionForm>
    </section>
  );
}
