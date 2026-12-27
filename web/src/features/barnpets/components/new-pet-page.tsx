import type { Metadata } from "next";
import { BackLink } from "@/components/entities/bits";
import { AppSwitch } from "@core/ui/app-switch";
import { PageHeader } from "@core/ui/page-header";
import { loadKinds } from "../services/load-kinds";
import { PetForm } from "./pet-form";

export const newPetMetadata: Metadata = { title: "Add a pet" };

const Body = async () => (
  <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
    <BackLink href="/pets">BarnPets</BackLink>
    <PageHeader title="Add a pet" sub="Only the name is needed. You can fill in the rest later." />
    <PetForm kinds={await loadKinds()} />
  </div>
);
export const NewPetPage = () => <AppSwitch on="app_barnpets" name="BarnPets">{Body}</AppSwitch>;
