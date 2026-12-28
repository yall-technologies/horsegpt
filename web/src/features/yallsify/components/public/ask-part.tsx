import { Button } from "@core/ui/button";
import { askStallion } from "../../actions/ask-stallion";
import { MAX } from "../../domain/site";
import { Section } from "./section";

const NOTE: Record<string, string> = {
  sent: "Your question was sent to the ranch.",
  failed: "Your question didn't send. Check your signal and try again.",
};

export const AskPart = ({ site, slug, ask }: { site: string; slug: string; ask?: string }) => (
  <Section id="ask" title="Ask about the stallion">
    {ask && Object.hasOwn(NOTE, ask) && <p role="status" className="notice">{NOTE[ask]}</p>}
    <form action={askStallion} className="grid gap-2">
      <input type="hidden" name="site_id" value={site} />
      <input type="hidden" name="slug" value={slug} />
      <label htmlFor="question" className="label">Your question</label>
      <textarea id="question" name="question" required maxLength={MAX.question} rows={3} className="input" />
      <Button type="submit" className="justify-self-start">Send question</Button>
    </form>
  </Section>
);
