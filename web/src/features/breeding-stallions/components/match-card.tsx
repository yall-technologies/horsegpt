import { stallionHref } from "@/lib/incentives";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { Icon, type IconName } from "@core/ui/icons";
import type { Match } from "../services/load-match";
import type { Tone } from "../domain/match-score";

const MARK: Record<Tone, { icon: IconName; word: string; color: string }> = {
  good: { icon: "check", word: "Good", color: "text-ok" },
  watch: { icon: "alert", word: "Watch", color: "text-gold-ink" },
  unknown: { icon: "help", word: "Note", color: "text-muted" },
};

export function MatchCard({ match, mare }: { match: Match; mare: { id: string; name: string } }) {
  const s = match.stallion;
  const q = encodeURIComponent;
  return (
    <li>
      <Card className="grid gap-3">
        <h3 className="long-text">{s.name}</h3>
        <ul className="grid gap-1.5">
          {match.score.reasons.map((r) => (
            <li key={r.words} className="grid grid-cols-[20px_minmax(0,1fr)] items-start gap-2 text-[15.5px]">
              <Icon name={MARK[r.tone].icon} size={18} className={`mt-0.5 ${MARK[r.tone].color}`} />
              <span className="long-text"><span className="font-semibold">{MARK[r.tone].word}: </span>{r.words}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/breeding/plan?m=${q(`a:${mare.id}`)}&s=${q(`a:${s.animal_id}`)}&mn=${q(mare.name)}&sn=${q(s.name)}`} variant="secondary">See the cross</ButtonLink>
          <ButtonLink href={`/breeding/new?stallion=${q(s.animal_id)}&mare=${q(mare.id)}&stallion_name=${q(s.name)}`} variant="primary">Request a breeding</ButtonLink>
          <ButtonLink href={`${stallionHref(s.name)}?id=${q(s.animal_id)}`} variant="secondary">His page</ButtonLink>
        </div>
      </Card>
    </li>
  );
}
