import { myFollow } from "../data/people";
import { ContactShare } from "./contact-share";
import { Marks } from "./marks";

/** Under a page I follow: favorite, tell me when they post, and sharing my contact with it. */
export async function FollowedPage({ page, name }: { page: string; name: string }) {
  const mine = await myFollow("profile", page);
  return <div className="grid gap-3"><Marks who={{ kind: "profile", id: page, name, ...mine }} /><ContactShare page={page} name={name} /></div>;
}
