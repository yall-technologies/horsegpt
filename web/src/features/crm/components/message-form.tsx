import { DeskForm } from "@core/desk/desk-form";
import { LongField, PickField, TextField } from "@core/desk/fields";
import type { DeskPage } from "@core/desk/pages";
import { readLiveFlag } from "@core/policy/live-flag";
import { sendMessage } from "../actions/send-message";
import { MESSAGE_MAX, TITLE_MAX } from "../domain/limits";

export async function MessageForm({ page }: { page: DeskPage }) {
  const [offers, questions] = await Promise.all([readLiveFlag("page_offers"), readLiveFlag("page_questions")]);
  const own = `/profiles/${page.slug}`;
  const links = [
    ...(offers ? [{ code: `${own}#offers`, name: "Offers on your page" }] : []),
    ...(questions ? [{ code: `${own}#ask`, name: "The ask box on your page" }] : []),
    { code: "/events", name: "Events" }, { code: "/market", name: "Marketplace" },
  ];
  return (
    <DeskForm action={sendMessage} submit="Send to my followers" hidden={{ page: page.id }}>
      <TextField name="title" label="Title" max={TITLE_MAX} required placeholder="Open barn on Saturday" />
      <LongField name="body" label="Your message" max={MESSAGE_MAX} required />
      <PickField name="link" label="Where a tap takes them" none="Your page" choices={links} />
      <p className="font-semibold">It sends right away and can&rsquo;t be taken back.</p>
    </DeskForm>
  );
}
