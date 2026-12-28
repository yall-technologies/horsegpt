import { DeskForm } from "@core/desk/desk-form";
import { TextField } from "@core/desk/fields";
import { startSite } from "../actions/start-site";
import { MAX, SLUG_RULE } from "../domain/site";

export const StartForm = ({ page, name }: { page: string; name: string }) => (
  <DeskForm action={startSite} submit="Start my website" hidden={{ page }} go keep>
    <TextField name="title" label="Name of your website" max={MAX.title} required value={name.slice(0, MAX.title)} />
    <TextField name="slug" label="Address" hint={`It goes after /sites/. ${SLUG_RULE}`} max={MAX.slug} required placeholder="red-gate-barn" />
  </DeskForm>
);
