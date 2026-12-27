import "server-only";
import { ButtonLink } from "@core/ui";
import { isUnder18 } from "../data/under-18";
import { partOn } from "./frame";

/** On a horse's page, for its owner: start a paper with this horse on it. */
export async function StartPaperLink({ animalId }: { animalId: string }) {
  if (!(await partOn("papers_library")) || (await isUnder18())) return null;
  return <ButtonLink href={`/deal-papers?horse=${animalId}#start`} variant="secondary" icon="pencil">Start a paper</ButtonLink>;
}
