import { rideGpxResponse } from "@features/riding-training/server";
import { requireApiMember } from "@core/supabase/api-guard";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { denied } = await requireApiMember();
  return denied ?? rideGpxResponse((await params).id);
}
