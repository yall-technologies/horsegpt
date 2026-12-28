import { LongField, PickField, TextField } from "@core/desk/fields";
import { ABOUT_MAX, EMAIL_MAX, NAME_MAX, PHONE_MAX, TAGS_MAX } from "../domain/limits";
import { phoneShown } from "../domain/phone";
import { STAGES } from "../domain/stages";

type Values = { name?: string | null; phone?: string | null; email?: string | null; stage?: string; tags?: string[]; about?: string | null };

/** The boxes for a person. A member's name and contact come from their account, so those boxes are left off. */
export const PersonFields = ({ v = {}, member }: { v?: Values; member?: boolean }) => (
  <>
    {!member && (
      <>
        <TextField name="name" label="Name" max={NAME_MAX} required value={v.name} placeholder="Sam Sample" />
        <TextField name="phone" label="Phone" type="tel" max={PHONE_MAX} value={v.phone ? phoneShown(v.phone) : null} />
        <TextField name="email" label="Email" type="email" max={EMAIL_MAX} value={v.email} />
      </>
    )}
    <PickField name="stage" label="Where things stand" choices={STAGES} required value={v.stage ?? "new"} />
    <TextField name="tags" label="Tags" hint="Put a comma between them." max={TAGS_MAX} value={v.tags?.join(", ")} placeholder="boarding, lessons" />
    <LongField name="about" label="About them" max={ABOUT_MAX} value={v.about} />
  </>
);
