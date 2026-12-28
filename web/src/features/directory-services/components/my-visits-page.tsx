import { HorseOptions } from "@/components/horses/horse-options";
import { Tabs } from "@core/ui/tabs";
import { LoadFailed } from "@/components/social/states";
import { keepVisit } from "../actions/keep-visit";
import { myHorseNames } from "../data/pages";
import { bizTerms } from "../data/terms";
import { visitsOf } from "../data/work";
import { BizForm } from "./biz-form";
import { PickField } from "./fields";
import { BizFrame, Quiet } from "./frame";
import { ASK_TABS } from "./my-asks-page";
import { VisitCard } from "./visit-card";

/** What my pros wrote up and shared. One tap puts it in the horse's own records, with the next visit's date. */
export async function MyVisitsPage() {
  const [list, terms, horses] = await Promise.all([visitsOf(null), bizTerms(), myHorseNames()]);
  return (
    <BizFrame title="My requests and jobs" back={{ href: "/directory", label: "Find a pro" }}>
      <Tabs label="Requests and jobs" current="visits" items={ASK_TABS} />
      {list.state === "error" ? <LoadFailed what="your visits" href="/directory/asks/visits" /> : list.rows.length === 0 ? <Quiet>Nothing shared yet. When your farrier, trainer or vet shares a visit, it shows here and you can add it to your horse&rsquo;s records.</Quiet> : (
        <ul className="grid gap-3" aria-label="Visits shared with me">
          {list.rows.map((v) => (
            <VisitCard key={v.id} v={v} links={list.links} terms={terms} business={false}>
              {v.kept_at ? <p className="font-semibold text-ok">In your horse&rsquo;s records</p> : horses.length === 0 ? <p className="text-muted">Add your horse first, then you can keep this in its records.</p>
                : <BizForm action={keepVisit} submit="Add to my horse's records" hidden={{ visit: v.id }} variant="secondary" after="done"><PickField label="Which horse" name="animal" defaultValue={v.animal_id ?? horses.find((h) => h.name === v.horse_name)?.id ?? horses[0]?.id}><HorseOptions horses={horses} /></PickField></BizForm>}
            </VisitCard>
          ))}
        </ul>
      )}
    </BizFrame>
  );
}
