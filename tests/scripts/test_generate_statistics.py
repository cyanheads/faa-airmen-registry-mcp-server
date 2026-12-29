"""Check the annual generator without downloading or bundling the FAA workbook."""
import runpy
import unittest
from pathlib import Path

generator = runpy.run_path(str(Path(__file__).resolve().parents[2] / "scripts/generate-statistics.py"))


class WorkbookTest(unittest.TestCase):
    def test_observations(self):
        value = generator["value"]
        self.assertEqual(value("N/Ap", 13), "N/Ap")
        self.assertEqual(value("35.799999999999997", 13), 35.8)
        self.assertEqual(value("0", 17), 0)
        for text, table in [("", 17), ("N/Ap", 1), ("-1", 5), ("36.52", 13)]:
            with self.subTest(text=text, table=table), self.assertRaises(ValueError):
                value(text, table)

    def test_table_specific_labels(self):
        category = generator["category"]
        self.assertEqual(category("Airline Transport", 1), ["airline_transport", "Airline Transport", "Airplane"])
        self.assertEqual(category("Airline Transport 1/", 5), ["airline_transport", "Airline Transport", "Pilot"])
        self.assertEqual(category("Glider (only ) 4,5/", 1), ["glider_only", "Glider (only)", "Pilot"])
        self.assertEqual(generator["label"]("AA (Americas)5"), "AA (Americas)")
        with self.assertRaises(ValueError):
            category("Unexpected category", 1)


if __name__ == "__main__":
    unittest.main()
