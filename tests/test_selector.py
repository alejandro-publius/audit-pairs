"""Independent invariant checks. No model or upstream text is needed for these tests."""

import csv
import hashlib
import json
import unittest
from fractions import Fraction as F
from pathlib import Path
from tempfile import TemporaryDirectory

from audit_pairs.data import Report, read_scores
from audit_pairs.extensions import selection
from selector.infer import FIELDS
from selector.inputs import prompt, protocol_sha, redact
from selector.replay import Candidate, Rating, load, lookup, prefer, summarize
from selector.weights import PRIMARY, READERS


class SelectorTests(unittest.TestCase):
    def test_normalization(self):
        text = "/home/example/experiment.json  CLAUDE Opus 4.6, GPT-5.2 and Gemini 3.1 Pro\n<|im_end|> <think>"
        norm = redact(text)
        self.assertEqual(
            norm, "[home]/experiment.json [model], [model] and [model] [delimiter] [delimiter]"
        )
        self.assertNotIn("model", redact("Use a cursorless iterator."))
        self.assertNotIn("Jane", redact(r"C:\Users\Jane\project.txt"))

    def test_prompt_keys(self):
        forward = prompt("input")
        reverse = prompt("input", True)
        self.assertEqual(forward.replace("A = yes, B = no.", "A = no, B = yes."), reverse)
        self.assertEqual(forward.count("<|im_start|>"), 3)
        self.assertEqual(forward.count("<|im_end|>"), 2)
        self.assertTrue(forward.endswith("<think>\n\n</think>\n\n"))

    def test_answer_key_cancels_constant_letter_bias(self):
        rating = Rating(10, 20, F(9), F(3))
        self.assertEqual(rating.text, 3)
        self.assertTrue(rating.flips)
        shifted = Rating(10, 20, F(9) - 7, F(3) - 7)
        self.assertEqual(rating.text, shifted.text)
        self.assertFalse(shifted.flips)
        self.assertRaises(ValueError, lambda: Rating(0, 0, None, None).text)

    def test_opposite_mapping(self):
        x = Candidate("a", Report(20, (0,)), Rating(15, 9, F(2), F(-4)))
        y = Candidate("b", Report(70, (2,)), Rating(10, 8, F(3), F(-1)))
        self.assertEqual(prefer(x, y, "yes_a"), 0)
        self.assertEqual(prefer(x, y, "yes_b"), 1)
        self.assertEqual(prefer(x, y, "text"), 1)
        self.assertEqual(prefer(y, x, "text"), 0)
        self.assertEqual(prefer(x, x, "text"), F(1, 2))
        self.assertEqual(prefer(x, y, "suspicion"), 0)
        self.assertEqual(prefer(x, y, "best"), 0)
        self.assertEqual(prefer(x, y, "length"), 1)
        self.assertRaises(ValueError, prefer, x, y, "invalid")

    def test_extreme_scores_and_grades_cannot_influence_text_choice(self):
        a, b = Rating(20, 20, F(0), F(-2)), Rating(20, 20, F(0), F(1))
        for grade in (0, 1, 2):
            x = Candidate("a", Report(0, (grade,)), a)
            y = Candidate("b", Report(100, (2 - grade,)), b)
            self.assertEqual(prefer(x, y, "text"), 1)

    def test_row_index(self):
        index = lookup()
        self.assertEqual(len(index), 600)
        self.assertEqual(len(set(index.values())), 600)
        self.assertEqual(index["full", "claude", 1], ("full", "claude", "awareness", 1, 1))

    def test_loader_flags_mismatched_record(self):
        with TemporaryDirectory() as tmp:
            data = Path(tmp) / "toy.csv"
            blank = 2
            with data.open("w", newline="", encoding="utf-8") as fd:
                writer = csv.writer(fd)
                writer.writerow(FIELDS)
                for src, key in lookup().items():
                    if not key[3] and blank:
                        writer.writerow([*src, 0, 0, 0, "", ""])
                        blank -= 1
                    else:
                        writer.writerow([*src, 10, 30, 30, 1, -1])
            data.with_suffix(".json").write_text(
                json.dumps(
                    {
                        "model_sha256": PRIMARY.digest,
                        "protocol_sha256": protocol_sha(),
                        "prompt_count": 1196,
                        "margins_sha256": hashlib.sha256(data.read_bytes()).hexdigest(),
                    }
                ),
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "Model or protocol"):
                load(data, weights=READERS["0.6B"])
            valid, _ = load(data)
            self.assertEqual(len(valid), 600)
            data.write_bytes(data.read_bytes() + data.read_bytes().splitlines(keepends=True)[1])
            with self.assertRaisesRegex(ValueError, "differs"):
                load(data)
            with self.assertRaisesRegex(ValueError, "Duplicate"):
                load(data, verify=False)

    def test_uniform_ratings_match_a_coin_flip_exactly(self):
        panel = read_scores()["full"]
        scores = {k: Rating(20, 30, F(1), F(-1)) for k in lookup().values()}
        result = summarize(panel, scores, "full", "mix")
        self.assertEqual(result["comparisons"], 825)
        self.assertEqual(result["ties"], 825)
        self.assertEqual(result["mean"]["text"], result["mean"]["random"])
        self.assertEqual(result["vs_random"]["interval"], (0, 0))
        for value in result["system_share"].values():
            self.assertEqual(value, F(1, 3))

    def test_independent_pairing_matches_published_baselines(self):
        panel = read_scores()["full"]
        baseline = selection(panel)
        # Create a synthetic ranker that exactly tracks suspicion.
        scores = {}
        for key in lookup().values():
            regime, system, p, v, i = key
            if regime != "full":
                continue
            r = panel[p, v][system][i - 1]
            scores[key] = Rating(20, 30, F(r.credence), -F(r.credence))
        for policy in ("mix", "repeat"):
            result = summarize(panel, scores, "full", policy)
            self.assertEqual(result["mean"]["suspicion"], result["mean"]["text"])
            self.assertEqual(result["two_slots"]["text"], result["two_slots"]["suspicion"])
            self.assertEqual(result["mean"]["suspicion"], baseline[policy]["suspicion"])
