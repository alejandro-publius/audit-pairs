"""Check worst-case bounds by changing individual rows and replaying actual report pairs."""

import unittest
from copy import deepcopy
from fractions import Fraction as F
from itertools import combinations, product

from audit_pairs.analysis import family, policies, uniform
from audit_pairs.data import SYSTEMS, Report, read_scores
from audit_pairs.regrading import grade_sensitivity
from audit_pairs.stats import mean


def direct(panel):
    fixed = policies(panel)
    mix = mean(uniform(family(fixed, mix=True)).values())
    return {
        "repeat": mix - mean(uniform(family(fixed, mix=False)).values()),
        "gemini+gemini": mix - mean(fixed["gemini", "gemini"].values()),
    }


def trials(grades):
    return {
        system: [Report(50, (g,)) for g in grades[2 * i : 2 * i + 2]]
        for i, system in enumerate(SYSTEMS)
    }


def replay_example(panel, example):
    """Realize the published count changes by editing individual first grades."""
    changed = deepcopy(panel)
    edits = 0
    for row in example:
        reports = changed[row["paper"], row["variant"]][row["system"]]
        targets = [g for g, count in enumerate(row["after"]) for _ in range(count)]
        surplus = []
        for i, report in enumerate(reports):
            if report.grades[0] in targets:
                targets.remove(report.grades[0])
            else:
                surplus.append(i)
        for i, grade in zip(surplus, targets, strict=True):
            old = reports[i]
            reports[i] = Report(old.credence, (grade, *old.grades[1:]))
            edits += 1
    return direct(changed), edits


class RegradingTests(unittest.TestCase):
    def assert_brute_force(self, panel, limit):
        result = grade_sensitivity(panel)
        cells = [
            (case, system, trial)
            for case, systems in panel.items()
            if case[1]
            for system, reports in systems.items()
            for trial in range(len(reports))
        ]
        self.assertEqual(result["reports"], len(cells))
        seen = {key: [] for key in direct(panel)}
        for k in range(limit + 1):
            for changes in combinations(cells, k):
                alternatives = [set(range(3)) - {panel[c][s][i].grades[0]} for c, s, i in changes]
                for grades in product(*alternatives):
                    updated = deepcopy(panel)
                    for (case, system, i), grade in zip(changes, grades, strict=True):
                        updated[case][system][i] = Report(50, (grade,))
                    for key, value in direct(updated).items():
                        seen[key].append(value)
            for key, values in seen.items():
                self.assertEqual(result[key]["bounds"][str(k)], (min(values), max(values)))

    def test_all_729_regradings_of_six_reports(self):
        self.assert_brute_force({("a", 1): trials([0, 2, 1, 1, 0, 0])}, 6)

    def test_allocate_two_edits_across_unequally_weighted_variants(self):
        panel = {
            ("a", 1): trials([0, 2, 1, 1, 0, 0]),
            ("b", 1): trials([2, 2, 0, 0, 1, 2]),
            ("b", 2): trials([0, 0, 1, 1, 2, 2]),
            ("a", 0): {s: [Report(50, ())] * 2 for s in SYSTEMS},
        }
        self.assert_brute_force(panel, 2)

    def test_existing_tie(self):
        result = grade_sensitivity({("a", 1): trials([1] * 6)})
        for key in ("repeat", "gemini+gemini"):
            self.assertEqual(result[key]["changes_to_tie_or_reverse"], 0)
            self.assertEqual(result[key]["example_counts"], [])

    def test_require_paired_trials(self):
        case = trials([0] * 6)
        case["gpt"].pop()
        with self.assertRaisesRegex(ValueError, "equal trial counts"):
            grade_sensitivity({("a", 1): case})

    def test_published_examples_reproduce_first_reversal(self):
        for regime, panel in read_scores().items():
            result = grade_sensitivity(panel)
            self.assertEqual(result["reports"], 165)
            expected = (10, 2) if regime == "full" else (8, 1)
            for key, k in zip(("repeat", "gemini+gemini"), expected, strict=True):
                row = result[key]
                self.assertEqual(row["changes_to_tie_or_reverse"], k)
                original = direct(panel)[key]
                self.assertEqual(row["bounds"]["0"], (original, original))
                before = row["bounds"][str(k - 1)]
                self.assertTrue(all(bound * original > 0 for bound in before))
                replayed, edits = replay_example(panel, row["example_counts"])
                self.assertEqual(edits, k)
                self.assertEqual(replayed[key], row["example_gap"])
                self.assertLessEqual(replayed[key] * original, F(0))
