import { cardWords } from "@features/my-horses/server";
import { GET as sharePicture } from "../../../api/og/route";

/** A card as one picture. Whoever holds the card's link may see it, the same as the card's own page. Never kept: a closed card stops naming the horse at once. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const words = await cardWords((await params).token);
  const picture = await sharePicture(new Request(new URL(`/api/og?${new URLSearchParams(words)}`, req.url)));
  picture.headers.set("cache-control", "no-store");
  return picture;
}
