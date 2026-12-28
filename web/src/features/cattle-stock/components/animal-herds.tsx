// The herds an animal is in, with a way to put it in one or take it out.
import { useId } from "react";
import Link from "next/link";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { Field, Select } from "@/components/care/fields";
import { putInHerdAction } from "../actions/put-in-herd";
import type { Animal, Herd } from "../domain/types";
import { StockForm } from "./stock-form";

export function AnimalHerds({ animal, herds, failed, herdIds, edit }: { animal: Animal; herds: Herd[]; failed: boolean; herdIds: string[]; edit: boolean }) {
  const id = useId();
  const open = herds.filter((h) => !h.archived_at && h.owner_id === animal.owner_id);
  const inIt = open.filter((h) => herdIds.includes(h.id)), others = open.filter((h) => !herdIds.includes(h.id));
  if (failed) return <ErrorState title="Your herds can't be read right now" body="Nothing is lost. Try again in a minute." />;
  return (
    <Card className="grid gap-3">
      <h2 className="text-[17px]">Herds</h2>
      {inIt.length === 0 ? <p className="text-muted">It isn&apos;t in a herd.</p> : (
        <ul className="grid gap-2">
          {inIt.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center gap-3">
              <Link href={`/stock/herds/${h.id}`} className="inline-flex min-h-11 min-w-0 flex-1 items-center underline long-text">{h.name}</Link>
              {edit && <StockForm action={putInHerdAction} hidden={{ herd: h.id, ids: animal.id, way: "out" }} inline size="sm" variant="secondary" submit={<>Take out<span className="sr-only"> of {h.name}</span></>} />}
            </li>
          ))}
        </ul>
      )}
      {edit && others.length > 0 && (
        <StockForm action={putInHerdAction} hidden={{ ids: animal.id, way: "in" }} variant="secondary" submit="Put in herd">
          <Field label="Put it in" htmlFor={`${id}-herd`}>
            <Select id={`${id}-herd`} name="herd" defaultValue={others[0]?.id}>{others.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select>
          </Field>
        </StockForm>
      )}
      {open.length === 0 && <p><Link href="/stock/herds" className="inline-flex min-h-11 items-center underline">Make a herd</Link></p>}
    </Card>
  );
}
