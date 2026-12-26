import "server-only";
import { supabaseService } from "@core/supabase/service";

/** Sends an ad whose photos match another member's ad to staff. Says whether it was sent. */
export async function holdAdPhotos(listingId: string): Promise<boolean> {
  const { data } = (await supabaseService()?.rpc("ad_photo_hold", { p_listing: listingId })) ?? { data: 0 };
  return Number(data) > 0;
}
