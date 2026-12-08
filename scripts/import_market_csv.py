#!/usr/bin/env python3
"""Import explicitly authorized Egyptian used-car CSV snapshots into M-Tech market DB.

No network access, scraping, API keys, paid services, or automatic source bypass.
Each CSV must have a matching <filename>.csv.permission.json sidecar.
"""
from __future__ import annotations
import csv, hashlib, json, re, statistics, sys
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
INBOX = ROOT / "data" / "incoming"
DB = ROOT / "market-database.json"
REPORT = ROOT / "market-import-report.json"
REJECTS = ROOT / "market-import-rejected.csv"
MIN_PRICE, MAX_PRICE = 10_000, 30_000_000
MAX_KM = 1_000_000
ALIASES = {
    "brand": ("brand", "make", "company", "manufacturer", "ماركة", "الشركة"),
    "model": ("carmodel", "model", "car_model", "موديل", "الفئة"),
    "year": ("year", "model_year", "manufacture_year", "سنة", "سنة الصنع"),
    "price": ("price", "asking_price", "price_egp", "السعر"),
    "km": ("km", "mileage", "kilometers", "odometer", "كيلومتر", "عداد"),
    "city": ("city", "location", "governorate", "المحافظة", "المدينة"),
    "listing_id": ("listing_id", "id", "ad_id", "رقم الإعلان"),
    "url": ("url", "listing_url", "link", "رابط"),
    "observed_at": ("observed_at", "snapshot_date", "date_observed", "تاريخ الرصد"),
    "listing_date": ("listing_date", "published_at", "posted_at", "تاريخ الإعلان"),
    "condition": ("condition", "car_condition", "حالة"),
    "country": ("country", "country_code", "الدولة"),
    "currency": ("currency", "عملة"),
}
def clean(v, limit=240):
    return re.sub(r"[\x00-\x1f\x7f]", "", str(v or "")).strip()[:limit]
def norm_key(s):
    return re.sub(r"[^a-z0-9_\u0600-\u06ff]", "", clean(s).lower())
def pick(row, key):
    for alias in ALIASES[key]:
        k = norm_key(alias)
        if k in row and clean(row[k]):
            return clean(row[k])
    return ""
def as_int(v):
    s = clean(v).replace(",", "").replace("٬", "").replace("٫", ".")
    s = re.sub(r"[^0-9.]", "", s)
    if not s: raise ValueError("missing_number")
    return int(float(s))
def load_permission(csv_path):
    sidecar = csv_path.with_name(csv_path.name + ".permission.json")
    if not sidecar.exists():
        raise ValueError(f"missing permission manifest: {sidecar.name}")
    meta = json.loads(sidecar.read_text(encoding="utf-8"))
    required = ("source_name", "source_url", "dataset_type", "country", "currency", "permission_basis", "permission_reference")
    missing = [k for k in required if not clean(meta.get(k))]
    if missing: raise ValueError("permission manifest missing: " + ", ".join(missing))
    if meta["dataset_type"] != "used_car_listings" or str(meta["country"]).upper() not in ("EG", "EGYPT") or str(meta["currency"]).upper() not in ("EGP", "LE"):
        raise ValueError("manifest must certify Egyptian used-car listings priced in EGP")
    basis = meta["permission_basis"]
    if basis not in ("explicit_permission", "public_license", "owner_provided"):
        raise ValueError("permission_basis must be explicit_permission, public_license, or owner_provided")
    if basis == "public_license" and not (clean(meta.get("license_id")) and clean(meta.get("license_url"))):
        raise ValueError("public_license requires license_id and license_url")
    if basis == "explicit_permission" and not clean(meta.get("permission_reference")):
        raise ValueError("explicit_permission requires a permission reference")
    parsed = urlparse(meta["source_url"])
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError("source_url must be a valid HTTPS URL")
    return meta
def parse_csv(path, meta, today):
    accepted, rejected = [], []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        if not reader.fieldnames: raise ValueError(f"{path.name}: CSV has no header")
        for line, original in enumerate(reader, 2):
            row = {norm_key(k): v for k, v in original.items() if k}
            try:
                brand, model = pick(row, "brand"), pick(row, "model")
                if not brand or not model: raise ValueError("missing_brand_or_model")
                year, price = as_int(pick(row, "year")), as_int(pick(row, "price"))
                if not 1980 <= year <= today.year + 1: raise ValueError("year_out_of_range")
                if not MIN_PRICE < price < MAX_PRICE: raise ValueError("price_out_of_range")
                condition = pick(row, "condition").lower()
                if condition not in ("used", "used car", "pre-owned", "preowned", "مستعمل", "مستعملة"):
                    raise ValueError("condition_not_explicitly_used")
                country = pick(row, "country").upper()
                if country and country not in ("EG", "EGYPT", "مصر"): raise ValueError("country_not_egypt")
                currency = pick(row, "currency").upper()
                if currency and currency not in ("EGP", "LE", "جنيه", "جنيه مصري"): raise ValueError("currency_not_egp")
                km_text = pick(row, "km")
                km = as_int(km_text) if km_text else None
                if km is not None and not 0 <= km <= MAX_KM: raise ValueError("mileage_out_of_range")
                observed = pick(row, "observed_at") or today.isoformat()
                observed = datetime.strptime(observed[:10], "%Y-%m-%d").date()
                if observed > today or observed < today - timedelta(days=90): raise ValueError("observation_date_outside_90_day_window")
                listing_date = pick(row, "listing_date")
                if listing_date:
                    listing_date = datetime.strptime(listing_date[:10], "%Y-%m-%d").date().isoformat()
                else: listing_date = ""
                url = pick(row, "url")
                if url and (urlparse(url).scheme != "https" or not urlparse(url).netloc): raise ValueError("invalid_listing_url")
                listing_id = pick(row, "listing_id")
                if not listing_id and not url: raise ValueError("missing_listing_identity")
                accepted.append({
                    "carModel": model, "year": year, "price": price,
                    "source": clean(meta["source_name"], 100),
                    "observed_at": observed.isoformat(), "listing_date": listing_date,
                    "listing_id": listing_id or url, "city": pick(row, "city"),
                    "km": km, "brand": brand, "url": url,
                })
            except Exception as exc:
                rejected.append({"file": path.name, "line": line, "reason": str(exc), "brand": pick(row, "brand"), "model": pick(row, "model")})
    return accepted, rejected
def identity(r):
    if clean(r.get("listing_id")): return "src:" + clean(r.get("source")).casefold() + ":id:" + clean(r["listing_id"]).casefold()
    if clean(r.get("url")): return "url:" + clean(r["url"]).casefold()
    raw = "|".join(str(r.get(k) or "") for k in ("brand","carModel","year","price","observed_at","city"))
    return "hash:" + hashlib.sha256(raw.encode()).hexdigest()
def rebuild_benchmarks(records):
    groups = defaultdict(list)
    for r in records:
        groups[(clean(r["brand"]).casefold(), clean(r["carModel"]), int(r["year"]))].append(r)
    result = []
    for (brand, model, year), rows in sorted(groups.items()):
        vals = [int(r["price"]) for r in rows]
        center = statistics.median(vals)
        vals = [v for v in vals if center / 5 <= v <= center * 5]
        if len(vals) < 3: continue
        q = statistics.quantiles(vals, n=4, method="inclusive")
        result.append({"brand":brand,"carModel":model,"year":year,"count":len(vals),
            "median":round(statistics.median(vals)),"average":round(statistics.mean(vals)),
            "min":min(vals),"max":max(vals),"q1":round(q[0]),"q3":round(q[2]),
            "month":max(r["observed_at"][:7] for r in rows)})
    return result
def main():
    today = datetime.now(timezone.utc).date()
    db = json.loads(DB.read_text(encoding="utf-8"))
    if db.get("schema") != "mtech-market-v1" or not isinstance(db.get("records"), list):
        raise SystemExit("ERROR: existing market database schema invalid; no changes made")
    files = sorted(INBOX.glob("*.csv")) if INBOX.exists() else []
    incoming, rejected, source_meta = [], [], []
    for path in files:
        try:
            meta = load_permission(path)
            rows, bad = parse_csv(path, meta, today)
            incoming.extend(rows); rejected.extend(bad)
            source_meta.append({"file":path.name,"source":meta["source_name"],"permission_basis":meta["permission_basis"],"accepted":len(rows),"rejected":len(bad)})
        except Exception as exc:
            rejected.append({"file":path.name,"line":0,"reason":"file_rejected: "+str(exc),"brand":"","model":""})
    cutoff = (today - timedelta(days=90)).isoformat()
    old = [r for r in db["records"] if isinstance(r,dict) and clean(r.get("observed_at")) >= cutoff]
    merged = {}
    for r in old + incoming:
        key = identity(r)
        previous = merged.get(key)
        # Keep the newest observation even when CSV filenames sort out of date.
        if previous is None or clean(r.get("observed_at")) >= clean(previous.get("observed_at")):
            merged[key] = r
    records = list(merged.values())
    report = {
        "schema":"mtech-market-import-v1","processedAt":datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00","Z"),
        "inputFiles":len(files),"acceptedRows":len(incoming),"rejectedRows":len(rejected),
        "databaseBefore":len(db["records"]),"databaseAfter":len(records),
        "benchmarksAfter":len(rebuild_benchmarks(records)),"sources":source_meta,
        "productionUpdated":bool(incoming),"policy":"Only manifest-authorized Egypt used-car EGP rows; 90-day observations; no network or paid APIs."
    }
    REPORT.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    with REJECTS.open("w",encoding="utf-8-sig",newline="") as f:
        w=csv.DictWriter(f,fieldnames=("file","line","reason","brand","model")); w.writeheader(); w.writerows(rejected)
    if incoming:
        db.update({"updatedAt":datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00","Z"),
                   "windowMonths":3,"recordsCount":len(records),"freshRecordsCount":len(incoming),
                   "source":"Multiple authorized Egyptian used-car listing sources; advertised asking prices, not completed-sale prices",
                   "records":records,"benchmarks":rebuild_benchmarks(records)})
        tmp=DB.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(db,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
        tmp.replace(DB)
    print(json.dumps(report,ensure_ascii=False,indent=2))
    print("No CSVs found: production database preserved." if not files else "")
    return 0
if __name__ == "__main__":
    try: raise SystemExit(main())
    except Exception as exc:
        print(f"IMPORT_ABORTED: {exc}",file=sys.stderr); raise
