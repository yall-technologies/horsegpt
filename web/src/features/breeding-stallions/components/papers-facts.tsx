import { Fact } from "@/components/breeding/bits";
import { longDate } from "@/lib/care-dates";
import { methodLabel } from "@/lib/data/breeding-types";

type Props = {
  mare: string | null; mareRegistry: string | null; stallion: string | null; stallionRegistry: string | null; bredDates: string[]; method: string | null;
  foaledOn: string | null; foalSex: string | null; foalColor: string | null; foalName: string | null;
};
const SEX: Record<string, string> = { filly: "Filly", colt: "Colt", unknown: "Not sure yet" };
const none = "Not filled in";

export function FoalFacts(f: Props) {
  return (
    <section aria-labelledby="facts-h" className="grid gap-3">
      <h2 id="facts-h">Breeding and foal</h2>
      <dl className="grid grid-cols-2 gap-3">
        <Fact label="Mare">{f.mare ?? none}</Fact>
        <Fact label="Her registration number">{f.mareRegistry ?? none}</Fact>
        <Fact label="Stallion">{f.stallion ?? none}</Fact>
        <Fact label="His registration number">{f.stallionRegistry ?? none}</Fact>
        <Fact label="Breeding dates">{f.bredDates.length ? f.bredDates.map(longDate).join(", ") : none}</Fact>
        <Fact label="Method">{f.method ? methodLabel(f.method) : none}</Fact>
        <Fact label="Foaled on">{f.foaledOn ? longDate(f.foaledOn) : none}</Fact>
        <Fact label="Foal's sex">{(f.foalSex && SEX[f.foalSex]) || none}</Fact>
        <Fact label="Foal's color">{f.foalColor ?? none}</Fact>
        <Fact label="Foal's name">{f.foalName ?? none}</Fact>
      </dl>
    </section>
  );
}
