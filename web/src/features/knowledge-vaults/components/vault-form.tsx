import { QuickForm } from "@features/learn";
import type { Barn } from "@/lib/data/learn";
import { saveVault } from "../actions/vaults";
import type { Vault } from "../data/vaults";
import { WHO_SEES } from "../domain/vault-words";

const TITLE_MIN = 2, TITLE_MAX = 120;

/** Make a vault, or change one. */
export function VaultForm({ teams, vault }: { teams: Barn[]; vault?: Vault }) {
  const picked = vault?.visibility ?? "private";
  return (
    <QuickForm action={saveVault} hidden={vault ? { id: vault.id } : {}} label={vault ? "Save changes" : "Make vault"} keep={Boolean(vault)}>
      <div className="field">
        <label htmlFor="vault-title">Vault name</label>
        <input id="vault-title" name="title" className="input" required minLength={TITLE_MIN} maxLength={TITLE_MAX} defaultValue={vault?.title ?? ""} />
      </div>
      <fieldset className="grid gap-2">
        <legend className="label mb-1">Who can open it</legend>
        {([["private", "Only me and my team"], ["public", "All members"]] as const).map(([value, label]) => (
          <label key={value} className="flex min-h-12 items-start gap-3 rounded-[12px] border border-line bg-card p-3">
            <input type="radio" name="visibility" value={value} defaultChecked={picked === value} className="mt-1 h-5 w-5 shrink-0" />
            <span className="grid"><span className="font-semibold">{label}</span><span className="text-[15px] text-muted">{WHO_SEES[value]}</span></span>
          </label>
        ))}
      </fieldset>
      {teams.length > 0 && (
        <div className="field">
          <label htmlFor="vault-team">Team (optional)</label>
          <select id="vault-team" name="team_id" className="input" defaultValue={vault?.team_id ?? ""} aria-describedby="vault-team-hint">
            <option value="">No team</option>
            {teams.map((t) => <option key={t.barn_id} value={t.barn_id}>{t.name}</option>)}
          </select>
          <p id="vault-team-hint" className="hint">Everyone on the team you pick can open the vault and read what is in it. Only you can add or take out documents.</p>
        </div>
      )}
    </QuickForm>
  );
}
