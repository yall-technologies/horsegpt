import "server-only";
import { ask, askOne } from "@features/learn/server";
import { liveNumbers } from "@core/policy/live";

// Reading knowledge vaults. The database decides which vaults a member may open.
export type Vault = {
  id: string; title: string; visibility: "public" | "private"; status: "active" | "archived"; mine: boolean | null; owner_name: string | null;
  team_id: string | null; team_name: string | null; documents: number; created_at: string;
};
export type VaultDoc = { id: string; title: string; source_url: string | null; passages: number; created_at: string };
export type VaultHit = {
  id: string; vault_id: string; vault_title: string; document: string; heading: string | null; page: number | null; source_url: string | null; body: string;
};

export const vaultsList = () => ask<Vault>("vaults_list", { p_id: null });
export const vaultOne = (id: string) => askOne<Vault>("vaults_list", { p_id: id });
export const vaultDocs = (vault: string) => ask<VaultDoc>("vault_docs", { p_vault: vault });
export const vaultSearch = (vault: string | null, q: string) => ask<VaultHit>("vault_search", { p_vault: vault, p_q: q });

/** The same size limits a rulebook has, plus how many letters one vault document holds. Null when Settings can't be read. */
export async function vaultLimits() {
  try {
    return await liveNumbers(["knowledge_book_megabytes", "knowledge_book_wait_seconds", "knowledge_part_letters", "vault_doc_letters"] as const);
  } catch (e) {
    console.error("vault limits", e);
    return null;
  }
}
