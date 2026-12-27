import type { Metadata } from "next";
import { BackLink } from "@/components/entities/bits";
import { AppSwitch } from "@core/ui/app-switch";
import { PageHeader } from "@core/ui/page-header";
import { ParcelForm } from "./parcel-form";

export const newParcelMetadata: Metadata = { title: "Add land" };
export function NewParcelPage() {
  return (
    <AppSwitch on="app_acrebook" name="AcreBook">{() => (
      <div className="mx-auto grid max-w-3xl gap-4">
        <BackLink href="/acres">Land</BackLink>
        <PageHeader title="Add land" sub="A place you own, lease or look after. Only the name is needed." />
        <ParcelForm />
      </div>
    )}</AppSwitch>
  );
}
