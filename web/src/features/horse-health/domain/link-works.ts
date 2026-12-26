/** Does a link still open? Not once it is taken back or out of time, nor when whoever reads its row can't see the horse's records any more: the maker after a sale. An unanswered look (null) leaves it to the time. */
export const linkWorks = (link: { revoked_at: string | null; expires_at: string }, seesHealth: boolean | null, now = Date.now()) =>
  !link.revoked_at && Date.parse(link.expires_at) > now && seesHealth !== false;
