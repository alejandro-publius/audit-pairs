"""Synthetic matrices for the optional transcript-paper comparison."""

import unittest
from fractions import Fraction as F

from scripts.transcripts import bounds, extract, summarize


def sample():
    out = ["Major mechanisms (%) Minor mechanisms (%)"]
    for i in range(10):
        major = [100 if i == 0 or j == 0 else 50 if i == j else 75 for j in range(10)]
        minor = [100 if i == 0 or j == 0 else 50 if i == j else 25 for j in range(10)]
        title = "Humans + AI" if not i else "System " + str(i)
        out.append(title + " " + " ".join(str(x) for x in major + minor))
    return "\n".join(out + ["Figure D8. End"])


class TranscriptTests(unittest.TestCase):
    def test_excludes_human_and_averages_upper_triangle_once(self):
        result = extract(sample())
        major = result["major"]
        self.assertEqual(major["systems"], 9)
        self.assertEqual(major["unique_cross_pairs"], 36)
        self.assertEqual(major["cross_mean_pct"], 75)
        self.assertEqual(major["same_mean_pct"], 50)
        self.assertEqual(major["cross_sum_printed"], 2700)
        self.assertEqual(major["gap_printed_pp"], 25)
        self.assertEqual(major["rounding_and_rubric_pp"], (25, 25))
        self.assertEqual(result["minor"]["gap_printed_pp"], -25)
        self.assertEqual(major["omit_one_system_printed_pp"], (25, 25))

    def test_rounding_ends_are_conservative(self):
        self.assertEqual(bounds(12, 32), (4, 4))
        self.assertEqual(bounds(13, 32), (4, 4))
        self.assertEqual(bounds(50, 200), (99, 101))
        self.assertEqual(bounds(0, 34), (0, 0))
        self.assertRaises(ValueError, bounds, 1, 34)
        out = summarize([[50, 75, 25], [75, 50, 50], [25, 50, 50]], 2)
        self.assertEqual(out["cross_mean_pct"], F(50))
        self.assertEqual(out["omit_one_system_printed_pp"], (-25, 25))

    def test_input_layout_changes_fail_loudly(self):
        self.assertRaises(ValueError, extract, sample().replace("Humans + AI", "other"))
        self.assertRaises(ValueError, extract, sample().replace("75", "25", 1))
        self.assertRaises(ValueError, extract, sample().replace("Figure D8.", ""))
        self.assertRaises(ValueError, summarize, [[1, 2, 3], [2, 1, 1], [3]], 3)
