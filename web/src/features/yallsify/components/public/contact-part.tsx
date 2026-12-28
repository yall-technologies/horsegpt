import { DeskForm } from "@core/desk/desk-form";
import { LongField, TextField, TickField } from "@core/desk/fields";
import { sendLead } from "../../actions/send-lead";
import { MAX } from "../../domain/site";
import { Section } from "./section";

export const ContactPart = ({ slug }: { slug: string }) => (
  <Section id="contact" title="Send us a message">
    <DeskForm action={sendLead} submit="Send message" hidden={{ slug }}>
      <TextField name="name" label="Your name" max={MAX.name} required />
      <p className="text-[14.5px] text-muted">Give a phone number or an email so they can answer you. If you&rsquo;re under 18, ask your parent to write it for you.</p>
      <TextField name="phone" label="Phone" type="tel" max={MAX.phone} />
      <TextField name="email" label="Email" type="email" max={MAX.email} />
      <TextField name="about" label="What it's about" max={MAX.about} />
      <LongField name="message" label="Message" rows={4} max={MAX.message} required />
      <div aria-hidden="true" className="hidden"><label>Leave this empty<input type="text" name="leave_empty" tabIndex={-1} autoComplete="off" /></label></div>
      <TickField name="may_contact" label="They may contact me about news and offers" />
    </DeskForm>
  </Section>
);
