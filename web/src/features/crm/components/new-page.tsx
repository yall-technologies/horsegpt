import { DeskForm } from "@core/desk/desk-form";
import { Card } from "@core/ui/card";
import { addPerson } from "../actions/add-person";
import { CrmFrame } from "./crm-frame";
import { PersonFields } from "./person-fields";

export async function NewPersonPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const query = await searchParams;
  return (
    <CrmFrame asked={query.page} tab="new" title="Add a person" sub="A customer or somebody you met. Only your page's team sees this.">
      {async (page) => (
        <Card>
          <DeskForm action={addPerson} submit="Add to my list" hidden={{ page: page.id }} go>
            <PersonFields />
          </DeskForm>
        </Card>
      )}
    </CrmFrame>
  );
}
