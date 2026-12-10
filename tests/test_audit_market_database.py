import unittest
from unittest.mock import patch

from scripts.audit_market_database import audit


class MarketAuditTests(unittest.TestCase):
    def record(self, brand="Nissan", model="Sunny", year=2022, price=600000, **extra):
        row = {"brand": brand, "carModel": model, "year": year, "price": price}
        row.update(extra)
        return row

    def test_sample_confidence_and_group_counts(self):
        records = [
            self.record(price=600000, listing_id="1"),
            self.record(price=620000, listing_id="2"),
            self.record(price=640000, listing_id="3"),
            self.record(brand="Hyundai", model="Verna", year=2010, price=250000),
        ]
        report = audit({"records": records, "benchmarks": []})
        self.assertEqual(report["summary"]["valid_records"], 4)
        self.assertEqual(report["summary"]["unique_brand_model_year_groups"], 2)
        self.assertEqual(report["sample_confidence"]["provisional"], 1)
        self.assertEqual(report["sample_confidence"]["insufficient"], 1)
        self.assertEqual(report["summary"]["benchmark_groups_missing_from_file"], 1)

    def test_invalid_records_are_rejected_without_crashing(self):
        records = [
            None,
            self.record(brand="", price=600000),
            self.record(year="not-a-year"),
            self.record(price=0),
        ]
        report = audit({"records": records, "benchmarks": []})
        self.assertEqual(report["summary"]["valid_records"], 0)
        self.assertEqual(report["summary"]["rejected_records"], 4)
        self.assertGreaterEqual(report["rejection_reasons"]["not_object"], 1)
        self.assertGreaterEqual(report["rejection_reasons"]["missing_brand"], 1)
        self.assertGreaterEqual(report["rejection_reasons"]["invalid_year"], 1)
        self.assertGreaterEqual(report["rejection_reasons"]["invalid_price"], 1)

    def test_duplicate_ids_mileage_and_price_outlier_are_flagged(self):
        records = [
            self.record(price=600000, listing_id="same", km=90000),
            self.record(price=610000, listing_id="same", km=95000),
            self.record(price=620000, listing_id="third", km=2_000_000),
            self.record(price=8_000_000, listing_id="outlier", km=100000),
        ]
        report = audit({"records": records, "benchmarks": []})
        self.assertEqual(report["summary"]["duplicate_listing_id_excess_rows"], 1)
        self.assertEqual(report["summary"]["mileage_anomalies"], 1)
        self.assertGreaterEqual(report["summary"]["price_outlier_flags"], 1)

    def test_future_year_is_flagged(self):
        with patch("scripts.audit_market_database.date") as mock_date:
            mock_date.today.return_value.year = 2026
            mock_date.today.return_value.isoformat.return_value = "2026-12-07"
            report = audit({
                "records": [self.record(year=2027)],
                "benchmarks": [],
            })
        self.assertEqual(report["summary"]["future_model_year_rows"], 1)

    def test_missing_records_array_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "records.*array"):
            audit({"benchmarks": []})


if __name__ == "__main__":
    unittest.main()
