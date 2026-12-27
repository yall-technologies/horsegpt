import Link from "next/link";
import { Facts } from "@/components/land/facts";
import { getLang } from "@core/i18n/server";
import { Photo } from "@core/ui/photo";
import { ageWords, isLost } from "../domain/pet-days";
import type { Pet } from "../services/rows";

/** What a pet goes by: its name, or its kind for one saved before pets had names. */
export const petName = (p: Pet) => p.name ?? p.pet_kind;
/** Pets with a photo and a line about each. `more` adds what one screen needs under a pet. */
export async function PetList({ pets, photos, today, more }: { pets: Pet[]; photos: Map<string, string>; today: string; more?: (p: Pet) => React.ReactNode }) {
  const lang = await getLang();
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {pets.map((p) => (
        <li key={p.id} className="grid content-start gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
          <Photo src={p.photo_path && photos.get(p.photo_path)} alt={`Photo of ${petName(p)}`} loading="lazy" className="h-44 w-full rounded-[10px] object-cover" />
          <Link href={`/pets/${p.id}`} className="inline-flex min-h-12 items-center text-[17px] font-semibold underline long-text">{petName(p)}</Link>
          <p className="text-[15px] text-muted long-text"><Facts parts={[p.name && p.pet_kind, p.breed, ageWords(p.born_on, p.passed_on ?? today, lang)]} /></p>
          {isLost(p) && <p className="font-semibold text-error">Lost</p>}
          {more?.(p)}
        </li>
      ))}
    </ul>
  );
}
