"""The show office: posts one more run at a steady pace while the riders watch."""

import asyncio

import asyncpg

RUN = """insert into horsegpt.results (event_id, class_id, rider_name, horse_name, place, time_seconds, status)
values (
  '30000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  $1, 'Sample Horse', 200, 18, 'official')"""


async def score(database: str, every_s: float) -> None:
    db = await asyncpg.connect(database)
    try:
        n = 0
        while True:
            await asyncio.sleep(every_s)
            n += 1
            await db.execute(RUN, f"Sample Late Rider {n}")
    finally:
        await db.close()
