import csv
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "import_market_csv.py"
SPEC = importlib.util.spec_from_file_location("mtech_import_market_csv", SCRIPT)
mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mod)

class MarketImportTests(unittest.TestCase):
    def test_control_characters_are_removed(self):
        self.assertEqual(mod.clean("Kia\x00Rio\x7f"), "KiaRio")

    def test_price_parser_handles_egp_text(self):
        self.assertEqual(mod.as_int("530,000 EGP"), 530000)

    def test_permission_manifest_requires_licence_for_public_license(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "feed.csv"
            p.write_text("brand,model,year,price,condition\n", encoding="utf-8")
            sidecar = p.with_name(p.name + ".permission.json")
            sidecar.write_text(json.dumps({
                "source_name":"Example","source_url":"https://example.com",
                "dataset_type":"used_car_listings","country":"EG","currency":"EGP",
                "permission_basis":"public_license","permission_reference":"checked"
            }), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "license_id and license_url"):
                mod.load_permission(p)

    def test_csv_accepts_only_explicit_used_egp_rows(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "feed.csv"
            with p.open("w", encoding="utf-8", newline="") as f:
                w = csv.writer(f)
                w.writerow(["brand","model","year","price","condition","country","currency","km","listing_id"])
                w.writerow(["Kia","Cerato","2021","850,000","used","EG","EGP","65000","abc-1"])
                w.writerow(["Kia","Sportage","2022","1,500,000","new","EG","EGP","0","abc-2"])
            meta = {"source_name":"Authorized feed"}
            good, bad = mod.parse_csv(p, meta, mod.date.today())
            self.assertEqual(len(good), 1)
            self.assertEqual(good[0]["price"], 850000)
            self.assertEqual(good[0]["km"], 65000)
            self.assertEqual(len(bad), 1)
            self.assertEqual(bad[0]["reason"], "condition_not_explicitly_used")

    def test_listing_identity_is_source_scoped(self):
        a = {"source":"Source A","listing_id":"123"}
        b = {"source":"Source B","listing_id":"123"}
        self.assertNotEqual(mod.identity(a), mod.identity(b))

if __name__ == "__main__":
    unittest.main()
