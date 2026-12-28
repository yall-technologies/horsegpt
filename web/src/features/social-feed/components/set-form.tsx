import type { SetKind } from "@/lib/social-more";
import { buttonClass } from "@core/ui/button";
import { saveSet } from "../actions/save-set";
import { QuickForm } from "./quick-form";

const NAME_MAX = 80, ABOUT_MAX = 1000;
export const SET_LABEL: Record<SetKind, string> = { series: "Series", podcast: "Podcast", folder: "Shared folder" };

/** Makes a series, podcast or shared folder, or changes the one handed in. */
export function SetForm({ kinds, post, set }: { kinds: SetKind[]; post?: string; set?: { id: string; kind: SetKind; name: string; about: string | null } }) {
  const id = set?.id ?? "new";
  return (
    <QuickForm action={saveSet} hidden={{ post, set: set?.id, kind: set?.kind ?? (kinds.length === 1 ? kinds[0] : undefined) }} className="gap-3">
      {!set && kinds.length > 1 && <div className="field"><label htmlFor="set-kind">What is it?</label><select id="set-kind" name="kind" className="input min-h-12">{kinds.map((k) => <option key={k} value={k}>{SET_LABEL[k]}</option>)}</select></div>}
      <div className="field"><label htmlFor={`set-name-${id}`}>Name</label><input id={`set-name-${id}`} name="name" required maxLength={NAME_MAX} defaultValue={set?.name} placeholder="Colt diary" className="input min-h-12" /></div>
      <div className="field"><label htmlFor={`set-about-${id}`}>What it&rsquo;s about (optional)</label><textarea id={`set-about-${id}`} name="about" rows={2} maxLength={ABOUT_MAX} defaultValue={set?.about ?? ""} className="input py-3" /></div>
      <button type="submit" className={buttonClass("primary", "sm", "justify-self-start")}>{set ? "Save" : "Make it"}</button>
    </QuickForm>
  );
}
