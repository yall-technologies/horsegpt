import { DeskForm } from "@core/desk/desk-form";
import { TextField } from "@core/desk/fields";
import { Card } from "@core/ui/card";
import { useOffer as markUsed } from "../actions/use-offer";
import { StudioFrame, type StudioQuery } from "./studio-frame";

/** For the person taking the money: type six letters, see whether the offer is good. */
export async function CounterPage({ searchParams }: StudioQuery) {
  const query = await searchParams;
  return (
    <StudioFrame query={query} tab="counter" title="Counter" sub="Check an offer when somebody pays. Each one works once." needs="offers">
      {async (page) => (
        <Card>
          <DeskForm action={markUsed} submit="Check and mark used" hidden={{ page: page.id }}>
            <TextField name="pass" label="The six letters on their phone" max={16} required placeholder="A1B2C3" />
          </DeskForm>
        </Card>
      )}
    </StudioFrame>
  );
}
