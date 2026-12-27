import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { plain } from "@core/forms/show";
import { share } from "../actions/share";
import { FIELD } from "../config/limits";
import type { Circle, Find } from "../services/rows";

/** Shares something new with one circle. */
export const ShareForm = ({ circle }: { circle: string }) => (
  <ActionForm action={share} submit="Share it" hidden={{ circle_id: circle }} className="gap-4">
    <Box label="What it is" htmlFor="share-title"><TextInput id="share-title" name="title" required maxLength={FIELD.title} /></Box>
    <Box label="Web page" htmlFor="share-url" hint="Starts with https://"><TextInput id="share-url" name="url" type="url" maxLength={FIELD.url} /></Box>
    <Box label="Your words" htmlFor="share-body"><TextArea id="share-body" name="body" maxLength={FIELD.body} /></Box>
  </ActionForm>
);
/** Shares a checked find with a circle the member picks. */
export const ShareFind = ({ find, circles }: { find: Find; circles: Circle[] }) => (
  <ActionForm action={share} submit="Share it" hidden={{ find_id: find.id, title: plain(find.fact_key), url: find.source_url }}>
    <Box label="Which circle" htmlFor={`to-${find.id}`}><Select id={`to-${find.id}`} name="circle_id">{circles.map((c) => <option key={c.id} value={c.id}>{c.circle_name}</option>)}</Select></Box>
  </ActionForm>
);
