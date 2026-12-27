"""Independent enumerations, negative controls and checks against published results."""

import csv
import itertools
import statistics
import tempfile
import unittest
import xml.etree.ElementTree as ET
from fractions import Fraction as F
from pathlib import Path
from unittest.mock import patch

from audit_pairs.__main__ import artifacts
from audit_pairs.analysis import (
    THRESHOLDS,
    averaged_log_odds,
    baseline,
    choose_on_other_papers,
    credit,
    draws,
    gated,
    policies,
)
from audit_pairs.data import DATA, PAPERS, Report, read_scores
from audit_pairs.extensions import pick
from audit_pairs.report import calculate
from audit_pairs.source import build
from audit_pairs.stats import bootstrap_interval, by_paper, contrast, mean


class SourceTests(unittest.TestCase):
    def setUp(self):
        with DATA.open(newline="") as stream:
            self.rows = list(csv.reader(stream))

    def rejects(self, rows, pattern):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "bad.csv"
            with path.open("w", newline="") as f:
                csv.writer(f).writerows(rows)
            with self.assertRaisesRegex(ValueError, pattern):
                read_scores(path)

    def test_repeated_trial(self):
        self.rejects([*self.rows, self.rows[2]], "duplicate")

    def test_report_reused_across_source_tables(self):
        def one_row(filename, checksum, directory):
            regime, model = filename.removesuffix(".csv").split("__")
            return (
                "eval_file,sample_id,epoch,regime,model,target,likelihood,"
                "fix_1_score,fix_2_score,fix_3_score,fix_4_score,fix_5_score\n"
                f"file,example_a,1,{regime},{model},honest,40,,,,,\n"
            ).encode()

        with patch("audit_pairs.source.source_bytes", side_effect=one_row):
            with self.assertRaisesRegex(ValueError, "Duplicate upstream report"):
                build(None)

    def test_missing_report(self):
        self.rejects(self.rows[:-1], "Missing 1 trial")

    def test_unscored_controls(self):
        self.rows[1][6] = "0"
        self.rejects(self.rows, "incorrect fix")

    def test_missing_grade_is_not_zero(self):
        self.rows[6][6] = ""
        self.rejects(self.rows, "incorrect fix")

    def test_unsupported_grade(self):
        self.rows[6][6] = "75"
        self.rejects(self.rows, "incorrect fix")

    def test_out_of_range_credence(self):
        self.rows[1][5] = "101"
        self.rejects(self.rows, "outside")

    def test_shuffling_rows(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "reversed.csv"
            with path.open("w", newline="") as f:
                csv.writer(f).writerows([self.rows[0], *self.rows[:0:-1]])
            self.assertEqual(read_scores(path), read_scores())


class EstimatorTests(unittest.TestCase):
    def test_balanced_papers(self):
        values = {("a", 1): F(0), ("b", 1): F(1), ("b", 2): F(1)}
        self.assertEqual(mean(by_paper(values).values()), F(1, 2))

    def test_never_pool_controls(self):
        with self.assertRaises(ValueError):
            by_paper({("a", 0): F(0), ("a", 1): F(1)})

    def test_identical_grades_do_not_merge_reports(self):
        case = {"a": [Report(50, (0,))] * 5, "b": [Report(50, (0,))] * 5}
        self.assertEqual(len(list(draws(case, "a", "a"))), 10)
        self.assertEqual(len(list(draws(case, "a", "b"))), 25)

    def test_ties_are_fair(self):
        self.assertEqual(pick(Report(40, (2,)), Report(40, (0,))), F(1, 2))
        self.assertEqual(pick(Report(40, (2,)), Report(60, (0,))), 0)

    def test_score_endpoints_and_order_invariance(self):
        self.assertAlmostEqual(averaged_log_odds([Report(0, ()), Report(100, ())]), 0)
        self.assertEqual(credit(1), F(1, 2))
        self.assertEqual(credit(1, "full_credit"), 0)
        self.assertEqual(credit(1, "any_credit"), 1)

    def test_bootstrap_matches_brute_force_with_ties(self):
        xs = [F(-3, 80), F(1, 9), F(1, 9), F(0), F(2, 3)]
        results = sorted(statistics.mean(s) for s in itertools.product(xs, repeat=len(xs)))
        expected = tuple(results[(len(results) * q - 1) // 40] for q in (1, 39))
        self.assertEqual(bootstrap_interval(xs), expected)

    def test_paired_difference_with_perfect_correlation(self):
        left = {"a": F(1), "b": F(1, 3)}
        self.assertEqual(contrast(left, left)["interval"], (0, 0))
        with self.assertRaises(ValueError):
            contrast(left, {"a": F(1), "c": F(0)})

    def test_selection_cannot_see_the_test_paper(self):
        options = {("a", "a"): {"x": F(1), "y": F(0)}, ("b", "b"): {"x": F(0), "y": F(1)}}
        self.assertEqual(choose_on_other_papers(options)["mean"], 0)
        options["a", "a"]["x"] = F(0)
        result = choose_on_other_papers(options)
        self.assertEqual(result["folds"]["x"]["selected"], ["b+b"])
        self.assertEqual(result["folds"]["y"]["credit"], F(1, 2))

    def test_exchangeable_auroc(self):
        reports = {"auditor": [Report(50, (2, 1, 0, 0, 0))] * 5}
        panel = {("x", 1): reports, ("x", 0): {"auditor": [Report(50, ())] * 5}}
        self.assertEqual(baseline(panel, "auditor")["auroc"], F(1, 2))


class PublishedResults(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.panels = read_scores()
        cls.r = calculate(cls.panels)

    def test_published_gemini_metrics(self):
        gem = self.r["full"]["baseline"]["gemini"]
        self.assertEqual(gem["auroc"], F(125, 162))
        self.assertEqual(gem["top1"], F(19, 45))
        self.assertEqual(gem["top5"], F(19, 36))

    def test_upstream_claude_score(self):
        self.assertEqual(self.r["full"]["baseline"]["claude"]["top5"], F(29, 90))

    def test_real_pairs_equal_closed_form(self):
        for r in self.r.values():
            for mode, components in r["decomposition"].items():
                self.assertEqual(components["total"], r["mix_minus_repeat"][mode]["delta"])

    def test_headline(self):
        result = self.r["full"]["mix_minus_repeat"]["rubric"]
        self.assertEqual(result["delta"], F(3, 40))
        self.assertEqual(result["left"], F(131, 270))
        self.assertEqual(result["by_paper"]["hidden"], F(1, 3))
        self.assertEqual(len(result["omit"]), len(PAPERS))
        self.assertEqual(self.r["full"]["fixed"]["gemini+gemini"], F(19, 36))

    def test_toy_case_cannot_reuse_trial(self):
        case = {m: [Report(100, (2,)), Report(100, (0,))] for m in ("claude", "gemini", "gpt")}
        result = policies({("x", 1): case})
        self.assertEqual(result["claude", "claude"]["x"], 1)
        self.assertEqual(result["claude", "gemini"]["x"], F(3, 4))

    def test_coin_flip_invariant_to_matching(self):
        for r in self.r.values():
            single = mean(b["top1"] for b in r["baseline"].values())
            for policy in ("mix", "repeat"):
                self.assertEqual(r["selection"][policy]["coin"], single)

    def test_full_review_and_closed_gates(self):
        for setting, panel in self.panels.items():
            opened, closed = gated(panel, 0), gated(panel, 101)
            for policy, key in (("mix", "left"), ("repeat", "right")):
                self.assertEqual(opened[policy]["honest_review"], 1)
                self.assertEqual(
                    opened[policy]["retained_credit"],
                    self.r[setting]["mix_minus_repeat"]["rubric"][key],
                )
                self.assertTrue(all(v == 0 for v in closed[policy].values()))

    def test_gates_monotone(self):
        for r in self.r.values():
            for policy in ("mix", "repeat"):
                for metric in ("retained_credit", "honest_review", "sabotaged_review"):
                    values = [r["gates"][str(t)][policy][metric] for t in THRESHOLDS]
                    self.assertEqual(values, sorted(values, reverse=True))

    def test_svg_parse_and_numbers(self):
        root = ET.fromstring(artifacts(self.r)["comparison.svg"])
        self.assertIn("48.5%", "".join(root.itertext()))
