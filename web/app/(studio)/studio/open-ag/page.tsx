import { PartnerAccess } from "@features/admin-studio/server";
import { OpenAgPage, openAgMetadata } from "@features/open-ag/server";
export const metadata = openAgMetadata;

export default function StudioOpenAg() {
  return <><PartnerAccess /><OpenAgPage /></>;
}
