import { DeskForm } from "@core/desk/desk-form";
import { LongField, TextField, TickField } from "@core/desk/fields";
import { saveSite } from "../actions/save-site";
import { MAX, SLUG_RULE, type Site } from "../domain/site";
import { BlocksField } from "./blocks-field";
import { LookField } from "./look-field";
import { PartsField } from "./parts-field";

export const SiteForm = ({ site, max }: { site: Site; max: number }) => (
  <DeskForm action={saveSite} submit="Save my website" hidden={{ page: site.page_id, site: site.id, was: site.slug }} keep>
    <TextField name="title" label="Name of your website" max={MAX.title} required value={site.title} />
    <TextField name="slug" label="Address" hint={`It goes after /sites/. ${SLUG_RULE} If you change it, old links and printed codes stop working.`} max={MAX.slug} required value={site.slug} />
    <TextField name="tagline" label="One line under the name" max={MAX.tagline} value={site.tagline} placeholder="Boarding and lessons for all ages" />
    <LookField value={site.look} />
    <BlocksField initial={site.blocks} max={max} />
    <TextField name="phone" label="Phone" type="tel" max={MAX.phone} value={site.phone} />
    <TextField name="email" label="Email" type="email" max={MAX.email} value={site.email} />
    <TextField name="address" label="Where you are" max={MAX.address} value={site.address} />
    <LongField name="hours" label="When you are open" max={MAX.hours} value={site.hours} />
    <PartsField shows={site.shows} />
    <TickField name="contact_form" label="Contact form" hint="Visitors can write to you. You get a notice for each message." on={site.contact_form} />
  </DeskForm>
);
