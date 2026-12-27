"""Check the separate upstream verifier without fetching any source text."""

import unittest
from fractions import Fraction as F
from itertools import permutations, product

from scripts.crosscheck import WEIGHTS, compare, contested, interval, rank_integral


class IndependentChecks(unittest.TestCase):
    def test_quadrature_integrates_each_monomial(self):
        for power in range(9):
            integral = sum(w * F(i, 8) ** power for i, w in enumerate(WEIGHTS)) / sum(WEIGHTS)
            self.assertEqual(integral, F(1, power + 1))

    def test_eight_rivals_all_tied(self):
        mean, possible, certain = rank_integral(((0, 7, 0),) * 8)
        self.assertEqual(mean, [F(k, 9) for k in range(10)])
        self.assertEqual(possible, [0] + [1] * 9)
        self.assertEqual(certain, [0] * 9 + [1])
        self.assertRaises(ValueError, rank_integral, ((0, 1, 0),) * 9)

    def test_matches_all_outcomes_and_tie_permutations(self):
        # The focal score is zero. Every rival has its own distribution.
        choices = [[-1, -1, 0, 1], [0, 0, 1], [-1, 0, 1, 1, 1]]
        groups = tuple(tuple(a.count(i) for i in (-1, 0, 1)) for a in choices)
        average, best, worst = rank_integral(groups)
        all_scores = list(product(*choices))
        for k in range(5):
            probabilities = []
            for rivals in all_scores:
                scores = (0, *rivals)
                won = []
                for order in permutations(range(4)):
                    ranking = sorted(order, key=lambda i: -scores[i])
                    won.append(0 in ranking[:k])
                probabilities.append(F(sum(won), len(won)))
            self.assertEqual(average[k], sum(probabilities) / len(all_scores))
            self.assertEqual(best[k], F(sum(p > 0 for p in probabilities), len(all_scores)))
            self.assertEqual(worst[k], F(sum(p == 1 for p in probabilities), len(all_scores)))

    def test_cutoff_event_by_sorting_all_batches(self):
        populations = [[1, 2, 2], [1, 2, 3], [1, 1, 2, 3], [1, 3]]
        all_scores = [sorted(batch, reverse=True) for batch in product(*populations)]
        expected = [
            F(sum(row[k - 1] == row[k] for row in all_scores), len(all_scores)) for k in range(1, 4)
        ]
        self.assertEqual(contested(populations), [0, *expected, 0])

    def test_paper_resamples_match_all_ordered_draws(self):
        effects = [F(-1, 3), F(1, 20), F(1, 20), F(7, 9)]
        ordered = sorted(sum(sample) / 4 for sample in product(effects, repeat=4))
        # 4^4=256. Inverse CDF at 2.5% and 97.5% gives ranks 7 and 250.
        self.assertEqual(interval(effects), [ordered[6], ordered[249]])

    def test_last_place_tolerance_only(self):
        compare(F(1, 3), 0.3333333333, "one third")
        self.assertRaises(ArithmeticError, compare, F(1, 3), 0.3333333334, "one third")
