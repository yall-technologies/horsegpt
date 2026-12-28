import { DeskForm } from "@core/desk/desk-form";
import { LongField } from "@core/desk/fields";
import { askStallion } from "../../actions/ask-stallion";
import { MAX } from "../../domain/site";
import { Section } from "./section";

export const AskPart = ({ site }: { site: string }) => (
  <Section id="ask" title="Ask about the stallion">
    <DeskForm action={askStallion} submit="Send question" hidden={{ site }}>
      <p className="text-[14.5px] text-muted">If you&rsquo;re under 18, ask your parent to send it for you.</p>
      <LongField name="question" label="Your question" max={MAX.question} required />
    </DeskForm>
  </Section>
);
