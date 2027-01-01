import csv
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

from scripts.import_market_csv import load_permission, parse_csv, identity, rebuild_benchmarks


class MarketImporterTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.csv_path = self.root / "snapshot.csv"
        self.meta = {
            "source_name": "Authorized test source",
            "source_url": "https://example.org/data",
            "dataset_type": "used_car_listings",
            "country": "EG",
            "currency": "EGP",
            "permission_basis": "owner_provided",
            "permission_reference": "Synthetic test fixture owned by M-Tech"
        }
        self.csv_path.with_name(self.csv_path.name + ".permission.json").write_text(
            json.dumps(self.meta), encoding="utf-8"
        )

    def write_csv(self, rows):
        with self.csv_path.open("w", encoding="utf-8", newline="") as f:
            fields = list(dict.fromkeys(key for row in rows for key in row))
            writer = csv.DictWriter(f, fieldnames=fields)
            writer.writeheader()
            writer.writerows(rows)

    def test_permission_manifest_accepted(self):
        self.assertEqual(load_permission(self.csv_path)["source_name"], "Authorized test source")

    def test_missing_permission_manifest_rejected(self):
        self.csv_path.with_name(self.csv_path.name + ".permission.json").unlink()
        with self.assertRaisesRegex(ValueError, "missing permission manifest"):
            load_permission(self.csv_path)

    def test_used_row_accepted_and_new_car_rejected(self):
        self.write_csv([
            {"brand":"Toyota","model":"Corolla","year":"2018","price":"700000","condition":"used","km":"90000","listing_id":"A1"},
            {"brand":"Toyota","model":"Corolla","year":"2026","price":"1200000","condition":"new","km":"0","listing_id":"A2"}
        ])
        accepted, rejected = parse_csv(self.csv_path, self.meta, date(2027, 1, 1))
        self.assertEqual(len(accepted), 1)
        self.assertEqual(accepted[0]["price"], 700000)
        self.assertEqual(rejected[0]["reason"], "condition_not_explicitly_used")

    def test_invalid_price_and_stale_observation_rejected(self):
        self.write_csv([
            {"brand":"Toyota","model":"Corolla","year":"2018","price":"0","condition":"used","listing_id":"A1"},
            {"brand":"Toyota","model":"Corolla","year":"2018","price":"700000","condition":"used","listing_id":"A2","observed_at":"2026-09-01"}
        ])
        accepted, rejected = parse_csv(self.csv_path, self.meta, date(2027, 1, 1))
        self.assertEqual(accepted, [])
        self.assertEqual(len(rejected), 2)

    def test_duplicate_identity_is_stable(self):
        a = {"source":"Test","listing_id":"A1"}
        b = {"source":"test","listing_id":"a1"}
        self.assertEqual(identity(a), identity(b))

    def test_benchmark_requires_three_comparables(self):
        rows = [
            {"brand":"Toyota","carModel":"Corolla","year":2018,"price":680000,"observed_at":"2026-12-01"},
            {"brand":"Toyota","carModel":"Corolla","year":2018,"price":700000,"observed_at":"2026-12-02"}
        ]
        self.assertEqual(rebuild_benchmarks(rows), [])
        rows.append({"brand":"Toyota","carModel":"Corolla","year":2018,"price":720000,"observed_at":"2026-12-03"})
        result = rebuild_benchmarks(rows)
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["median"], 700000)
        self.assertEqual(result[0]["count"], 3)


if __name__ == "__main__":
    unittest.main()
