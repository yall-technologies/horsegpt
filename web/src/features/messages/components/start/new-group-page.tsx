import { PageHeader } from "@core/ui";
import { NewGroupForm } from "./new-group-form";

export function NewGroupPage() {
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="New group chat" sub="A private chat for your crew, a haul or a show weekend. Nobody else can find it, and people join when they accept." />
      <NewGroupForm />
    </div>
  );
}
