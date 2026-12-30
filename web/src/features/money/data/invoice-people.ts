import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { barnTeam } from "@/lib/data/barn-team";
import type { Invoice } from "@/lib/data/invoices";

export type OwnClient = { id: string; name: string; email: string | null; phone: string | null; address: string | null; notes: string | null; archived_at: string | null };

/** Who one barn can bill: team members with the client role, and its own list of people without an account. */
export const invoicePeople = cache(async (barnId: string) => {
  const { sb } = await db();
  const [team, own] = await Promise.all([
    barnTeam(barnId),
    loadRows<OwnClient>(sb.from("money_clients").select("id,name,email,phone,address,notes,archived_at").eq("barn_id", barnId).order("name")),
  ]);
  const people = new Map(team.rows.map((m) => [m.user_id, m.display_name]));
  const outside = new Map(own.rows.map((c) => [c.id, c.name]));
  return {
    team: team.rows.filter((m) => m.role === "client").map((m) => ({ id: m.user_id, name: m.display_name })),
    clients: own.rows,
    failed: team.state === "error" || own.state === "error",
    nameOf: (i: Pick<Invoice, "clientId" | "clientUserId">) => (i.clientId ? outside.get(i.clientId) : people.get(i.clientUserId ?? "")) ?? "Client",
  };
});
