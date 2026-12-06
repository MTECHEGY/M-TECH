#!/usr/bin/env python3
"""Monthly M-Tech Egyptian used-car asking-price database updater.

Triggered now to perform the first real central market refresh.

Uses public Hatla2ee listings through the Apify actor with asynchronous polling. Asking prices are not
confirmed transaction prices. Keeps a rolling three-month window.
"""
from __future__ import annotations
import json, os, re, statistics, sys, time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from urllib.parse import quote

OUT = Path("market-database.json")
API = "https://api.apify.com/v2/acts/scrapingmonkey~hatla2ee-scraper"
# Hatla2ee's canonical used-listings search page. Brand catalog URLs were
# returning new-car catalogue entries through the previous actor configuration.
# Keep collection on the used-search endpoint and validate each returned row below.
SEARCH_MAKE = os.getenv("APIFY_MAKE", "").strip()
MAX_CARS = int(os.getenv("APIFY_MAX_CARS", "1"))
MIN_PRICE, MAX_PRICE = 10000, 30_000_000
# Fail closed if the source suddenly returns an unusually small/partial feed.
# This does not add API calls; it only validates the single scheduled collection.
MIN_FRESH_RECORDS = max(3, int(os.getenv("APIFY_MIN_FRESH_RECORDS", "10")))

def clean(v, limit=180):
    if v is None: return ""
    return re.sub(r"[\x00-\x1f\x7f]", "", str(v)).strip()[:limit]

def parse_date(v, fallback):
    s = clean(v, 40)
    if s:
        try:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
            if d.tzinfo is None: d = d.replace(tzinfo=timezone.utc)
            return d.astimezone(timezone.utc).date().isoformat()
        except ValueError:
            pass
    return fallback

def load_old():
    """Load the existing database without silently treating corruption as an empty database."""
    if not OUT.exists():
        return []
    try:
        data = json.loads(OUT.read_text(encoding="utf-8"))
    except Exception as exc:
        raise RuntimeError(f"Existing market database is unreadable; refusing to replace it: {exc}") from exc
    if not isinstance(data, dict) or data.get("schema") != "mtech-market-v1" or not isinstance(data.get("records"), list):
        raise RuntimeError("Existing market database has an invalid schema; refusing to replace it.")
    return data["records"]

def validate_token(token):
    """Check Apify account authentication separately from actor execution."""
    url = "https://api.apify.com/v2/users/me?token=" + quote(token, safe="")
    req = Request(url, headers={"Accept": "application/json", "User-Agent": "MTech-Market-Updater/1.0"}, method="GET")
    try:
        with urlopen(req, timeout=30) as response:
            data = json.loads(response.read().decode("utf-8"))
    except HTTPError as e:
        body = e.read().decode("utf-8", "replace")[:300]
        raise RuntimeError(f"APIFY_AUTH_CHECK_FAILED: /v2/users/me returned HTTP {e.code}: {body}") from e
    except (URLError, TimeoutError) as e:
        raise RuntimeError(f"APIFY_AUTH_CHECK_CONNECTION_FAILED: {e}") from e
    profile = data.get("data", data) if isinstance(data, dict) else None
    if not isinstance(profile, dict) or not profile.get("id"):
        keys = sorted(profile.keys()) if isinstance(profile, dict) else []
        raise RuntimeError(f"APIFY_AUTH_CHECK_FAILED: Apify response did not contain a user id; response keys={keys}")
    print("APIFY_AUTH_CHECK_OK: GitHub secret is accepted by Apify account API.")

def apify_json(url, token, payload=None, timeout=60):
    headers = {
        "Accept": "application/json",
        "User-Agent": "MTech-Market-Updater/1.0",
    }
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = Request(url + ("&" if "?" in url else "?") + "token=" + quote(token, safe=""),
                  data=data, headers=headers, method="POST" if data is not None else "GET")
    # Retry transient GET failures only. Never repeat the POST that starts a paid actor run.
    attempts = 5 if payload is None else 1
    for attempt in range(attempts):
        try:
            with urlopen(req, timeout=timeout) as response:
                body = response.read().decode("utf-8")
                return json.loads(body) if body else {}
        except HTTPError as e:
            body = e.read().decode("utf-8", "replace")[:700]
            if payload is None and e.code in (408, 425, 429, 500, 502, 503, 504) and attempt + 1 < attempts:
                delay = min(2 ** (attempt + 1), 16)
                print(f"APIFY_TRANSIENT_HTTP_RETRY: status={e.code} attempt={attempt + 1}/{attempts - 1} wait={delay}s", flush=True)
                time.sleep(delay)
                continue
            raise RuntimeError(f"Apify API HTTP {e.code}: {body}") from e
        except (URLError, TimeoutError) as e:
            if payload is None and attempt + 1 < attempts:
                delay = min(2 ** (attempt + 1), 16)
                print(f"APIFY_TRANSIENT_CONNECTION_RETRY: attempt={attempt + 1}/{attempts - 1} wait={delay}s", flush=True)
                time.sleep(delay)
                continue
            raise RuntimeError(f"Apify connection failed: {e}") from e
    raise RuntimeError("Apify API request exhausted its retry budget.")

def fetch_items(token):
    # Start asynchronously: run-sync-get-dataset-items has a hard 300-second
    # HTTP response ceiling, even when the client timeout is set higher.
    payload = {"mode": "hatla2ee_search", "maxResults": MAX_CARS}
    # An omitted make asks the actor for its default used-listing feed; "*" is rejected by its live validator.
    if SEARCH_MAKE and SEARCH_MAKE != "*": payload["make"] = SEARCH_MAKE
    started = apify_json(API + "/runs?timeout=1800", token, payload=payload, timeout=60)
    print("APIFY_CONFIGURED_RUN_TIMEOUT_SECS: 1800", flush=True)
    run = started.get("data", started) if isinstance(started, dict) else {}
    run_id = run.get("id")
    if not run_id:
        raise RuntimeError("APIFY_RUN_START_FAILED: response did not contain a run id")
    print(f"APIFY_RUN_STARTED: run_id={run_id}", flush=True)

    deadline = time.monotonic() + 32 * 60
    terminal = {"SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"}
    while time.monotonic() < deadline:
        time.sleep(15)
        status_data = apify_json(
            f"https://api.apify.com/v2/actor-runs/{quote(str(run_id), safe='')}",
            token, timeout=45
        )
        current = status_data.get("data", status_data) if isinstance(status_data, dict) else {}
        status = str(current.get("status") or "").upper()
        print(f"APIFY_RUN_STATUS: {status or 'UNKNOWN'}", flush=True)
        if status in terminal:
            if status != "SUCCEEDED":
                message = current.get("statusMessage") or current.get("status_message") or "no status message"
                raise RuntimeError(f"APIFY_ACTOR_{status}: {clean(message, 400)}")
            dataset_id = current.get("defaultDatasetId")
            if not dataset_id:
                raise RuntimeError("APIFY_RUN_SUCCEEDED_WITHOUT_DATASET")
            items = apify_json(
                f"https://api.apify.com/v2/datasets/{quote(str(dataset_id), safe='')}/items?clean=true&format=json",
                token, timeout=90
            )
            if not isinstance(items, list):
                raise RuntimeError("Apify dataset response was not a list")
            print(f"APIFY_DATASET_ITEMS: {len(items)}", flush=True)
            return items
    raise RuntimeError(f"APIFY_RUN_POLL_TIMEOUT: actor run {run_id} did not finish within 24 minutes")

def normalize(item, today):
    """Normalize dedicated Hatla2ee search rows; accept only verified used Egyptian listings."""
    if not isinstance(item, dict): return None
    if clean(item.get("result_type")).lower() != "hatla2ee_search": return None
    if clean(item.get("status")).lower() != "success": return None
    if clean(item.get("country")).upper() not in ("EG", "EGYPT"): return None
    if clean(item.get("currency")).upper() not in ("EGP", "LE", "EGP."): return None
    if clean(item.get("condition")).lower() not in ("used", "used car", "pre-owned", "preowned"): return None
    make, model = clean(item.get("make")), clean(item.get("model"))
    if not make or not model: return None
    try: year = int(str(item.get("year")).strip())
    except (ValueError, TypeError): return None
    try: price = int(float(item.get("price") or 0))
    except (ValueError, TypeError): return None
    if not 1980 <= year <= datetime.now(timezone.utc).year + 1: return None
    if not MIN_PRICE < price < MAX_PRICE: return None
    mileage = item.get("mileage")
    try: km = int(float(mileage)) if mileage not in (None, "") else None
    except (ValueError, TypeError): km = None
    if km is not None and clean(item.get("mileage_unit")).lower() not in ("km", "kms", "kilometer", "kilometers"):
        km = None
    listing_date = parse_date(item.get("published_at") or item.get("updated_at"), today)
    # observed_at is the date this updater actually re-observed the live listing.
    # Keep the seller publication date separately; it must not age a live listing out of the rolling window.
    return {
        "carModel": model, "year": year, "price": price, "source": "Hatla2ee",
        "observed_at": today, "listing_date": listing_date, "listing_id": clean(item.get("id") or item.get("url"), 240),
        "city": clean(item.get("location"), 100), "km": km, "brand": make,
        "url": clean(item.get("url"), 500),
    }

def month_floor(today):
    y, m = today.year, today.month
    m -= 2
    while m <= 0: m += 12; y -= 1
    return f"{y:04d}-{m:02d}"

def dedupe_and_filter(rows, today):
    """Keep a rolling three-month observation window and let fresh rows replace stale copies.

    Listing IDs/URLs are stable identities: when a live listing changes price, the newest
    observation replaces the previous copy instead of leaving the old price in the sample.
    """
    cutoff = month_floor(today)
    by_identity = {}
    anonymous = {}
    for r in rows:
        if not isinstance(r, dict): continue
        model = clean(r.get("carModel"))
        brand = clean(r.get("brand"), 80)
        try: year, price = int(r.get("year")), int(float(r.get("price")))
        except (ValueError, TypeError): continue
        date = clean(r.get("observed_at") or r.get("added_at"))[:10]
        if not model or not brand or not 1980 <= year <= today.year + 1 or not MIN_PRICE < price < MAX_PRICE: continue
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", date) or date[:7] < cutoff: continue
        listing = clean(r.get("listing_id"))
        url = clean(r.get("url"), 500)
        identity = ("id:" + listing) if listing else (("url:" + url) if url else "")
        normalized = {
            "carModel": model, "year": year, "price": price,
            "source": clean(r.get("source")) or "غير محدد",
            "observed_at": date, "listing_date": clean(r.get("listing_date"), 20),
            "listing_id": listing, "city": clean(r.get("city"), 100),
            "km": r.get("km") if isinstance(r.get("km"), (int, float)) else None,
            "brand": brand, "url": url,
        }
        if identity:
            # Iteration is old records followed by fresh records, so the latest wins.
            by_identity[identity] = normalized
        else:
            key = f"{brand.casefold()}|{model.casefold()}|{year}|{price}|{normalized['source'].casefold()}|{date}|{normalized['city'].casefold()}"
            anonymous[key] = normalized
    return list(by_identity.values()) + list(anonymous.values())

def build_benchmarks(records):
    groups = defaultdict(list)
    for r in records: groups[(clean(r.get("brand")).casefold(), r["carModel"], r["year"])].append(r)
    out = []
    for (brand, model, year), rows in sorted(groups.items()):
        vals = [r["price"] for r in rows if MIN_PRICE < int(r.get("price", 0)) < MAX_PRICE]
        if not vals: continue
        # Five-times rule catches common extra-zero / missing-zero listing errors.
        center = statistics.median(vals)
        filtered = [v for v in vals if center / 5 <= v <= center * 5]
        if len(filtered) >= 5:
            q1, q3 = statistics.quantiles(filtered, n=4, method="inclusive")[0], statistics.quantiles(filtered, n=4, method="inclusive")[2]
            iqr = q3 - q1
            robust = [v for v in filtered if q1 - 1.5 * iqr <= v <= q3 + 1.5 * iqr]
            if len(robust) >= 3: filtered = robust
        if len(filtered) < 3:
            continue
        out.append({
            "brand": brand, "carModel": model, "year": year, "count": len(filtered),
            "median": round(statistics.median(filtered)),
            "average": round(statistics.mean(filtered)),
            "min": min(filtered), "max": max(filtered),
            "q1": round(statistics.quantiles(filtered, n=4, method="inclusive")[0]),
            "q3": round(statistics.quantiles(filtered, n=4, method="inclusive")[2]),
            "month": max(r["observed_at"][:7] for r in rows),
        })
    return out

def rejection_diagnostics(items, today):
    """Summarize source validation failures without exposing seller data."""
    from collections import Counter
    reasons, conditions, statuses = Counter(), Counter(), Counter()
    for item in items:
        if not isinstance(item, dict):
            reasons["not_an_object"] += 1
            continue
        conditions[clean(item.get("condition")).lower() or "(missing)"] += 1
        statuses[clean(item.get("status")).lower() or "(missing)"] += 1
        if clean(item.get("result_type")).lower() != "hatla2ee_search":
            reasons["wrong_result_type"] += 1
        elif clean(item.get("status")).lower() != "success":
            reasons["source_row_not_success"] += 1
        elif clean(item.get("country")).upper() not in ("EG", "EGYPT"):
            reasons["country_not_egypt"] += 1
        elif clean(item.get("currency")).upper() not in ("EGP", "LE", "EGP."):
            reasons["currency_not_egp"] += 1
        elif clean(item.get("condition")).lower() not in ("used", "used car", "pre-owned", "preowned"):
            reasons["not_confirmed_used"] += 1
        elif not clean(item.get("make")) or not clean(item.get("model")):
            reasons["missing_make_or_model"] += 1
        else:
            reasons["other_normalization_rejection"] += 1
    print("APIFY_REJECTION_COUNTS: " + json.dumps(dict(reasons), ensure_ascii=False, sort_keys=True), flush=True)
    print("APIFY_CONDITION_COUNTS: " + json.dumps(dict(conditions), ensure_ascii=False, sort_keys=True), flush=True)
    print("APIFY_ROW_STATUS_COUNTS: " + json.dumps(dict(statuses), ensure_ascii=False, sort_keys=True), flush=True)

def main():
    token = os.getenv("APIFY_TOKEN", "").strip()
    if not token:
        print("ERROR: APIFY_TOKEN secret is missing", file=sys.stderr); return 2
    now = datetime.now(timezone.utc)
    today = now.date()
    validate_token(token)
    old = load_old()
    fresh_raw = fetch_items(token)
    fresh = [x for x in (normalize(item, today.isoformat()) for item in fresh_raw) if x]
    if fresh_raw and not fresh:
        # Safe schema diagnostics: no URLs, IDs, seller names, or personal data.
        print("APIFY_SCHEMA_KEYS: " + json.dumps(sorted(set().union(*(x.keys() for x in fresh_raw if isinstance(x, dict)))), ensure_ascii=False), flush=True)
        rejection_diagnostics(fresh_raw, today)
        for index, item in enumerate([x for x in fresh_raw if isinstance(x, dict)][:5], 1):
            preview = {k: item.get(k) for k in ("result_type", "status", "error_code", "error_message", "input", "country", "currency", "make", "model", "year", "price", "condition", "mileage", "mileage_unit", "location")}
            print(f"APIFY_SCHEMA_SAMPLE_{index}: " + json.dumps(preview, ensure_ascii=False, default=str)[:1200], flush=True)
    if len(fresh) < MIN_FRESH_RECORDS:
        raise RuntimeError(
            f"Apify returned only {len(fresh)} valid listings; minimum required is "
            f"{MIN_FRESH_RECORDS}. Existing database will be preserved."
        )
    combined = dedupe_and_filter(old + fresh, today)
    if len(fresh) == 0:
        raise RuntimeError("Apify returned no valid Egyptian used-car listings; refusing to overwrite the database.")
    if len(combined) == 0:
        raise RuntimeError("No valid records remain after validation.")
    result = {
        "schema": "mtech-market-v1",
        "updatedAt": now.isoformat(timespec="seconds").replace("+00:00", "Z"),
        "windowMonths": 3,
        "recordsCount": len(combined),
        "freshRecordsCount": len(fresh),
        "minimumFreshRecordsRequired": MIN_FRESH_RECORDS,
        "source": "Hatla2ee via Apify; advertised asking prices, not completed-sale prices",
        "records": combined,
        "benchmarks": build_benchmarks(combined),
    }
    OUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Saved {len(combined)} records ({len(fresh)} fresh); {len(result['benchmarks'])} model/year benchmarks.")
    return 0

if __name__ == "__main__":
    try: raise SystemExit(main())
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise

# Trigger a fresh monthly-market ingestion run after APIFY_TOKEN rotation.

# Diagnostic rerun after fixing GitHub Actions secret interpolation.

# Retry market refresh after Apify API token rotation.
