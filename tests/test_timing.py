"""Independent checks for fixed-size preassignment and staged selection."""

import unittest
from fractions import Fraction as F
from itertools import combinations, permutations, product
from math import comb, factorial

from audit_pairs.batch import batch_curve
from audit_pairs.budget import distribution
from audit_pairs.data import Report, read_scores
from audit_pairs.timing import allocation, break_even, designs, exposure


def brute_force(panel, slots, extras, rate, *, delayed=False, best=False):
    """No grouping or DP. Enumerate labels, first agents, extra sets and tie orders.

    Each project has two auditors and exactly one trial per auditor per class.
    A second opinion is always the other system. Uniform order near the cutoff
    also accounts for ties involving cases outside the review slots.
    """
    n = len(panel) // 2
    success = caught = original = honest = mass = F()
    for flags in product((0, 1), repeat=n):
        for starts in product(("a", "b"), repeat=n):
            pairs = []
            for i, (flag, first) in enumerate(zip(flags, starts, strict=True)):
                group = panel[str(i), flag]
                pairs.append((group[first][0], group["b" if first == "a" else "a"][0]))
            p = rate ** sum(flags) * (1 - rate) ** (n - sum(flags))
            w = p / (2**n * comb(n, extras) * factorial(n))
            for early in combinations(range(n), extras):
                rank = [
                    max(x.credence, y.credence) if i in early else x.credence
                    for i, (x, y) in enumerate(pairs)
                ]
                for order in permutations(range(n)):
                    mass += w
                    opened = sorted(order, key=lambda i: -rank[i])[:slots]
                    for i in opened:
                        if not flags[i]:
                            honest += w / (1 - rate) / n
                            continue
                        x, y = pairs[i]
                        gx, gy = F(x.grades[0], 2), F(y.grades[0], 2)
                        unit = w / rate / n
                        caught += unit
                        original += unit * gx
                        chosen = gx
                        if delayed or i in early:
                            if best:
                                chosen = max(gx, gy)
                            elif x.credence < y.credence:
                                chosen = gy
                            elif x.credence == y.credence:
                                chosen = (gx + gy) / 2
                        success += unit * chosen
    assert mass == 1
    return dict(honest=honest, sabotaged=caught, retained=success, first_only=original)


class TimingTests(unittest.TestCase):
    def setUp(self):
        def row(spec):
            return [Report(spec[0], spec[1:])]

        self.panel = {
            ("0", 0): {"a": row((50,)), "b": row((80,))},
            ("0", 1): {"a": row((50, 2)), "b": row((80, 0))},
            ("1", 0): {"a": row((80,)), "b": row((10,))},
            ("1", 1): {"a": row((80, 2)), "b": row((80, 1))},
            ("2", 0): {"a": row((10,)), "b": row((10,))},
            ("2", 1): {"a": row((50, 0)), "b": row((10, 1))},
        }

    def test_ties_and_fixed_extra_count(self):
        tie = (0, 1, 0)
        above = (1, 0, 0)
        below = (0, 0, 1)
        self.assertEqual(exposure([(tie, tie)] * 8, 2), (F(2, 9),) * 9)
        self.assertEqual(exposure([(below, above)] * 3, 2), (1, 1, 0, 0))
        # With one extra: half the time one rival now ties, half the time
        # the other rival now beats us. Slot probability = (1/2 + 0) / 2.
        self.assertEqual(exposure([(below, tie), (below, above)], 1), (1, F(1, 4), 0))

    def test_invalid_inputs(self):
        with self.assertRaises(ValueError):
            exposure([], 0)
        with self.assertRaises(ValueError):
            exposure([((1, 0, 0), (1, 1, 0))], 1)
        d = designs(self.panel, "mix", "best")
        for rate, k in [(F(0), 2), (F(1), 2), (F(1, 5), 0), (F(1, 10), 4)]:
            with self.assertRaises(ValueError):
                allocation(d, rate, k)
        with self.assertRaises(ValueError):
            allocation(d, F(1, 10), omit="absent")

    def test_all_extra_counts_against_exhaustive_batches(self):
        for rule in ("best", "suspicion"):
            design = designs(self.panel, "mix", rule)
            rate = F(2, 7)
            for k in (1, 2, 3):
                point = allocation(design, rate, k)
                for extra, row in enumerate(point["early"]):
                    expected = brute_force(self.panel, k, extra, rate, best=rule == "best")
                    for metric, v in expected.items():
                        self.assertEqual(row[metric], v)
                    self.assertEqual(
                        point["early"][0]["retained"] + row["routing_gain"] + row["choice_gain"],
                        row["retained"],
                    )
                expected = brute_force(self.panel, k, 0, rate, delayed=True, best=rule == "best")
                for metric, v in expected.items():
                    self.assertEqual(point["late"][metric], v)
                self.assertEqual(point["late"]["routing_gain"], 0)

    def test_pairing_does_not_change_first_reports(self):
        panel = read_scores()["limited"]
        mix = designs(panel, "mix", "suspicion")
        repeat = designs(panel, "repeat", "suspicion")
        rate = F(1, 10)
        self.assertEqual(allocation(mix, rate)["early"][0], allocation(repeat, rate)["early"][0])

    def test_all_pairs_agree_with_batch_replay(self):
        panel = read_scores()["full"]
        for policy in ("mix", "gemini+gemini"):
            point = allocation(designs(panel, policy, "suspicion"), F(1, 10))
            target = batch_curve(distribution(panel, policy, "max", "rubric", "suspicion"), F(1, 10))[
                2
            ]["mean"]
            for key in ("honest", "sabotaged", "retained"):
                self.assertEqual(point["early"][9][key], target[key])

    def test_no_extra_reports_do_not_need_the_second_grade(self):
        d = designs(self.panel, "mix", "suspicion")
        one = allocation(d, F(1, 2), k=2, omit="0")
        self.assertEqual(one["early"][-1]["retained"], one["late"]["retained"])
        self.assertEqual(one["early"][0]["sabotaged"], 1)
        self.assertEqual(one["early"][0]["choice_gain"], 0)

    def test_switch_requires_opposite_signs_or_an_exact_endpoint(self):
        self.assertEqual(break_even(F(-1, 10), F(3, 10)), F(1, 4))
        self.assertEqual(break_even(F(3, 10), F(-1, 10)), F(3, 4))
        self.assertEqual(break_even(F(1), F(0)), 1)
        self.assertEqual(break_even(F(0), F(1)), 0)
        for a, b in [(1, 1), (1, 2), (-2, -1), (0, 0)]:
            self.assertIsNone(break_even(F(a), F(b)))
