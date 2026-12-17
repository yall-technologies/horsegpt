import { redirect } from "next/navigation";

// One arena designer: /arena. Old designs were copied into it with the same id (migration 20261217305000).
export default async function OldArenaDesign({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(/^[0-9a-f-]{36}$/i.test(id) ? `/arena/${id}` : "/arena");
}
