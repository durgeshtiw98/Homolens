import math
import unittest

from api.catalog import TESTS, convert_value, resolve_test


class CatalogTests(unittest.TestCase):
    def test_report_aliases(self):
        aliases = {
            "Hb": "HGB", "Haemoglobin": "HGB", "PCV": "HCT",
            "RBC count": "RBC", "MCV": "MCV", "MCH": "MCH",
            "MCHC": "MCHC", "RDW-CV": "RDW", "Platelets": "PLT",
            "TLC": "WBC", "FBS": "GLU_F", "Fasting blood sugar": "GLU_F",
            "RBS": "GLU_R", "HbA1c": "HBA1C", "HDL-C": "HDL",
            "LDL-C": "LDL", "TG": "TG", "SGPT": "ALT",
            "SGPT (ALT)": "ALT", "SGOT": "AST", "Serum creatinine": "CREA",
            "UACR": "UACR", "TSH": "TSH", "Vitamin D (25-OH)": "VITD",
        }
        for alias, code in aliases.items():
            with self.subTest(alias=alias):
                self.assertEqual(resolve_test(alias)["code"], code)
        self.assertGreaterEqual(len(TESTS), 40)

    def test_analyte_specific_conversions(self):
        for code, value, unit, expected in [
            ("GLU_F", 5, "mmol/L", 90.091),
            ("GLU_R", 5, "mmol/L", 90.091),
            ("HDL", 1, "mmol/L", 38.67),
            ("TG", 1, "mmol/L", 88.57),
            ("CREA", 88.4, "µmol/L", 1),
            ("PLT", 298, "10^3/uL", 298000),
            ("HGB", 116, "g/L", 11.6),
            ("HBA1C", 42, "mmol/mol", 42 / 10.929 + 2.15),
        ]:
            with self.subTest(code=code):
                self.assertAlmostEqual(convert_value(code, value, unit), expected)

    def test_unknown_and_invalid_values_are_rejected(self):
        with self.assertRaises(KeyError):
            resolve_test("unknown test")
        with self.assertRaises(ValueError):
            convert_value("HGB", 1, "mmol/L")
        with self.assertRaises(ValueError):
            convert_value("HGB", math.nan, "g/dL")
        with self.assertRaises(ValueError):
            convert_value("HCT", 42, "")
        with self.assertRaises(ValueError):
            convert_value("TSH", 1, "MIU/L")

    def test_supplied_sample(self):
        import json
        from pathlib import Path

        sample = json.loads((Path(__file__).parent.parent / "sample_report.json").read_text())
        for result in sample["results"]:
            with self.subTest(code=result["code"]):
                self.assertEqual(resolve_test(result["name"])["code"], result["code"])
                self.assertEqual(convert_value(result["code"], result["value"], result["unit"]), result["value"])


if __name__ == "__main__":
    unittest.main()
