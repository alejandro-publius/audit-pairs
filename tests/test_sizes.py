"""The secondary comparison must keep papers and variants correctly weighted."""

import copy
import json
import unittest
from fractions import Fraction as F

from audit_pairs.data import ROOT, Report
from selector.replay import Rating
from selector.sizes import disagreement, verify_schedules
from selector.weights import PRIMARY, READERS


class SizeTests(unittest.TestCase):
    def setUp(self):
        # Three small cases, two of them variants of a single paper.
        self.panel = {}
        self.normal = {}
        self.opposite = {}
        self.tied = {}
        for paper, v in (("one", 1), ("one", 2), ("two", 1)):
            case = {}
            for system in ("a", "b"):
                different = paper == "one" and v == 1
                case[system] = [Report(50, (int(different and system == "a"),))]
                key = ("full", system, paper, v, 1)
                x = F(system == "a")
                self.normal[key] = Rating(5, 7, x, -x)
                y = -x if different else x
                self.opposite[key] = Rating(5, 7, y, -y)
                self.tied[key] = Rating(5, 7, F(0), F(0))
            self.panel[paper, v] = case

    def test_only_relevant_variant_changes(self):
        d = disagreement(self.panel, "full", self.normal, self.opposite)
        self.assertEqual(d["all"], F(1, 4))
        self.assertEqual(d["unequal_grade_share"], F(1, 4))
        self.assertEqual(d["given_unequal"], 1)

    def test_ties_have_half_weight(self):
        for a, b in [(self.tied, self.normal), (self.normal, self.tied)]:
            result = disagreement(self.panel, "full", a, b)
            self.assertEqual(result["all"], F(1, 2))
            self.assertEqual(result["given_unequal"], F(1, 2))
        self.assertEqual(disagreement(self.panel, "full", self.tied, self.tied)["all"], 0)

    def test_empty_stratum_is_reported_as_absent(self):
        self.panel.pop(("one", 1))
        d = disagreement(self.panel, "full", self.normal, self.opposite)
        self.assertIsNone(d["given_unequal"])
        self.assertEqual(d["unequal_grade_share"], 0)

    def test_primary_checkpoint_is_fixed(self):
        self.assertEqual(PRIMARY.size, "1.7B")
        self.assertEqual(len({x.digest for x in READERS.values()}), 3)
        for name, reader in READERS.items():
            self.assertRegex(reader.digest, r"^[0-9a-f]{64}$")
            self.assertIn("Qwen3-" + name + "-GGUF/resolve/" + reader.revision + "/", reader.url)
            self.assertTrue(reader.url.endswith(reader.filename))


class ScheduleChecks(unittest.TestCase):
    def setUp(self):
        primary = json.loads((ROOT / "results" / "cutoff.json").read_text(encoding="utf-8"))
        self.other = copy.deepcopy(primary)
        self.other["margins_sha256"] = "other"
        self.schedules = {PRIMARY.size: primary, "test": self.other}
        self.runs = {
            key: {"run": {"margins_sha256": schedule["margins_sha256"]}}
            for key, schedule in self.schedules.items()
        }
        self.row = self.other["limited"]["curve"][4]

    def test_permits_real_reader_differences(self):
        self.row["policies"]["choice"]["credit"] += 0.01
        self.row["policies"]["cutoff"]["tokens"] += 2
        verify_schedules(self.schedules, self.runs)

    def test_rejects_mismatched_experiment(self):
        self.other["prior"] = 0.2
        self.assertRaisesRegex(ValueError, "workload", verify_schedules, self.schedules, self.runs)
        self.other["margins_sha256"] = "inconsistent"
        self.assertRaisesRegex(
            ValueError, "different runs", verify_schedules, self.schedules, self.runs
        )

    def test_rejects_control_workload_or_cutoff_change(self):
        for entry, key, reason in [
            (self.row["policies"]["agreement"], "credit", "control"),
            (self.row["policies"]["both"], "prompts", "prompts"),
            (self.row, "contested", "ties"),
        ]:
            old = entry[key]
            entry[key] = old + 0.001
            self.assertRaisesRegex(ArithmeticError, reason, verify_schedules, self.schedules, self.runs)
            entry[key] = old
