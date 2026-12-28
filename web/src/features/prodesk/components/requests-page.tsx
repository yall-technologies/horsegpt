import { DeskFrame } from "@core/desk/desk-frame";
import { OwnerRequests } from "./owner-requests";

/** Open to every member: the address the notice about a visit record points to. */
export const RequestsPage = () => (
  <DeskFrame title="Visit records" sub="Who wants to add a visit to your horse's record." back={{ href: "/horses", label: "Horses" }}>
    <OwnerRequests />
  </DeskFrame>
);
