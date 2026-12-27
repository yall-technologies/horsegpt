import { Badge } from "@core/ui/badge";
import { CLAIM_STATUS, type ClaimStatus } from "../domain/policy";

export const ClaimBadge = ({ status }: { status: ClaimStatus }) => <Badge tone={status === "paid" ? "ok" : status === "denied" ? "danger" : "neutral"}>{CLAIM_STATUS[status]}</Badge>;
