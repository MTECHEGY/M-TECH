# M-Tech market data — free, permission-based import

This repository does **not** scrape marketplaces, bypass robots.txt, call Apify, or use paid APIs.
The monthly GitHub Actions job imports only CSV snapshots deliberately placed in `data/incoming/`
and accompanied by a permission manifest. With no eligible CSV, the production database is unchanged.

## Add a source snapshot

1. Obtain a CSV through a source's documented export, a data provider's explicit permission, an
   applicable open-data licence, or a file you own and are entitled to use.
2. Put it in `data/incoming/`, e.g. `snapshot-dec-2026.csv`.
3. Add the sidecar `snapshot-dec-2026.csv.permission.json` using the template below.
4. Ensure every row has brand, model, year, price, and an explicit used-car condition. Include
   country/currency when present. Prices must be EGP. Include listing_id or HTTPS listing URL.
5. Commit both files. The monthly workflow will validate and import them. You can also run the
   workflow manually from Actions → Free monthly M-Tech market data pipeline.

### Permission manifest template

```json
{
  "source_name": "Source name",
  "source_url": "https://example.com",
  "dataset_type": "used_car_listings",
  "country": "EG",
  "currency": "EGP",
  "permission_basis": "public_license",
  "permission_reference": "License or written authorization reference",
  "license_id": "CC-BY-4.0",
  "license_url": "https://creativecommons.org/licenses/by/4.0/"
}
```

Allowed `permission_basis` values:
- `public_license`: include a real licence identifier and licence URL that permit this use.
- `explicit_permission`: include a written permission reference.
- `owner_provided`: use only for data you own or are authorized to provide.

A website being publicly viewable or a dataset being downloadable does not, by itself, establish
permission for automated collection or commercial reuse. Do not mark a source as licensed unless
you have verified the actual terms. Do not include seller names, phone numbers, emails, or other
personal data.

## CSV columns

Headers are case-insensitive. Supported aliases include:
- brand / make / company
- model / carModel
- year / model_year
- price / asking_price
- condition (must explicitly say used, pre-owned, or مستعمل)
- km / mileage (optional)
- city / location (optional)
- listing_id / id or url / listing_url (at least one required)
- observed_at / snapshot_date (optional; defaults to import date)
- listing_date / published_at (optional)
- country and currency (optional, but if supplied must be Egypt and EGP)

The importer rejects invalid years, prices, currencies, countries, conditions, dates, and identities.
Rows observed more than 90 days ago are rejected. It removes duplicate listing identities, keeps
the newest observation, retains the rolling 90-day window, and rebuilds model/year benchmarks
only when at least three comparable records exist.

## Outputs

- `market-import-report.json`: file-by-file counts and before/after totals.
- `market-import-rejected.csv`: rejected row number and reason (no seller contact details).
- `market-audit.json`: independent quality audit.
- `market-database.json`: production data, changed only when at least one valid row is accepted.

No source CSV means no production price changes. The importer has no network code and cannot
spend money or consume API keys. A human must obtain and authorize each source snapshot.
