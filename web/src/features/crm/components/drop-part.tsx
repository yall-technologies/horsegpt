import { Fold } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { dropPerson } from "../actions/drop-person";
import type { Kept } from "../data/person";

export const DropPart = ({ kept }: { kept: Kept }) => (
  <Fold title="Take off the list">
    <p className="pb-3">Their notes are deleted for good.{kept.member_id ? " If they still follow and share contact, or are your client, they show on the list again without notes or tags." : ""}</p>
    <DeskForm action={dropPerson} submit="Take them off" variant="danger" small hidden={{ person: kept.id, page: kept.page_id }} />
  </Fold>
);
