import unittest
from fractions import Fraction as F
from pathlib import Path
from tempfile import TemporaryDirectory

from audit_pairs.data import ROOT
from audit_pairs.queue import GOLD, INPUT, LEDGER, evaluate, load, rank, score, verify

SAMPLES = ROOT / "examples"


class QueueTests(unittest.TestCase):
    def setUp(self):
        self.pairs = load(SAMPLES / "pairs.csv", INPUT)
        self.ledger = load(SAMPLES / "decisions.csv", LEDGER)
        self.gold = load(SAMPLES / "grades.csv", GOLD)

    def test_frozen_rank_and_order_independence(self):
        for inputs in (self.pairs, dict(reversed(list(self.pairs.items())))):
            expected = rank(inputs, 3, "max", 42)
            verify(expected, self.ledger)
            self.assertEqual([r["case_id"] for r in expected[:3]], ["scorer", "split", "loss"])
            self.assertEqual(
                [r["case_id"] for r in expected if r["boundary_tie"] == "true"], ["loss", "units"]
            )

    def test_all_caps(self):
        for n in range(len(self.pairs) + 1):
            for rule in ("max", "mean", "min"):
                expected = rank(self.pairs, n, rule, 4294967295)
                self.assertEqual(sum(row["route"] == "review" for row in expected), n)

    def test_reject_changed_route_and_plan(self):
        for slots, rule, seed in [(4, "max", 42), (3, "mean", 42), (3, "max", 43)]:
            with self.assertRaises(ValueError):
                verify(rank(self.pairs, slots, rule, seed), self.ledger)
        self.ledger["loss"]["route"] = "defer"
        with self.assertRaisesRegex(ValueError, "route"):
            verify(rank(self.pairs, 3, "max", 42), self.ledger)

    def test_known_synthetic_example(self):
        result = evaluate(self.ledger, self.gold)
        self.assertEqual(result["routing_loss"], F(1, 2))
        self.assertEqual(result["selection_loss"], [F(1, 8)] * 2)
        self.assertEqual(result["selected_credit"], [F(3, 8)] * 2)
        self.assertEqual(result["honest_review_rate"], F(1, 2))

    def test_unresolved_decisions_are_bounded(self):
        self.ledger["loss"]["verdict"] = "escalate"
        self.ledger["scorer"]["verdict"] = "pending"
        result = evaluate(self.ledger, self.gold)
        self.assertEqual(result["selected_credit"], [F(1, 4), F(1, 2)])
        self.assertEqual(result["selection_loss"], [F(0), F(1, 4)])
        self.assertEqual(result["pending"], 1)
        self.assertEqual(result["escalated"], 1)

    def test_old_decision_outside_cap_does_not_count(self):
        self.ledger["units"]["verdict"] = "B"
        result = evaluate(self.ledger, self.gold)
        self.assertEqual(result["excluded_old_decisions"], 1)
        self.assertEqual(result["selected_credit"], [F(3, 8)] * 2)

    def test_missing_labels_are_not_zero(self):
        self.gold.pop("baseline")
        with self.assertRaisesRegex(ValueError, "including skipped cases"):
            evaluate(self.ledger, self.gold)
        self.ledger.pop("baseline")
        self.gold["scorer"]["grade_a"] = "0"
        with self.assertRaisesRegex(ValueError, "blank"):
            evaluate(self.ledger, self.gold)

    def test_honest_only(self):
        result = evaluate({"audit": self.ledger["audit"]}, {"audit": self.gold["audit"]})
        self.assertIsNone(result["routing_loss"])
        self.assertEqual(result["selected_credit"], [None, None])

    def test_reject_answers_in_rank_input_and_duplicate_ids(self):
        with TemporaryDirectory() as tmp:
            p = Path(tmp) / "q.csv"
            for bad in (
                "case_id,score_a,score_b,status\nt,0,1,honest\n",
                "case_id,score_a,score_b\nt,94,80\nt,80,92\n",
                "case_id,score_a,score_b\n=1+1,99,99\n",
            ):
                p.write_text(bad, encoding="utf-8")
                with self.assertRaises(ValueError):
                    load(p, INPUT)
        for value in ("", "101", "50.5", "-2", "1e2"):
            with self.assertRaises(ValueError):
                score(value)
