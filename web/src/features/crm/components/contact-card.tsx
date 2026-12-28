import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import type { Kept } from "../data/person";
import { whatTheyAre, type Person } from "../domain/person";
import { ContactLinks } from "./contact-links";

/** now is what the list says about a member today; somebody added by hand has only the kept row. */
export function ContactCard({ kept, now }: { kept: Kept; now: Person | null }) {
  const phone = kept.member_id ? now?.phone ?? null : kept.phone, email = kept.member_id ? now?.email ?? null : kept.email;
  const what = whatTheyAre({ member_id: kept.member_id, source: kept.source, shares: now?.shares ?? false, follows: now?.follows ?? false });
  return (
    <Card className="grid gap-2">
      {kept.do_not_contact && <p><Badge tone="danger">Do not contact</Badge></p>}
      <p className="text-muted">{what}.</p>
      <ContactLinks phone={phone} email={email} />
      {!phone && !email && <p>{kept.member_id ? "Their phone and email show here only while they share them with your page." : "No phone or email yet. Add one below."}</p>}
      {now?.shares && <p className="text-[14.5px]">{now.texts ? "Said yes to texts." : "Has not said yes to texts."} {now.emails ? "Said yes to email." : "Has not said yes to email."}</p>}
    </Card>
  );
}
