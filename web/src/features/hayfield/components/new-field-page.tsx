import type { Metadata } from "next";
import { BackLink } from "@/components/entities/bits";
import { AppSwitch } from "@core/ui/app-switch";
import { PageHeader } from "@core/ui/page-header";
import { loadRules } from "../services/load-rules";
import { FieldForm } from "./field-form";

export const newFieldMetadata: Metadata = { title: "Add a field" };
export function NewFieldPage() {
  return (
    <AppSwitch on="app_hayfield" name="HayField">{async () => (
      <div className="mx-auto grid max-w-3xl gap-4">
        <BackLink href="/hay">Fields</BackLink>
        <PageHeader title="Add a field" sub="A hay field or a pasture. Only the name is needed." />
        <FieldForm restDays={(await loadRules()).restDays} />
      </div>
    )}</AppSwitch>
  );
}
