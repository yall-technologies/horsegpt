import { Badge } from "@core/ui/badge";
import { STATUS, type Status } from "../domain/application";
import type { Fit } from "../domain/program";

const TONE = { gathering: "warn", sent: "teal", approved: "ok", denied: "neutral", stopped: "neutral" } as const;
export const StatusBadge = ({ status }: { status: Status }) => <Badge tone={TONE[status]}>{STATUS[status]}</Badge>;
const FIT = { open: ["neutral", "Not answered yet"], may: ["ok", "May fit you"], not: ["warn", "May not fit"] } as const;
export const FitBadge = ({ fit }: { fit: Fit["state"] }) => <Badge tone={FIT[fit][0]}>{FIT[fit][1]}</Badge>;
