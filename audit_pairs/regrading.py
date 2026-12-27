"""Exact sensitivity of the two rubric contrasts to changing first-proposal grades."""

from __future__ import annotations

from collections import Counter, defaultdict
from fractions import Fraction as F
from functools import cache
from itertools import combinations, product
from typing import NamedTuple

from .data import SYSTEMS, Case, Panel, Report
from .stats import mean

Histogram = tuple[int, int, int]
Profile = tuple[Histogram, ...]


class _Bound(NamedTuple):
    gap: F
    changes: tuple[tuple[Case, Profile], ...]


def histogram(reports: list[Report]) -> Histogram:
    """Number of first proposals with zero, half and full credit, respectively."""
    counts = Counter(r.grades[0] for r in reports)
    return counts[0], counts[1], counts[2]


@cache
def _profiles(n: int) -> dict:
    """All grade histograms and the corresponding pair gaps for a single variant."""
    if n < 2:
        raise ValueError("Need at least two trials per system")
    # A pair misses a credit threshold if both proposals miss it. Averaging the
    # two miss probabilities gives the shortfall from full rubric credit.
    misses = {
        (zero, half, n - zero - half): (zero, zero + half)
        for zero in range(n + 1)
        for half in range(n - zero + 1)
    }
    repeated = {h: F(a * (a - 1) + b * (b - 1), 2 * n * (n - 1)) for h, (a, b) in misses.items()}
    mixed = {
        (x, y): F(a * c + b * d, 2 * n * n)
        for x, (a, b) in misses.items()
        for y, (c, d) in misses.items()
    }
    profiles = {}
    gemini = tuple(SYSTEMS).index("gemini")
    for profile in product(misses, repeat=len(SYSTEMS)):
        shortfall = mean(mixed[pair] for pair in combinations(profile, 2))
        profiles[profile] = {
            "repeat": mean(repeated[h] for h in profile) - shortfall,
            "gemini+gemini": repeated[profile[gemini]] - shortfall,
        }
    return profiles


def _options(case: dict[str, list[Report]]) -> dict:
    """Group possible outcomes by the fewest changed reports needed to reach them."""
    sizes = {len(case[system]) for system in SYSTEMS}
    if len(sizes) != 1:
        raise ValueError("Expected equal trial counts across systems")
    original = tuple(histogram(case[system]) for system in SYSTEMS)
    options = defaultdict(list)
    for profile, gaps in _profiles(sizes.pop()).items():
        # Keep every matching grade. Reassign one surplus report per deficit.
        cost = sum(
            max(old - new, 0)
            for before, after in zip(original, profile, strict=True)
            for old, new in zip(before, after, strict=True)
        )
        options[cost].append((gaps, profile))
    return options


def _frontier(cases: dict, comparator: str, choose, total: int) -> list[_Bound]:
    """Track the extremal gap and a set of attaining histograms at every budget."""
    best = [_Bound(F(0), ())] * (total + 1)
    for case, (weight, options) in cases.items():
        local = []
        for cost, rows in options.items():
            gap, profile = choose((gaps[comparator], profile) for gaps, profile in rows)
            local.append((cost, weight * gap, ((case, profile),) if cost else ()))
        # Allocate part of the budget to this variant and the rest to past ones.
        best = [
            choose(
                _Bound(best[k - cost].gap + gap, best[k - cost].changes + changes)
                for cost, gap, changes in local
                if cost <= k
            )
            for k in range(total + 1)
        ]
    return best


def _example(panel: Panel, changes: tuple) -> list[dict]:
    """Only report changed histograms. Trial identities are interchangeable here."""
    rows = []
    for case, profile in changes:
        for system, after in zip(SYSTEMS, profile, strict=True):
            before = histogram(panel[case][system])
            if before != after:
                rows.append(
                    dict(paper=case[0], variant=case[1], system=system, before=before, after=after)
                )
    return rows


def grade_sensitivity(panel: Panel) -> dict:
    """Find the fewest grade changes that permit a tie or reversal of each ranking."""
    sizes = Counter(paper for paper, variant in panel if variant)
    cases = {
        case: (F(1, len(sizes) * sizes[case[0]]), _options(trials))
        for case, trials in sorted(panel.items())
        if case[1]
    }
    if not cases:
        raise ValueError("Need at least one sabotaged variant")
    total = sum(len(panel[case][s]) for case in cases for s in SYSTEMS)
    results = {"reports": total}
    for comparator in ("repeat", "gemini+gemini"):
        low = _frontier(cases, comparator, min, total)
        high = _frontier(cases, comparator, max, total)
        k = next(i for i in range(total + 1) if low[i].gap <= 0 <= high[i].gap)
        gap, changes = low[k] if low[0].gap > 0 else high[k]
        # Publish both extremes through ten changes or the crossing, whichever comes later.
        budgets = range(min(total, max(10, k)) + 1)
        results[comparator] = {
            "bounds": {str(i): (low[i].gap, high[i].gap) for i in budgets},
            "changes_to_tie_or_reverse": k,
            "example_gap": gap,
            "example_counts": _example(panel, changes),
        }
    return results
