import "server-only";
import { accountsInUse } from "./accounts-in-use";
import { askOk } from "./ask-ok";
import type { KeyVerdict } from "./key-check";

export type AccountCheck = { ref: string; label: string; result: KeyVerdict };

/** Asks every AI account in use one tiny question, all at once. */
export async function checkAccounts(): Promise<AccountCheck[]> {
  return Promise.all((await accountsInUse()).map(async (a) => ({ ref: a.ref, label: a.label, result: await askOk(a) })));
}
