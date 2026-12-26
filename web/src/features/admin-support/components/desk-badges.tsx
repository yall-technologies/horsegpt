import { Badge } from "@core/ui";

// Late, urgency and labels, said in words so color is never the only sign.
export function DeskBadges({ t }: { t: { late: boolean; urgency: string; labels: string[]; about_child: boolean } }) {
  if (!t.late && t.urgency === "normal" && t.labels.length === 0 && !t.about_child) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {t.late && <Badge tone="danger">Late</Badge>}
      {t.urgency === "urgent" && <Badge tone="danger">Urgent</Badge>}
      {t.urgency === "high" && <Badge tone="warn">High</Badge>}
      {t.about_child && <Badge tone="warn">About a child</Badge>}
      {t.labels.map((l) => <Badge key={l}>Label: {l}</Badge>)}
    </span>
  );
}
