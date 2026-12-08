#!/usr/bin/env python3
"""Free, read-only quality audit for the M-Tech market database.

This job never calls paid scraping services and never changes market prices.
It validates the central file and writes a compact audit summary.
"""
from __future__ import annotations
import json
from collections import Counter
from datetime import datetime, timezone, timedelta
from pathlib import Path

DB = Path("market-database.json")
OUT = Path("market-audit.json")
MIN_PRICE, MAX_PRICE = 10_000, 30_000_000

def main() -> int:
    raw = json.loads(DB.read_text(encoding="utf-8"))
    if not isinstance(raw, dict) or raw.get("schema") != "mtech-market-v1":
        raise SystemExit("ERROR: invalid market database schema")
    rows = raw.get("records")
    if not isinstance(rows, list):
        raise SystemExit("ERROR: records must be a list")

    today = datetime.now(timezone.utc).date()
    cutoff = today - timedelta(days=90)
    brands, brand_models, years = set(), set(), set()
    sources, identities = Counter(), Counter()
    invalid, stale, future, missing_km = [], 0, 0, 0

    for i, row in enumerate(rows):
        if not isinstance(row, dict):
            invalid.append(i)
            continue
        brand = str(row.get("brand") or "").strip()
        model = str(row.get("carModel") or "").strip()
        try:
            year, price = int(row.get("year")), int(row.get("price"))
        except (TypeError, ValueError):
            invalid.append(i)
            continue
        if not brand or not model or not 1980 <= year <= today.year + 1 or not MIN_PRICE < price < MAX_PRICE:
            invalid.append(i)
            continue
        brands.add(brand.casefold())
        brand_models.add((brand.casefold(), model.casefold()))
        years.add(year)
        sources[str(row.get("source") or "unknown")] += 1
        if row.get("km") is None:
            missing_km += 1
        date_text = str(row.get("observed_at") or "")[:10]
        try:
            observed = datetime.strptime(date_text, "%Y-%m-%d").date()
            stale += observed < cutoff
            future += observed > today
        except ValueError:
            invalid.append(i)
        identity = str(row.get("listing_id") or row.get("url") or "").strip()
        if identity:
            identities[identity] += 1

    duplicate_ids = sum(n - 1 for n in identities.values() if n > 1)
    if invalid:
        raise SystemExit(f"ERROR: {len(invalid)} invalid records; database left untouched")

    benchmarks = raw.get("benchmarks") if isinstance(raw.get("benchmarks"), list) else []
    report = {
        "schema": "mtech-market-audit-v1",
        "auditedAt": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "databaseUpdatedAt": raw.get("updatedAt"),
        "recordsCount": len(rows),
        "brandCount": len(brands),
        "brandModelCount": len(brand_models),
        "yearRange": [min(years), max(years)] if years else [],
        "sourceCounts": dict(sorted(sources.items())),
        "benchmarkCount": len(benchmarks),
        "staleOver90Days": stale,
        "futureObservedDates": future,
        "missingMileage": missing_km,
        "duplicateListingIdentities": duplicate_ids,
        "invalidRecords": len(invalid),
        "priceMutation": False,
        "paidServicesCalled": False,
    }
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
