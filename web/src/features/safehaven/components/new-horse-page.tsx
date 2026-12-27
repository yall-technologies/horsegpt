import type { Metadata } from "next";
import { todayIn } from "@/lib/care-dates";
import { BackLink } from "@/components/entities/bits";
import { getTz } from "@core/config/tz";
import { PageHeader } from "@core/ui/page-header";
import { loadChoices } from "../services/load-choices";
import { PAGE, Switched } from "./bits";
import { HorseForm } from "./horse-form";

export const newHorseMetadata: Metadata = { title: "Take in a horse" };
async function Body() {
  const [choices, tz] = await Promise.all([loadChoices(), getTz()]);
  return (
    <div className={PAGE}>
      <BackLink href="/rescue/office">Rescue horses</BackLink>
      <PageHeader title="Take in a horse" sub="Only a name is needed. You can fill in the rest later." />
      <HorseForm choices={choices} today={todayIn(tz)} />
    </div>
  );
}
export const NewHorsePage = () => <Switched>{Body}</Switched>;
