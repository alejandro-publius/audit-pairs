import unittest
from collections import Counter
from fractions import Fraction as F

from audit_pairs.analysis import family, policies, uniform
from audit_pairs.budget import Gate, Outcome, calibrate, combine_scores, distribution, evaluate
from audit_pairs.data import read_scores
from audit_pairs.stats import mean


class BudgetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.panel = read_scores()["full"]
        cls.groups = distribution(cls.panel, "mix", "max", "rubric")

    def test_fractional_boundary_and_threshold_endpoints(self):
        mass = Counter({90: 2, 60: 6, 40: 2})
        gate = calibrate(mass, F(1, 2))
        self.assertEqual(gate, Gate(60, F(1, 2)))
        self.assertEqual(gate.accept(90), 1)
        self.assertEqual(gate.accept(40), 0)
        self.assertEqual(calibrate(mass, F(0)).accept(100), 0)
        self.assertEqual(calibrate(mass, F(1)).accept(0), 1)
        self.assertEqual(calibrate(mass, F(1, 5)), Gate(90, 1))

    def test_exact_budget_on_fit_data(self):
        dist = Counter({2: F(3, 25), 3: F(4, 25), 10: F(18, 25)})
        for k in range(101):
            gate = calibrate(dist, F(k, 100))
            self.assertEqual(sum(w * gate.accept(s) for s, w in dist.items()), F(k, 100))

    def test_control_and_positive_totals_by_paper(self):
        for rows in self.groups.values():
            self.assertEqual(sum(x.weight for x in rows if x.grade is None), 1)
            self.assertEqual(sum(x.weight for x in rows if x.grade is not None), 1)

    def test_no_holdout_leak(self):
        groups = dict(self.groups)
        before = evaluate(groups, F(1, 4), F(1, 10))
        groups["hidden"] = [Outcome(F(0), F(1), None), Outcome(F(1), F(1), F(1))]
        after = evaluate(groups, F(1, 4), F(1, 10))
        for key in ["threshold", "tie_share"]:
            self.assertEqual(before["folds"]["hidden"][key], after["folds"]["hidden"][key])
        self.assertNotEqual(before["folds"]["hidden"]["review"], after["folds"]["hidden"]["review"])

    def test_extreme_budgets(self):
        self.assertEqual(evaluate(self.groups, F(0), F(1, 2))["mean"]["retained"], 0)
        for policy in ("mix", "repeat"):
            for rule in ("mean", "max", "min"):
                groups = distribution(self.panel, policy, rule, "rubric")
                result = evaluate(groups, F(1), F(1, 2))
                expected = uniform(family(policies(self.panel), mix=policy == "mix"))
                self.assertEqual(result["mean"]["retained"], mean(expected.values()))
                self.assertEqual(result["mean"]["review"], 1)

    def test_reject_invalid_settings(self):
        for prior in (F(0), F(1), F(-1, 10)):
            with self.assertRaises(ValueError):
                evaluate(self.groups, F(1, 4), prior)
        with self.assertRaises(ValueError):
            calibrate(Counter({1: 1}), F(2))
        with self.assertRaises(ValueError):
            distribution(self.panel, "unknown", "min", "rubric")

    def test_mean_keeps_half_points(self):
        self.assertEqual(combine_scores(70, 71, "mean"), F(141, 2))

    def test_grades_do_not_select_threshold(self):
        changed = {
            p: [x._replace(grade=F(0)) if x.grade is not None else x for x in rows]
            for p, rows in self.groups.items()
        }
        fit = evaluate(changed, F(1, 5), F(1, 3))
        self.assertEqual(fit["fit_all"], evaluate(self.groups, F(1, 5), F(1, 3))["fit_all"])
        self.assertEqual(fit["mean"]["retained"], F(0))
