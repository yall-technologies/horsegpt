import { ButtonLink } from "@core/ui/button";
import type { Visit } from "../domain/types";
import { PaidPart } from "./paid-part";
import { SendPart } from "./send-part";

type Props = { visit: Visit; page: string; linked: boolean; canSend: boolean; today: string };

/** What can be done with a saved sheet. Sending and money wait until it is finished. */
export const AfterVisit = ({ visit, page, linked, canSend, today }: Props) => (
  <>
    {visit.status === "finished" ? <>
      <SendPart visit={visit} page={page} linked={linked} on={canSend} />
      <PaidPart visit={visit} today={today} />
    </> : <p className="notice">Finish the visit to send it to the owner or mark it paid.</p>}
    <div className="flex flex-wrap gap-2">
      <ButtonLink href={`/print/pro/visit/${visit.id}`} icon="doc">Print this sheet</ButtonLink>
      <ButtonLink href={`/pro/papers?page=${page}&horse=${visit.pro_horse_id}&visit=${visit.id}`} icon="ribbon">Record a paper for this visit</ButtonLink>
    </div>
  </>
);
