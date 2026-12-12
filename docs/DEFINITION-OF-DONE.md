# Done means

A piece of work is done only when all of these are true:

1. It does what the user needed, checked by running it, not by reading it.
2. Tests cover the rule it enforces, including the ways it should refuse.
3. `npm test` and `npm run test:db` pass.
4. The stop point ran and its report is in `docs/stop-points/`.
5. No secret, real customer data or personal contact info is in the commit.
6. `docs/AREAS.md` and `docs/STATUS.md` say where it stands.
7. Anything that touches money, a live database, a deploy or the law has Kinnon's yes in writing.
