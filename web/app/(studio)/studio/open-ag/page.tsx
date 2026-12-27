import { PartnerAccess } from "@features/admin-studio/server";
import { KeyAsks, openAgMetadata, ToolList } from "@features/open-ag/server";
export const metadata = openAgMetadata;

export default function StudioOpenAg() {
  return <div className="grid gap-8"><PartnerAccess /><KeyAsks /><ToolList /></div>;
}
