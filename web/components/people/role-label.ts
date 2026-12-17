const ROLE_LABEL: Record<string, string> = {
  owner: "Owner", co_owner: "Co-owner", breeder: "Breeder", trainer: "Trainer", rider: "Rider", agent: "Agent", manager: "Manager",
  vet: "Vet", farrier: "Farrier", stallion_station: "Stallion station", syndicate: "Syndicate", staff: "Staff", sponsor: "Sponsor", member: "Member",
};
export const roleLabel = (r: string) => ROLE_LABEL[r] ?? r.replace(/_/g, " ").replace(/^./, (m) => m.toUpperCase());
