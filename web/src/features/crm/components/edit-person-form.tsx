import { Fragment } from "react";
import { DeskForm } from "@core/desk/desk-form";
import { TickField } from "@core/desk/fields";
import { savePerson } from "../actions/save-person";
import type { Kept } from "../data/person";
import { FollowUpFields } from "./follow-up-fields";
import { PersonFields } from "./person-fields";

/** The boxes start over when what is saved changes (a merge, a note), so an old value is never sent back. */
export function EditPersonForm({ kept }: { kept: Kept }) {
  const { next_on, next_what, ...rest } = kept;
  return (
    <DeskForm action={savePerson} submit="Save changes" hidden={{ page: kept.page_id, person: kept.id }} keep>
      <Fragment key={JSON.stringify(rest)}>
        <PersonFields v={kept} member={Boolean(kept.member_id)} />
        <TickField name="do_not_contact" label="Do not contact" hint="Marks them on your list and leaves them out of your messages to followers." on={kept.do_not_contact} />
      </Fragment>
      <FollowUpFields key={`${next_on} ${next_what}`} on={next_on} what={next_what} />
    </DeskForm>
  );
}
