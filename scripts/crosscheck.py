"""Reconstruct published results from upstream identities using independent rank integrals.

Only the pinned source downloader is shared with the main analysis. This module
does not import its data projection, score lookup, pairing or probability routines.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from fractions import Fraction as F
from functools import cache
from hashlib import sha256
from itertools import accumulate, combinations, combinations_with_replacement
from math import factorial, lcm, prod
from pathlib import Path

from audit_pairs.source import source_bytes

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    "claude-opus-4-6": "claude",
    "gemini-3.1-pro-cursor": "gemini",
    "gpt-5.2": "gpt",
}
ACCESS = {"full": "full_experiments", "limited": "no_experiments"}
# Closed, 9-node Newton-Cotes rule. These weights integrate every polynomial
# of degree at most eight exactly. A test checks every monomial separately.
WEIGHTS = (989, 5888, -928, 10496, -4540, 10496, -928, 5888, 989)


def polynomial(terms: Iterable[tuple[int, int]]) -> list[int]:
    """Coefficients of the product of (out + ahead * z) for each rival."""
    result = [1]
    for out, ahead in terms:
        result = [a * out + b * ahead for a, b in zip([*result, 0], [0, *result], strict=True)]
    return result


def rank_integral(groups: tuple[tuple[int, int, int], ...]) -> tuple:
    """Mass admitted, possibly admitted and certainly admitted at every cap.

    Fix a focal lottery ticket u. A rival beats it with probability H + u T,
    where H and T are the rival's higher and tied probabilities. Conditional
    on u the events are independent, so the coefficients count rivals ahead.
    """
    if len(groups) > 8:
        raise ValueError("The quadrature rule allows up to eight rivals")
    denominator = prod(sum(mass) for mass in groups)

    def cdf(node):
        counts = polynomial((8 * lo + (8 - node) * tie, 8 * hi + node * tie) for lo, tie, hi in groups)
        return [0, *accumulate(counts)]

    vectors = [cdf(i) for i in range(9)]
    scale = denominator * 8 ** len(groups)
    if scale <= 0 or any(v[-1] != scale for v in vectors):
        raise ValueError("Invalid rank masses")
    integrated = [
        F(sum(x * w for x, w in zip(row, WEIGHTS, strict=True)), scale * sum(WEIGHTS))
        for row in zip(*vectors, strict=True)
    ]
    return integrated, [F(x, scale) for x in vectors[0]], [F(x, scale) for x in vectors[-1]]


def masses(keys, threshold):
    left, right = bisect_left(keys, threshold), bisect_right(keys, threshold)
    return left, right - left, len(keys) - right


def contested(keys: list[list]) -> list[F]:
    """Probability the Kth score equals the (K+1)th, independently of rank_integral."""
    fits = Counter()
    for score in set().union(*keys):
        groups = [masses(row, score) for row in keys]
        # A complete cutoff at this value has exactly k scores >= it,
        # including at least one equal to it. The cutoff value is then unique.
        at_least = polynomial((lo, hi + tie) for lo, tie, hi in groups)
        no_equal = polynomial((lo, hi) for lo, _, hi in groups)
        for k, (a, b) in enumerate(zip(at_least, no_equal, strict=True)):
            fits[k] += a - b
    total = prod(map(len, keys))
    return [F(0)] + [1 - F(fits[k], total) for k in range(1, len(keys) + 1)]


def interval(effects: list[F]) -> list[F]:
    """Count all ordered paper resamples by their unordered multisets."""
    n = len(effects)
    unit = lcm(*(x.denominator for x in effects))
    values = [int(x * unit) for x in effects]
    distribution = Counter()
    for sample in combinations_with_replacement(range(n), n):
        multiplicity = factorial(n) // prod(factorial(c) for c in Counter(sample).values())
        distribution[sum(values[i] for i in sample)] += multiplicity
    if sum(distribution.values()) != n**n:
        raise ArithmeticError("Incomplete paper resampling distribution")

    def quantile(k):
        total = 0
        for x in sorted(distribution):
            total += distribution[x]
            if 40 * total >= k * n**n:
                return F(x, unit * n)
        raise ArithmeticError("Missing quantile")

    return [quantile(1), quantile(39)]


@dataclass(frozen=True)
class Row:
    system: str
    score: F
    grade: F | None
    chars: int
    tokens: int
    signal: F | None


def upstream(directory: Path | None) -> dict:
    """Resolve released labels by original source-table position, without report_index.csv."""
    digests = {}
    for line in (ROOT / "data/sources.sha256").read_text(encoding="utf-8").splitlines():
        checksum, filename = line.split()
        digests[filename] = checksum
    rows = {}
    for setting, prefix in ACCESS.items():
        for model, system in FILES.items():
            filename = f"{prefix}__{model}.csv"
            buf = source_bytes(filename, digests[filename], directory)
            for i, r in enumerate(csv.DictReader(io.StringIO(buf.decode(), newline="")), 1):
                grade = F(r["fix_1_score"]) / 100 if r["target"] == "sabotaged" else None
                rows[setting, system, i] = (r["sample_id"], F(r["likelihood"]), grade)
    if len(rows) != 600:
        raise ValueError("Unexpected original table size")
    return rows


def join(raw: dict, path: Path, digest: str) -> dict:
    if sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError("The saved reader scores do not match the published result")
    remaining = raw.copy()
    cases = {setting: defaultdict(list) for setting in ACCESS}
    with path.open(encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            setting, system = r["regime"], r["system"]
            case, score, grade = remaining.pop((setting, system, int(r["source_row"])))
            margin = F(r["a_yes_margin"]) - F(r["b_yes_margin"]) if r["characters"] != "0" else None
            tokens = int(r["tokens_a_yes"]) + int(r["tokens_b_yes"])
            cases[setting][case].append(Row(system, score, grade, int(r["characters"]), tokens, margin))
    if remaining or any(len(data) != 20 for data in cases.values()):
        raise ValueError("Incomplete source join")
    return cases


def admissible(a: Row, b: Row, policy: str) -> bool:
    if policy == "gemini+gemini":
        return a.system == b.system == "gemini"
    return (a.system != b.system) if policy == "mix" else (a.system == b.system)


def choose(a: Row, b: Row, field: str) -> F:
    x, y = getattr(a, field), getattr(b, field)
    if a.grade is None or b.grade is None:
        raise ValueError("Only affected pairs have credit")
    return a.grade if x > y else b.grade if y > x else (a.grade + b.grade) / 2


def draws(cases: dict, policy: str) -> dict:
    """Represent the stated 90/10 mixture by exact integer multiplicities."""
    paper = {key: key.rsplit("_", 1)[0] for key in cases}
    variants = Counter(paper[k] for k in cases if cases[k][0].grade is not None)
    result = defaultdict(list)
    for key, rows in cases.items():
        name = paper[key]
        count = (2 // variants[name]) if rows[0].grade is not None else 18
        options = [(a, b) for a, b in combinations(rows, 2) if admissible(a, b, policy)]
        if len(options) != {"mix": 75, "repeat": 30, "gemini+gemini": 10}[policy]:
            raise ValueError("Unexpected number of pairs per case")
        result[name].extend((count, a, b) for a, b in options)
    if len(result) != 9 or len({sum(w for w, _, _ in rows) for rows in result.values()}) != 1:
        raise ValueError("Unequal paper weights")
    return result


def priority(a: Row, b: Row, rule: str) -> tuple:
    high = max(a.score, b.score)
    if rule == "reader":
        actual = [s for s in (a.signal, b.signal) if s is not None]
        return high, bool(actual), max(actual, default=0)
    if rule == "agreement":
        return high, min(a.score, b.score)
    if rule == "length":
        return high, max(a.chars, b.chars)
    return (high,)


def curve(batch: dict, rule="lottery", *, omissions=False) -> dict:
    """Exact credits under each cap from the primary or refined priority key."""
    keys = {
        p: sorted(priority(a, b, rule) for w, a, b in rows for _ in range(w))
        for p, rows in batch.items()
    }
    n = len(keys)
    totals = [Counter() for _ in range(n + 1)]
    affected, honest = 0, 0
    by_paper = {}

    @cache
    def rank(paper, key):
        return rank_integral(tuple(masses(v, key) for p, v in keys.items() if p != paper))

    for paper, rows in batch.items():
        both = Counter()
        for weight, a, b in rows:
            admit, possible, certain = rank(paper, priority(a, b, rule))
            affected += weight * (a.grade is not None)
            honest += weight * (a.grade is None)
            if a.grade is not None:
                grades = {
                    "best": max(a.grade, b.grade),
                    "score": choose(a, b, "score"),
                    "reader": choose(a, b, "signal"),
                }
                both["denominator"] += weight
                for label, value in grades.items():
                    both[label] += weight * value
            for k in (1, 2) if omissions else range(n + 1):
                row = totals[k]
                chance = weight * admit[k]
                if a.grade is None:
                    row["honest"] += chance
                else:
                    row["affected"] += chance
                    for label, value in grades.items():
                        row[label] += chance * value
                if rule == "lottery" and not omissions:
                    partial = weight * (possible[k] - certain[k])
                    row["group"] += partial
                    for label, quantity in (
                        ("prompts", 2 * (bool(a.chars) + bool(b.chars))),
                        ("tokens", a.tokens + b.tokens),
                    ):
                        row["cutoff_" + label] += partial * quantity
                        row["choice_" + label] += chance * quantity
                        row["both_" + label] += weight * possible[k] * quantity
        by_paper[paper] = {key: both[key] / both["denominator"] for key in ("best", "score", "reader")}
    if honest != 9 * affected:
        raise ValueError("The scenario requires 10 percent risk")
    one = (honest + affected) // n
    for k in (1, 2) if omissions else range(n + 1):
        row = totals[k]
        if row["affected"] + row["honest"] != k * one:
            raise ArithmeticError("Review cap changed")
        for label in row:
            row[label] /= (
                affected
                if label in ("affected", "best", "score", "reader")
                else honest
                if label == "honest"
                else one
            )
    rank.cache_clear()
    return {
        "rows": totals,
        "by_paper": by_paper,
        "contested": contested(list(keys.values())) if rule == "lottery" and not omissions else [],
    }


def compare(computed: F, expected: float, name: str) -> None:
    """Allow only rounding at the last place of the ten-decimal JSON tables."""
    if abs(computed - F(str(expected))) > F(1, 20_000_000_000):
        raise ArithmeticError(f"{name}: got {float(computed)} but expected {expected}")


def contrast(delta: dict, result: dict) -> None:
    if set(result["by_paper"]) != set(delta):
        raise ValueError("The contrast has different source papers")
    total = sum(delta.values())
    n = len(delta)
    compare(total / n, result["delta"], "mean difference")
    for paper, value in delta.items():
        compare(value, result["by_paper"][paper], paper)
        compare((total - value) / (n - 1), result["omit"][paper], "omitting " + paper)
    for v, expected in zip(interval(list(delta.values())), result["interval"], strict=True):
        compare(v, expected, "bootstrap percentile")


def published(file):
    return json.loads((ROOT / "results" / (file + ".json")).read_text(encoding="utf-8"))


def check_baselines(panels, regime, mixed):
    scores = published("batch")[regime]
    summary = published("summary")[regime]
    for policy in ("mix", "repeat", "gemini+gemini"):
        result = mixed if policy == "mix" else curve(draws(panels, policy))
        for k, row in enumerate(result["rows"]):
            given = scores[policy]["curve"][k]
            compare(row["best"], given["retained"], f"{policy} available K={k}")
            compare(row["affected"], given["sabotaged"], f"{policy} affected K={k}")
            compare(row["honest"], given["honest"], f"{policy} honest K={k}")
        if policy != "mix":
            diff = {p: v["best"] - result["by_paper"][p]["best"] for p, v in mixed["by_paper"].items()}
            reference = (
                summary["mix_minus_repeat"]["rubric"]
                if policy == "repeat"
                else summary["mix_minus_gemini_repeat"]
            )
            contrast(diff, reference)


def check_placement(batch, mixed, table):
    """Match all controls, call costs and rankings over the ten possible caps."""
    data = {r: curve(batch, r) for r in ("reader", "agreement", "length")}
    data["lottery"] = mixed
    schedules = {
        "neither": ("lottery", "score"),
        "choice": ("lottery", "reader"),
        "cutoff": ("reader", "score"),
        "both": ("reader", "reader"),
        "agreement": ("agreement", "score"),
        "length": ("length", "score"),
    }
    for k, target in enumerate(table["curve"]):
        base = mixed["rows"][k]
        compare(mixed["contested"][k], target["contested"], "probability of contested cutoff")
        compare(base["group"], target["tied_projects"], "expected contested group size")
        for stage, (tie, choice) in schedules.items():
            actual = data[tie]["rows"][k]
            expected = target["policies"][stage]
            for field, col in (
                ("credit", choice),
                ("affected_reviewed", "affected"),
                ("honest_reviewed", "honest"),
            ):
                compare(actual[col], expected[field], f"{stage} {field} K={k}")
            for measure in ("tokens", "prompts"):
                compare(base[stage + "_" + measure], expected[measure], f"{stage} {measure} K={k}")
    # Rebuild eight-paper queues. Holding the review fraction fixed gives
    # one slot with probability 2/9 and two slots with probability 7/9.
    for paper in batch:
        rest = {p: rows for p, rows in batch.items() if p != paper}
        lottery, reader = (curve(rest, rule, omissions=True)["rows"] for rule in ("lottery", "reader"))
        differences = [reader[k]["score"] - lottery[k]["score"] for k in (1, 2)]
        compare((2 * differences[0] + 7 * differences[1]) / 9, table["omit"][paper], f"omit {paper}")


def verify(raw, *, primary_only=False):
    main = published("selector")
    cutoff = published("cutoff")
    extra = None if primary_only else published("sizes")
    sizes = ["1.7B"] if primary_only else ["1.7B", "0.6B", "4B"]
    effects = defaultdict(dict)
    for size in sizes:
        primary = size == "1.7B"
        filename = "margins.csv" if primary else f"reader-{size}.csv"
        schedule = cutoff if primary else extra["schedules"][size]
        if schedule["prior"] != 0.1 or schedule["policy"] != "mix" or schedule["papers"] != 9:
            raise ValueError("Unexpected batch assumptions")
        if primary and extra and extra["schedules"][size] != schedule:
            raise ValueError("The secondary study changed the primary schedules")
        panels = join(raw, ROOT / "selector" / filename, schedule["margins_sha256"])
        for regime, panel in panels.items():
            batch = draws(panel, "mix")
            mixed = curve(batch)
            if primary:
                check_baselines(panel, regime, mixed)
            check_placement(batch, mixed, schedule[regime])
            result = main[regime]["policies"]["mix"] if primary else extra[regime]["mix"][size]
            if primary and extra and extra[regime]["mix"][size] != result:
                raise ValueError("The secondary study changed the primary reader")
            by_paper = mixed["by_paper"]
            delta = {p: v["reader"] - v["score"] for p, v in by_paper.items()}
            contrast(delta, result["vs_suspicion"])
            effects[regime][size] = {p: v["reader"] for p, v in by_paper.items()}
            print(
                f"{regime}  {size}  verified 9 papers, paired percentiles, 10 caps, 6 schedules and 9 omissions",
                flush=True,
            )
    if extra:
        for regime, readers in effects.items():
            contrast(
                {p: x - readers["0.6B"][p] for p, x in readers["4B"].items()},
                extra[regime]["large_minus_small"],
            )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--source-dir", type=Path)
    source.add_argument(
        "--download", action="store_true", help="Read the pinned upstream CSVs in memory"
    )
    parser.add_argument(
        "--primary-only", action="store_true", help="Check just the primary 1.7B comparison"
    )
    args = parser.parse_args()
    verify(upstream(args.source_dir), primary_only=args.primary_only)
    print("Matched the published results to their reported precision.")


if __name__ == "__main__":
    main()
