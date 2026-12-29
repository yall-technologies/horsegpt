import { ButtonLink } from "@core/ui/button";

/** From a horse's records to its injury map and to what was taken off. */
export function RecordLinks({ animalId, name }: { animalId: string; name: string }) {
  return (
    <nav aria-label={`More on ${name}'s records`} className="mt-3 flex flex-wrap gap-2">
      <ButtonLink href={`/care/${animalId}/injuries`} icon="horse">Injuries and photos</ButtonLink>
      <ButtonLink href={`/care/${animalId}/changes`} icon="clock">Taken-off records</ButtonLink>
    </nav>
  );
}
