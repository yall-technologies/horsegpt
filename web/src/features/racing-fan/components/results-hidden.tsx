import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";

/** Stands where points would be for a member who asked not to see results until they tap, or whose settings didn't load. */
export function ResultsHidden({ href }: { href: string }) {
  return (
    <Card className="grid justify-items-start gap-3">
      <p>Results stay hidden until you tap.</p>
      <ButtonLink href={href}>Show results</ButtonLink>
    </Card>
  );
}
