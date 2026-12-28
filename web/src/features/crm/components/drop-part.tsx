import { Fold } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { dropPerson } from "../actions/drop-person";
import type { Kept } from "../data/person";

export const DropPart = ({ kept }: { kept: Kept }) => (
  <Fold title="Take off the list">
    <p className="pb-3">Nothing is deleted. Their contact and notes are kept, and you can put them back any time.{kept.member_id ? " If they still follow and share contact, or are your client, they still show on the list, without notes or tags." : ""}</p>
    <DeskForm action={dropPerson} submit="Take them off" variant="danger" small hidden={{ person: kept.id, page: kept.page_id }} />
  </Fold>
);

export const BackPart = ({ kept }: { kept: Kept }) => (
  <div className="notice grid gap-3">
    <p>You took this person off your list. Their contact and notes are kept.</p>
    <DeskForm action={dropPerson} submit="Put them back" small hidden={{ person: kept.id, page: kept.page_id, back: "1" }} />
  </div>
);
