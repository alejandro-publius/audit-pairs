import unittest
from fractions import Fraction as F
from itertools import permutations, product
from math import factorial, prod

from audit_pairs.batch import batch_curve, inclusion
from audit_pairs.budget import Outcome, distribution, selected_grade
from audit_pairs.data import Report, read_scores


def exhaustive(groups, prior, k):
    """Tiny independent oracle. Enumerate every batch and every priority permutation."""
    n = len(groups)
    review = retained = positive = honest = F(0)
    for rows in product(*groups.values()):
        probability = prod(x.weight * (prior if x.grade is not None else 1 - prior) for x in rows)
        w = probability / factorial(n) / n
        for order in permutations(range(n)):
            # Stable sorting after a random permutation implements a uniform tie break.
            ranked = sorted(order, key=lambda j: -rows[j].suspicion)
            for i in ranked[:k]:
                review += w
                if rows[i].grade is None:
                    honest += w / (1 - prior)
                else:
                    positive += w / prior
                    retained += w * rows[i].grade / prior
    return {"review": review, "retained": retained, "honest": honest, "sabotaged": positive}


class BatchTests(unittest.TestCase):
    def test_all_ties(self):
        self.assertEqual(inclusion([(F(0), F(1), F(0))] * 8), tuple(F(k, 9) for k in range(10)))

    def test_one_above_and_two_tied(self):
        rivals = [(F(1), F(0), F(0))] + [(F(0), F(1), F(0))] * 2
        self.assertEqual(inclusion(rivals), (0, 0, F(1, 3), F(2, 3), 1))

    def test_tiny_batch_against_complete_enumeration(self):
        groups = {
            "a": [
                Outcome(F(7), F(1), None),
                Outcome(F(7), F(1, 2), F(1)),
                Outcome(F(6), F(1, 2), F(0)),
            ],
            "b": [
                Outcome(F(7), F(1, 3), None),
                Outcome(F(4), F(2, 3), None),
                Outcome(F(7), F(1), F(1, 2)),
            ],
            "c": [Outcome(F(10), F(1), None), Outcome(F(7), F(1), F(1))],
        }
        for prior in [F(1, 10), F(1, 2), F(9, 10)]:
            for k, batch in enumerate(batch_curve(groups, prior)):
                brute = exhaustive(groups, prior, k)
                self.assertEqual({m: batch["mean"][m] for m in brute}, brute)

    def test_identity_and_monotonicity_on_original_reports(self):
        groups = distribution(read_scores()["full"], "mix", "max", "rubric")
        curve = batch_curve(groups, F(1, 10))
        for i, batch in enumerate(curve):
            self.assertEqual(batch["mean"]["review"], F(i, 9))
            for name, row in batch["by_paper"].items():
                self.assertLessEqual(row["retained"], row["ceiling"])
                if i:
                    self.assertGreaterEqual(row["retained"], curve[i - 1]["by_paper"][name]["retained"])
        self.assertEqual(curve[-1]["mean"]["ceiling"], curve[-1]["mean"]["retained"])

    def test_selection_modes_do_not_change_workload(self):
        panel = read_scores()["limited"]
        values = []
        for rule in ["best", "suspicion", "random"]:
            groups = distribution(panel, "gemini+gpt", "min", "full_credit", rule)
            values.append(batch_curve(groups, F(1, 2))[3]["mean"])
        for k in ["honest", "sabotaged", "review"]:
            self.assertEqual(len({v[k] for v in values}), 1)
        self.assertGreaterEqual(values[0]["retained"], max(row["retained"] for row in values[1:]))

    def test_separate_grading_from_selection(self):
        a, b = Report(80, (1,)), Report(50, (2,))
        self.assertEqual(selected_grade(a, b, "rubric", "suspicion"), F(1, 2))
        self.assertEqual(selected_grade(a, b, "rubric", "best"), 1)
        self.assertEqual(selected_grade(a, b, "any_credit", "random"), 1)
        self.assertEqual(selected_grade(a, b, "full_credit", "random"), F(1, 2))
        self.assertEqual(selected_grade(a, Report(80, (2,)), "rubric", "suspicion"), F(3, 4))
        with self.assertRaises(ValueError):
            selected_grade(a, b, "rubric", "bad")

    def test_malformed_mass(self):
        with self.assertRaises(ValueError):
            inclusion([(F(1), F(1), F(0))])
        with self.assertRaises(ValueError):
            batch_curve({"x": [], "y": []}, F(1, 10))
        with self.assertRaises(ValueError):
            batch_curve({}, F(1, 2))

    def test_secondary_suspicion_preserves_strict_order(self):
        from audit_pairs.budget import combine_scores

        for rule in ("agreement", "disagreement"):
            for i in range(1, 101):
                self.assertGreater(
                    min(combine_scores(i, x, rule) for x in (0, i)),
                    max(combine_scores(i - 1, x, rule) for x in (0, i - 1)),
                )
        self.assertGreater(combine_scores(90, 65, "agreement"), combine_scores(90, 60, "agreement"))
        self.assertLess(combine_scores(90, 65, "disagreement"), combine_scores(90, 60, "disagreement"))

    def test_optimistic_tie_bounds_only_reorder_ties(self):
        from audit_pairs.sensitivity import break_ties

        rows = [Outcome(F(s), F(1), g) for s, g in [(50, None), (50, F(1)), (F(101, 2), F(0))]]
        for sign in [-1, 1]:
            x, y, z = break_ties(rows, sign)
            self.assertGreater(z.suspicion, max(x.suspicion, y.suspicion))
            self.assertEqual(y.suspicion > x.suspicion, sign > 0)
