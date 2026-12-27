"""Independent enumeration of project draws, cutoff lotteries and reused calls."""

import math
import unittest
from collections import Counter
from dataclasses import replace
from fractions import Fraction as F
from itertools import permutations, product

from audit_pairs.data import Report
from selector.replay import Candidate, Rating
from selector.schedule import Draw, pair, positions, simulate


def tiny():
    # The first paper can supply a blank control. Scores of 80 form a contested
    # tie in some batches and an entirely admitted group in others.
    a, b = F(1, 3), F(2, 3)
    return {
        "u": [
            Draw(a, 80, 20, 0, None, 0, 0, None, None),
            Draw(b, 80, 80, 26, F(0), 4, 128, F(1, 2), F(1)),
        ],
        "v": [
            Draw(b, 95, 10, 12, F(-1), 2, 58, None, None),
            Draw(a, 80, 25, 58, F(2), 4, 512, F(1), F(0)),
        ],
        "w": [
            Draw(a, 80, 70, 76, F(-9), 4, 230, None, None),
            Draw(b, 40, 30, 26, F(2), 4, 128, F(0), F(1, 2)),
        ],
    }


def brute(draws, cap):
    """Pick a total order uniformly, then stable-sort using only observed keys."""
    metrics = {s: Counter() for s in ("neither", "choice", "cutoff", "both", "length", "agreement")}
    joint = Counter()
    n = len(draws)
    for rows in product(*draws.values()):
        mass = math.prod(x.probability for x in rows)
        joint["affected"] += mass * sum(x.suspicion_credit is not None for x in rows)
        scores = sorted((x.high for x in rows), reverse=True)
        contested = set()
        if 0 < cap < n and scores[cap - 1] == scores[cap]:
            contested = {i for i in range(n) if rows[i].high == scores[cap]}
            joint["contested"] += mass
            joint["tied_projects"] += mass * len(contested)
        for order in permutations(range(n)):
            w = mass / math.factorial(n)
            for policy, totals in metrics.items():
                # Separate ranking implementation, independent of Draw.priority.
                keys = []
                for row in rows:
                    if policy in ("cutoff", "both"):
                        second = -math.inf if row.margin is None else row.margin
                    elif policy == "length":
                        second = row.length
                    elif policy == "agreement":
                        second = row.low
                    else:
                        second = 0
                    keys.append((row.high, second))
                review = set(sorted(order, key=keys.__getitem__, reverse=True)[:cap])
                use = policy in ("choice", "both")
                calls = set(review) if use else set()
                if policy in ("cutoff", "both"):
                    calls.update(contested)
                totals["tokens"] += w * sum(rows[i].tokens for i in calls)
                totals["prompts"] += w * sum(rows[i].prompts for i in calls)
                for i in review:
                    row = rows[i]
                    g = row.reader_credit if use else row.suspicion_credit
                    if g is None:
                        totals["honest_reviewed"] += w
                    else:
                        totals["affected_reviewed"] += w
                        totals["credit"] += w * g
    for row in metrics.values():
        row["credit"] = F(row["credit"]) / joint["affected"]
        row["affected_reviewed"] = F(row["affected_reviewed"]) / joint["affected"]
        row["honest_reviewed"] = F(row["honest_reviewed"]) / (n - joint["affected"])
    return joint, metrics


class ScheduleTests(unittest.TestCase):
    def test_exhaustive(self):
        draws = tiny()
        result = simulate(draws, (0, 1, 2, 3))
        for cap, actual in result.items():
            with self.subTest(cap=cap):
                totals, expected = brute(draws, cap)
                self.assertEqual(actual["policies"], expected)
                self.assertEqual(actual["contested"], totals["contested"])
                self.assertEqual(actual["tied_projects"], totals["tied_projects"])
                self.assertEqual(
                    actual["cutoff_effect"],
                    expected["cutoff"]["credit"] - expected["neither"]["credit"],
                )

    def test_exact_ties_after_reader(self):
        draws = {p: [replace(r, high=80, margin=F(0)) for r in rows] for p, rows in tiny().items()}
        result = simulate(draws, (1, 3))
        at_one = result[1]["policies"]
        self.assertEqual(result[1]["contested"], 1)
        self.assertEqual(result[1]["cutoff_effect"], 0)
        self.assertEqual(at_one["both"]["prompts"], at_one["cutoff"]["prompts"])
        self.assertEqual(at_one["both"]["credit"], at_one["choice"]["credit"])
        self.assertEqual(result[3]["policies"]["cutoff"]["prompts"], 0)
        self.assertEqual(result[3]["policies"]["both"], result[3]["policies"]["choice"])

    def test_group_that_fits_is_free(self):
        result = positions([(F(0), F(1), F(0)), (F(0), F(0), F(1))], (1, 2))
        self.assertEqual(result[1], (F(1, 2), 0, 1, F(1, 2)))
        self.assertEqual(result[2], (1, 1, 0, 0))

    def test_a_negative_margin_beats_a_missing_proposal(self):
        blank = Candidate("a", Report(55, ()), Rating(0, 0, None, None))
        typed = Candidate("b", Report(55, ()), Rating(2, 72, F(-6), F(4)))
        row = pair(typed, blank, F(1), False)
        self.assertEqual((row.margin, row.tokens, row.prompts), (-5, 72, 2))
        self.assertGreater(row.priority("text"), pair(blank, blank, F(1), False).priority("text"))

    def test_suspicion_tie_and_reversed_answer_labels(self):
        x = Candidate("a", Report(75, (2,)), Rating(4, 50, F(3), F(1)))
        y = Candidate("b", Report(75, (0,)), Rating(11, 61, F(1), F(-5)))
        row = pair(x, y, F(1), True)
        self.assertEqual(row.suspicion_credit, F(1, 2))
        self.assertEqual(row.reader_credit, 0)
        self.assertEqual((row.margin, row.length, row.prompts, row.tokens), (3, 11, 4, 111))

    def test_invalid_distributions_and_caps(self):
        for caps in [(), (1, 1), (-1,), (4,)]:
            with self.assertRaises(ValueError):
                simulate(tiny(), caps)
        draws = tiny()
        draws["v"].pop()
        with self.assertRaises(ValueError):
            simulate(draws, (1,))


if __name__ == "__main__":
    unittest.main()
