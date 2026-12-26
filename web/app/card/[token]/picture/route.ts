import { cardWords } from "@features/my-horses/server";
import { GET as sharePicture } from "../../../api/og/route";

/** A card as one picture. Whoever holds the card's link may see it, the same as the card's own page. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const words = await cardWords((await params).token);
  return sharePicture(new Request(new URL(`/api/og?${new URLSearchParams(words)}`, req.url)));
}
