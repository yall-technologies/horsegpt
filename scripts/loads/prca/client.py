"""Read-only client for the PRCA's public results feed (the JSON feed the ProRodeo site itself reads).

Ported from Kinnon's own PRCA pipeline: plain requests, a normal browser User-Agent, no login, one request at a
time with a 1 second pause. Endpoints: schedule (results list), results?rodeoid=, rodeo?id=.
"""
import time

import requests

BASE = "https://d1kfpvgfupbmyo.cloudfront.net/services/pro_rodeo.ashx/"
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
                    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"}
PAUSE_SECONDS = 1.0
ROUGH = {"BB", "SB", "BR"}


def api(endpoint, params):
    time.sleep(PAUSE_SECONDS)
    resp = requests.get(BASE + endpoint, params=params, headers=UA, timeout=30)
    if resp.status_code in (403, 429):
        raise RuntimeError(f"BLOCKED: {resp.status_code} on {endpoint}")
    resp.raise_for_status()
    return resp.json(), resp.url


def results_list(since):
    """Every rodeo on the results list that started on or after `since` (YYYY-MM-DD), newest first."""
    rows = []
    for index in range(1, 81):
        page, _ = api("schedule", {"type": "results", "page_size": "200", "index": str(index), "active": "true",
                                   "combine_results": "true"})
        data = page.get("data") or []
        rows += [r for r in data if (r.get("StartDate") or "")[:10] >= since]
        if not data or min((r.get("StartDate") or "") for r in data)[:10] < since:
            break
    return {r["RodeoId"]: r for r in rows}.values()


def runs(rodeo_id):
    """One row per contestant line in the rodeo's results: event, round, contestant, mark, place, payoff, stock."""
    page, url = api("results", {"rodeoid": rodeo_id})
    data = page.get("data") or []
    out = []
    for d in data[:1]:
        for event_code, rounds in (d.get("Events") or {}).items():
            if not isinstance(rounds, dict):
                continue
            for round_key, rows in rounds.items():
                for row in rows if isinstance(rows, list) else []:
                    c = (row.get("Contestant") or [{}])[0]
                    rough = event_code in ROUGH
                    out.append({"event_code": event_code, "round_key": str(round_key), "go_round": row.get("GoRound"),
                                "contestant_id": c.get("ContestantId"),
                                "contestant_name": f"{c.get('FirstName') or ''} {c.get('LastName') or ''}".strip(),
                                "hometown": c.get("Hometown"), "team_id": row.get("TeamId"),
                                "mark": row.get("Score") if rough else row.get("Time"),
                                "mark_type": "SCORE" if rough else "TIME", "place": row.get("Place"),
                                "payoff": row.get("Payoff"), "stock_name": row.get("StockName"),
                                "stock_contractor": row.get("ContractorName"),
                                "ride_timestamp": row.get("RideTimestamp")})
    return out, url
