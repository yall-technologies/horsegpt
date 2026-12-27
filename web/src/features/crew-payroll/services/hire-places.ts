import "server-only";
import { myBarns } from "@/lib/data/barn-team";
import { db } from "@core/data/db";
import type { Book } from "@features/money";

const RUNS_IT = new Set(["owner", "manager"]);
/** Where the member may hire: their own place, and each barn they own or manage. Money access isn't needed until somebody is put on the crew. */
export async function hirePlaces(asked: string | undefined): Promise<{ book: Book; books: Book[]; signedIn: boolean }> {
  const [{ userId }, barns] = await Promise.all([db(), myBarns()]);
  const place = (key: string, barnId: string | null, name: string): Book => ({ key, ownerId: userId ?? "", barnId, name, canChange: true, role: "owner", shareId: null, closedThrough: null });
  const own = place("me", null, "My own place");
  const books = [own, ...barns.rows.filter((b) => RUNS_IT.has(b.my_role)).map((b) => place(`b-${b.barn_id}`, b.barn_id, b.name))];
  return { book: books.find((b) => b.key === asked) ?? own, books, signedIn: Boolean(userId) };
}
