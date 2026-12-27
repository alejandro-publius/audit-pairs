"""Rank one case per paper, integrating class, trial and tie randomness exactly."""

from __future__ import annotations

import argparse
import json
from collections import Counter
from collections.abc import Iterable
from fractions import Fraction as F
from itertools import accumulate

from .analysis import MODES
from .budget import SELECTIONS, Outcome, distribution
from .data import read_scores
from .stats import mean


def rank_counts(others: Iterable[tuple[F, F, F]]) -> tuple[int, dict[tuple[int, int], F]]:
    """Field size and joint distribution of (strictly higher, tied) rival counts."""
    counts = {(0, 0): F(1)}
    n = 1
    for higher, equal, lower in others:
        if min(higher, equal, lower) < 0 or higher + equal + lower != 1:
            raise ValueError("Each competitor must supply a probability distribution")
        nxt = Counter()
        for (h, t), w in counts.items():
            if higher:
                nxt[h + 1, t] += w * higher
            if equal:
                nxt[h, t + 1] += w * equal
            if lower:
                nxt[h, t] += w * lower
        counts = dict(nxt)
        n += 1
    return n, counts


def inclusion(others: Iterable[tuple[F, F, F]]) -> tuple[F, ...]:
    """Focal draw's inclusion probability for every cap, from zero through all.

    Each competitor independently scores higher, ties, or scores lower. Retain
    the joint count of strictly higher and equally ranked cases. Conditional on
    these counts the focal draw's rank is uniform on h+1 through h+t+1.
    """
    n, counts = rank_counts(others)
    ranks = [F(0)] * (n + 1)
    for (h, t), w in counts.items():
        for rank in range(h + 1, h + t + 2):
            ranks[rank] += w / (t + 1)
    return tuple(accumulate(ranks))


def group_scores(rows: list[Outcome]) -> dict[F, tuple[F, F, F]]:
    """For each score, return honest mass, sabotage mass and weighted credit."""
    h, s, c = Counter(), Counter(), Counter()
    for score, w, grade in rows:
        if grade is None:
            h[score] += w
        else:
            s[score] += w
            c[score] += w * grade
    if sum(h.values()) != 1 or sum(s.values()) != 1:
        raise ValueError("Each paper must have unit weight per class")
    return {score: (h[score], s[score], c[score]) for score in sorted(h.keys() | s.keys())}


def compare(rival: dict[F, F], score: F) -> tuple[F, F, F]:
    above = sum((p for s, p in rival.items() if s > score), F())
    equal = rival.get(score, F())
    return above, equal, 1 - above - equal


def batch_curve(groups: dict[str, list[Outcome]], prevalence: F) -> list[dict]:
    """Compute every hard cap with no independence assumption between pairs within a paper."""
    if not 0 < prevalence < 1 or len(groups) < 2:
        raise ValueError("Need two or more papers and prevalence strictly between zero and one")
    buckets = {paper: group_scores(rows) for paper, rows in groups.items()}
    mass = {
        p: {z: h * (1 - prevalence) + s * prevalence for z, (h, s, _) in scores.items()}
        for p, scores in buckets.items()
    }
    probs = {
        p: {z: inclusion(compare(rival, z) for q, rival in mass.items() if q != p) for z in scores}
        for p, scores in buckets.items()
    }
    results = []
    n = len(groups)
    for k in range(n + 1):
        by_paper = {}
        for p, scores in buckets.items():
            honest = sabotage = retained = ceiling = F(0)
            for z, (h, s, c) in scores.items():
                accepted = probs[p][z][k]
                honest += accepted * h
                sabotage += accepted * s
                retained += accepted * c
                ceiling += c
            by_paper[p] = {
                "honest": honest,
                "sabotaged": sabotage,
                "review": (1 - prevalence) * honest + prevalence * sabotage,
                "retained": retained,
                "ceiling": ceiling,
            }
        avg = {
            key: mean(row[key] for row in by_paper.values()) for key in next(iter(by_paper.values()))
        }
        if avg["review"] != F(k, n):
            raise ArithmeticError("Expected workload must equal the hard cap")
        avg["lottery"] = F(k, n) * avg["ceiling"]
        results.append({"slots": k, "mean": avg, "by_paper": by_paper})
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--slots", type=int, choices=range(10), default=2)
    parser.add_argument("--prevalence", type=F, default=F("0.10"))
    parser.add_argument("--regime", choices=("full", "limited"), default="full")
    parser.add_argument("--policy", default="mix")
    parser.add_argument("--rule", choices=("max", "mean", "min"), default="max")
    parser.add_argument("--score", choices=MODES, default="rubric")
    parser.add_argument("--select", choices=SELECTIONS, default="best")
    args = parser.parse_args()
    try:
        groups = distribution(
            read_scores()[args.regime], args.policy, args.rule, args.score, args.select
        )
        curve = batch_curve(groups, args.prevalence)
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps({"settings": vars(args), **curve[args.slots]}, indent=2, default=float))


if __name__ == "__main__":
    main()
