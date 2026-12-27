import "server-only";
import type { Book, HorseChoice } from "@features/money";
import type { Choice } from "../domain/choices";
import type { Program } from "../domain/program";
import { lossChoices } from "./choices";
import { stockOf } from "./packet";
import { keptPrograms, programs } from "./programs";

type Choices = { kinds: Choice[]; causes: Choice[]; horses: HorseChoice[]; horsesLost: boolean; programs: { id: string; name: string }[] };
/** What the loss form offers: Admin's lists, the horses these books own, and the programs that pay after a loss. horsesLost says that list didn't load. programs also has the switched-off ones still on a loss. */
export async function formChoices(book: Book): Promise<{ choices: Choices; programs: Program[] }> {
  const [words, stock, all, kept] = await Promise.all([lossChoices(), stockOf(book), programs(), keptPrograms()]);
  return { choices: { ...words, horses: stock.rows.map((h) => ({ id: h.id, name: h.name })), horsesLost: stock.failed, programs: all.rows.filter((p) => p.afterLoss).map((p) => ({ id: p.id, name: p.name })) }, programs: [...all.rows, ...kept.rows] };
}
