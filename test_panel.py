"""Independent spot checks for the frozen 2026 release."""
import unittest
from build import panel, DATA, read_json


class PanelTest(unittest.TestCase):
    def setUp(self):
        self.p = panel()

    def test_coverage(self):
        self.assertEqual(len(self.p), 61)
        self.assertFalse({"OWID_EU27", "OWID_EUR", ""} & set(self.p))
        features = read_json(DATA / "map.json")
        self.assertEqual(set(self.p) - {x["id"] for x in features}, {"OWID_WRL"})
        for key in self.p.keys() - {"OWID_WRL"}:
            self.assertEqual(sum(x["id"] == key for x in features), 1)

    def test_known_values(self):
        world = self.p["OWID_WRL"]["rows"][2025]
        self.assertEqual(world["points"], 4300000 + 1700000 + 970000)
        self.assertEqual(world["sales"], 21200000)
        self.assertEqual(world["share"], 25)
        self.assertEqual(self.p["CHN"]["rows"][2025]["sales"], 13300000)
        self.assertEqual(self.p["NOR"]["rows"][2025]["share"], 97)
        self.assertIn("points", self.p["USA"]["rows"][2025])
        self.assertNotIn("ultra-fast", self.p["JPN"]["rows"][2025])
        self.assertNotIn(2025, self.p["SYC"]["rows"])

    def test_missing_and_join(self):
        self.assertTrue(any("sales" in r and "share" not in r for m in self.p.values()
                            for r in m["rows"].values()))
        for m in self.p.values():
            for row in m["rows"].values():
                if "points" in row:
                    self.assertEqual(row["points"], sum(row[c] for c in ("slow", "fast", "ultra-fast") if c in row))

if __name__ == "__main__":
    unittest.main()
