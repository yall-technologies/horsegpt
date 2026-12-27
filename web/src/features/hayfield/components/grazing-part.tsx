import { Field as Box, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { daysBetween, shortDate } from "@/lib/care-dates";
import { facts } from "@core/forms/show";
import { SureForm } from "@core/ui/sure-form";
import { removeHayRow } from "../actions/remove";
import { endGrazing } from "../actions/end-grazing";
import { saveGrazing } from "../actions/save-grazing";
import { ANIMALS, FIELD } from "../config/limits";
import { grassDays } from "../domain/grass";
import type { OneField } from "../services/load-field";
import { MoreBox } from "@core/ui/more-box";

/** Animals on and off one field, and how long the grass should last. */
export function GrazingPart({ d: { f, grazing, rules, today, state, mayEdit } }: { d: OneField }) {
  return (
    <section className="grid gap-3" aria-labelledby="grazing-title">
      <h2 id="grazing-title">Grazing</h2>
      {(state.keepOff && !state.on) && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2 font-semibold">A product label says keep animals off until {shortDate(state.keepOff, today)}.</p>}
      {mayEdit && <MoreBox title="Put animals on">
        <ActionForm action={saveGrazing} submit="Put them on" hidden={{ field_id: f.id }} className="gap-4">
          <Box label="Animals" htmlFor="graze-kind"><Select id="graze-kind" name="animal_kind">{Object.entries(ANIMALS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
          <Box label="How many" htmlFor="graze-head"><TextInput id="graze-head" name="head" inputMode="numeric" required /></Box>
          <Box label="Group name" htmlFor="graze-name"><TextInput id="graze-name" name="group_name" maxLength={FIELD.name} placeholder="Mares" /></Box>
          <Box label="Day they went in" htmlFor="graze-in"><TextInput id="graze-in" type="date" name="in_on" required defaultValue={today} /></Box>
          <Box label="Average weight in pounds" htmlFor="graze-lb" hint={`Blank uses ${rules.grass.horseLb.toLocaleString("en-US")} lb.`}><TextInput id="graze-lb" name="average_lb" inputMode="decimal" /></Box>
          <Box label="Grass height in inches" htmlFor="graze-grass" hint="With this and the acres, the page works out how long the grass should last."><TextInput id="graze-grass" name="grass_in" inputMode="decimal" /></Box>
        </ActionForm>
      </MoreBox>}
      {grazing.length === 0 && <p className="text-muted">No grazing written down yet.</p>}
      <ul className="grid gap-3">
        {grazing.map((g) => {
          const days = g.out_on ? null : grassDays({ acres: f.acres, heightIn: g.grass_in, head: g.head, lb: g.average_lb }, rules.grass);
          const gone = daysBetween(g.in_on, g.out_on ?? today);
          return (
            <li key={g.id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
              <p className="font-semibold long-text">{g.head} {g.group_name}</p>
              <p className="text-[15px] text-muted">{g.out_on ? `${shortDate(g.in_on, today)} to ${shortDate(g.out_on, today)}` : `On since ${shortDate(g.in_on, today)}`} · {facts(gone === 1 ? "1 day" : `${Math.max(0, gone)} days`, g.grass_in !== null && `${g.grass_in} in. going in`, g.grass_out !== null && `${g.grass_out} in. coming off`)}</p>
              {days !== null && <p className="text-[15px]">About {days} days of grass when they went in{days > gone ? `, ${days - gone} left` : ". Time to look at the field"}. This is an estimate: {rules.grass.lbInch} lb an acre for each inch above {rules.grass.leaveIn} inches, with {rules.grass.usePct}% of it eaten. Look at the grass before you decide.</p>}
              {!g.out_on && mayEdit && (
                <MoreBox title="Take them off">
                  <ActionForm action={endGrazing} submit="They're off" hidden={{ id: g.id, in_on: g.in_on }}>
                    <Box label="Day they came off" htmlFor={`out-${g.id}`}><TextInput id={`out-${g.id}`} type="date" name="out_on" required defaultValue={today} /></Box>
                    <Box label="Grass height in inches" htmlFor={`outgrass-${g.id}`}><TextInput id={`outgrass-${g.id}`} name="grass_out" inputMode="decimal" /></Box>
                  </ActionForm>
                </MoreBox>
              )}
              {mayEdit && <SureForm action={removeHayRow} hidden={{ id: g.id, what: "grazing" }} label="Remove" sure="Tap again to remove" />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
