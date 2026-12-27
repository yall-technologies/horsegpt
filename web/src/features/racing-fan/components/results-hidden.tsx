import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";

/** Stands where points would be for a member who asked not to see results until they tap. */
export function ResultsHidden({ href }: { href: string }) {
  return (
    <Card className="grid justify-items-start gap-3">
      <p>You asked to keep results hidden until you want them.</p>
      <ButtonLink href={href}>Show results</ButtonLink>
    </Card>
  );
}
