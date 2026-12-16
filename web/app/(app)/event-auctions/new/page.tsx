import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActForm } from "@/components/events-extra/act-form";
import { addDays, todayIn } from "@/lib/care-dates";
import { myHorses } from "@/lib/data/event-auctions";
import { getTz } from "@/lib/tz";
import { createLotAction } from "../actions";

export const metadata: Metadata = { title: "List a lot" };

// List a horse or an item for online bidding.
export default async function NewLotPage() {
  const [horses, tz] = await Promise.all([myHorses(), getTz()]);
  const today = todayIn(tz);
  return (
    <div className="grid max-w-[900px] gap-4">
      <PageHeader title="List a lot" sub="Members bid until the time you set. HorseGPT takes no payment and no fee: you and the winner settle up yourselves." />
      <Card>
        <ActForm action={createLotAction} submit="List it">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="What you're selling" htmlFor="l-kind">
              <Select id="l-kind" name="kind" defaultValue="horse"><option value="horse">A horse</option><option value="item">Tack, a trailer or other item</option></Select>
            </Field>
            {horses.length > 0 && (
              <Field label="Which horse (optional)" hint="Links the lot to the horse's page" htmlFor="l-horse">
                <Select id="l-horse" name="horse" defaultValue="" aria-describedby="l-horse-hint"><option value="">Not linked</option>{horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select>
              </Field>
            )}
            <Field label="Title" htmlFor="l-title"><TextInput id="l-title" name="title" required maxLength={120} placeholder="For example: 2019 sorrel gelding, barrel prospect" /></Field>
            <Field label="Where it is" htmlFor="l-loc"><TextInput id="l-loc" name="location" maxLength={120} placeholder="Town and state" /></Field>
          </div>
          <Field label="Description" htmlFor="l-desc"><TextArea id="l-desc" name="description" maxLength={4000} placeholder="Age, training, health, what's included, how pickup works" /></Field>
          <Field label="Photos (up to 8)" hint="JPG, PNG or WebP, each under 10 MB" htmlFor="l-photos">
            <input id="l-photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-describedby="l-photos-hint" className="input min-h-14 py-3 md:min-h-12" />
          </Field>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Starting bid ($)" htmlFor="l-start"><TextInput id="l-start" name="starting" required inputMode="decimal" placeholder="1,000" /></Field>
            <Field label="Bid step ($)" hint="Each bid goes up by at least this" htmlFor="l-step"><TextInput id="l-step" name="step" required inputMode="decimal" defaultValue="50" aria-describedby="l-step-hint" /></Field>
            <Field label="Reserve ($, optional)" hint="It only sells at or above this. Bidders see whether it's met, not the amount." htmlFor="l-res">
              <TextInput id="l-res" name="reserve" inputMode="decimal" aria-describedby="l-res-hint" />
            </Field>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bidding opens" htmlFor="l-sd"><TextInput id="l-sd" name="startDay" type="date" defaultValue={today} min={today} /></Field>
              <Field label="At" htmlFor="l-st"><TextInput id="l-st" name="startTime" type="time" defaultValue="08:00" /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bidding ends" htmlFor="l-ed"><TextInput id="l-ed" name="endDay" type="date" required defaultValue={addDays(today, 7)} min={today} /></Field>
              <Field label="At" htmlFor="l-et"><TextInput id="l-et" name="endTime" type="time" defaultValue="20:00" /></Field>
            </div>
          </div>
          <Field label="Late bids add time" hint="Stops last-second sniping: a bid this close to the end pushes the end out by the same amount" htmlFor="l-soft">
            <Select id="l-soft" name="soft" defaultValue="2" aria-describedby="l-soft-hint">
              <option value="2">Yes, 2 minutes</option><option value="5">Yes, 5 minutes</option><option value="10">Yes, 10 minutes</option><option value="0">No, end on time</option>
            </Select>
          </Field>
        </ActForm>
      </Card>
    </div>
  );
}
