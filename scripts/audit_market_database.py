#!/usr/bin/env python3
"""Offline quality audit for the M-Tech Egyptian used-car market database.

This tool is deliberately read-only: it never calls Apify, the network, or any API.
It reports data-quality and coverage gaps without changing market-database.json.
"""
from __future__ import annotations

import argparse
import json
import re
import statistics
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from typing import Any

DEFAULT_INPUT = Path("market-database.json")
DEFAULT_OUTPUT = Path("market-audit-report.json")
MIN_PRICE = 10_000
MAX_PRICE = 30_000_000


def clean(value: Any) -> str:
    if value is None:
        return ""
    return re.sub(r"[\x00-\x1f\x7f]", "", str(value)).strip()


def identity_text(value: Any) -> str:
    """Conservative comparison key; does not rewrite or merge source names."""
    value = clean(value).casefold()
    value = re.sub(r"[\s_\-]+", " ", value)
    return value.strip()


def valid_int(value: Any) -> int | None:
    try:
        number = int(value)
        return number
    except (TypeError, ValueError, OverflowError):
        return None


def audit(data: dict[str, Any]) -> dict[str, Any]:
    rows = data.get("records")
    if not isinstance(rows, list):
        raise ValueError("Database field 'records' must be an array.")

    now_year = date.today().year
    valid_rows: list[dict[str, Any]] = []
    rejected = Counter()
    duplicate_ids = Counter()
    group_rows: dict[tuple[str, str, int], list[dict[str, Any]]] = defaultdict(list)
    display_names: dict[tuple[str, str], set[tuple[str, str]]] = defaultdict(set)
    mileage_flags = []
    future_years = []
    price_flags = []

    for index, row in enumerate(rows):
        if not isinstance(row, dict):
            rejected["not_object"] += 1
            continue

        brand = clean(row.get("brand"))
        model = clean(row.get("carModel"))
        year = valid_int(row.get("year"))
        price = valid_int(row.get("price"))

        if not brand:
            rejected["missing_brand"] += 1
        if not model:
            rejected["missing_model"] += 1
        if year is None or not 1980 <= year <= now_year + 2:
            rejected["invalid_year"] += 1
        if price is None or not MIN_PRICE < price < MAX_PRICE:
            rejected["invalid_price"] += 1
        if not brand or not model or year is None or not 1980 <= year <= now_year + 2:
            continue
        if price is None or not MIN_PRICE < price < MAX_PRICE:
            continue

        item = dict(row)
        item["_audit_index"] = index
        valid_rows.append(item)
        key = (identity_text(brand), identity_text(model), year)
        group_rows[key].append(item)
        display_names[(identity_text(brand), identity_text(model))].add((brand, model))

        listing_id = clean(row.get("listing_id"))
        if listing_id:
            duplicate_ids[listing_id] += 1

        km = valid_int(row.get("km"))
        if km is not None and (km < 0 or km > 1_000_000):
            mileage_flags.append({
                "brand": brand, "model": model, "year": year,
                "reason": "mileage_out_of_range", "km": km,
            })

        if year > now_year:
            future_years.append({"brand": brand, "model": model, "year": year})

    duplicate_listing_count = sum(count - 1 for count in duplicate_ids.values() if count > 1)

    for (brand_key, model_key, year), group in group_rows.items():
        prices = [int(x["price"]) for x in group]
        median = statistics.median(prices)
        for item in group:
            price = int(item["price"])
            if price > median * 5 or price < median / 5:
                price_flags.append({
                    "brand": clean(item.get("brand")),
                    "model": clean(item.get("carModel")),
                    "year": year,
                    "price": price,
                    "group_median": round(median),
                    "listing_index": item["_audit_index"],
                })

    sample_buckets = Counter()
    coverage_rows = []
    for (brand_key, model_key, year), group in sorted(group_rows.items()):
        count = len(group)
        confidence = "strong" if count >= 10 else "medium" if count >= 5 else "provisional" if count >= 3 else "insufficient"
        sample_buckets[confidence] += 1
        coverage_rows.append({
            "brand": clean(group[0].get("brand")),
            "model": clean(group[0].get("carModel")),
            "year": year,
            "listing_count": count,
            "confidence": confidence,
        })

    name_variants = []
    for variants in display_names.values():
        if len(variants) > 1:
            name_variants.append(sorted(
                [{"brand": brand, "model": model} for brand, model in variants],
                key=lambda x: (x["brand"].casefold(), x["model"].casefold())
            ))

    benchmarks = data.get("benchmarks")
    benchmark_rows = benchmarks if isinstance(benchmarks, list) else []
    benchmark_keys = {
        (identity_text(x.get("brand")), identity_text(x.get("carModel")), valid_int(x.get("year")))
        for x in benchmark_rows if isinstance(x, dict)
    }
    eligible_keys = {key for key, group in group_rows.items() if len(group) >= 3}
    missing_benchmarks = sorted(eligible_keys - benchmark_keys)

    report = {
        "audit_version": 1,
        "database_schema": data.get("schema"),
        "database_updated_at": data.get("updatedAt"),
        "audit_date": date.today().isoformat(),
        "summary": {
            "stored_records": len(rows),
            "valid_records": len(valid_rows),
            "rejected_records": len(rows) - len(valid_rows),
            "unique_brands": len({identity_text(x.get("brand")) for x in valid_rows}),
            "unique_brand_model_pairs": len(display_names),
            "unique_brand_model_year_groups": len(group_rows),
            "stored_benchmarks": len(benchmark_rows),
            "groups_with_3plus_listings": sum(1 for g in group_rows.values() if len(g) >= 3),
            "benchmark_groups_missing_from_file": len(missing_benchmarks),
            "duplicate_listing_id_excess_rows": duplicate_listing_count,
            "mileage_anomalies": len(mileage_flags),
            "price_outlier_flags": len(price_flags),
            "future_model_year_rows": len(future_years),
            "display_name_variant_groups": len(name_variants),
        },
        "sample_confidence": dict(sample_buckets),
        "rejection_reasons": dict(rejected),
        "missing_benchmarks": [
            {"brand_key": b, "model_key": m, "year": y}
            for b, m, y in missing_benchmarks[:500]
        ],
        "display_name_variants_review_only": name_variants[:300],
        "mileage_anomalies": mileage_flags[:300],
        "price_outlier_flags": price_flags[:500],
        "future_model_year_rows": future_years[:200],
        "coverage": coverage_rows,
        "notes": [
            "Asking prices are not completed-sale prices.",
            "Name variants are review candidates only; this audit never merges model names.",
            "A group with fewer than 3 valid listings is not eligible for a benchmark.",
            "Confidence tiers are coverage indicators, not a guarantee of market-price accuracy.",
        ],
    }
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    try:
        raw = json.loads(args.input.read_text(encoding="utf-8"))
        if not isinstance(raw, dict) or raw.get("schema") != "mtech-market-v1":
            raise ValueError("Unsupported or invalid market database schema.")
        report = audit(raw)
        args.output.write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        print(f"AUDIT_ERROR: {exc}", file=sys.stderr)
        return 2

    summary = report["summary"]
    print("MTECH_MARKET_AUDIT_OK")
    for key, value in summary.items():
        print(f"{key}: {value}")
    print("sample_confidence: " + json.dumps(report["sample_confidence"], ensure_ascii=False, sort_keys=True))
    print(f"report_written: {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
