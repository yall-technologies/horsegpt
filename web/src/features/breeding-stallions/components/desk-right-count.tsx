import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure } from "@/components/breeding/bits";
import { Field, Select } from "@/components/care/fields";
import type { Breeding } from "@/lib/data/breeding-types";
import { countOnRight } from "../actions/count-on-right";
import type { Right } from "../domain/bookings-types";

export type CountedBreeding = Breeding & { breeding_right_id?: string | null; booking_state?: string | null };

/** Puts one of this season's bookings on a breeding right, or takes it off. */
export function DeskRightCount({ stallion, year, season, rights }: { stallion: string; year: number; season: CountedBreeding[]; rights: Right[] }) {
  const holder = (id: string | null | undefined) => rights.find((r) => r.id === id)?.holder_name;
  return (
    <Disclosure summary="Count a booking on a right">
      {!season.length ? <p className="text-muted">No bookings in {year} yet. Add one, then count it here.</p> : (
        <ActionForm action={countOnRight} submit="Save" hidden={{ stallion }}>
          <Field label="Booking" htmlFor="rc-booking"><Select id="rc-booking" name="booking">
            {season.map((b) => <option key={b.id} value={b.id}>{b.mare_name ?? "Mare"}{holder(b.breeding_right_id) ? ` (on ${holder(b.breeding_right_id)})` : ""}</option>)}</Select></Field>
          <Field label="Breeding right" htmlFor="rc-right"><Select id="rc-right" name="right" defaultValue="">
            <option value="">Not on a right</option>{rights.map((r) => <option key={r.id} value={r.id}>{r.holder_name}</option>)}</Select></Field>
        </ActionForm>
      )}
    </Disclosure>
  );
}
