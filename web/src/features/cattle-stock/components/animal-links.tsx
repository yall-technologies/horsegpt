// Animals by name, each a link to its own page.
import Link from "next/link";
import type { Animal } from "../domain/types";
import { animalName } from "../domain/words";

export function AnimalLinks({ animals }: { animals: Animal[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4">
      {animals.map((a) => <li key={a.id}><Link href={`/stock/${a.id}`} className="inline-flex min-h-11 items-center underline">{animalName(a)}</Link></li>)}
    </ul>
  );
}
