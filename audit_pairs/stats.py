"""Small-sample summaries. The resampling unit is always a source paper."""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Mapping
from fractions import Fraction
from math import lcm


def mean(values: Iterable[Fraction | int]) -> Fraction:
    items = list(values)
    if not items:
        raise ValueError("No observations")
    return sum(items, Fraction()) / len(items)


def by_paper(values: Mapping[tuple[str, int], Fraction]) -> dict[str, Fraction]:
    """Collapse variants before averaging papers. Never pool honest and sabotaged."""
    if len({v > 0 for _, v in values}) != 1:
        raise ValueError("Expected one nonempty class")
    papers = sorted({p for p, _ in values})
    return {p: mean(val for (q, _), val in values.items() if q == p) for p in papers}


def bootstrap_interval(values: Iterable[Fraction]) -> tuple[Fraction, Fraction]:
    """Inverse-CDF 2.5% and 97.5% quantiles of all n**n ordered paper resamples.

    Accumulate the multiplicity of each attainable sum by integer convolution.
    No Monte Carlo or rounding, including at percentile boundaries.
    """
    xs = list(values)
    n = len(xs)
    if not n:
        raise ValueError("Empty bootstrap")
    scale = lcm(*(x.denominator for x in xs))
    choices = Counter(int(x * scale) for x in xs)
    counts = {0: 1}
    for _ in range(n):
        next_counts: Counter[int] = Counter()
        for prev, count in counts.items():
            for choice, multiplicity in choices.items():
                next_counts[prev + choice] += count * multiplicity
        counts = next_counts

    def quantile(fortieths: int) -> Fraction:
        cumulative = 0
        for value, count in sorted(counts.items()):
            cumulative += count
            if 40 * cumulative >= fortieths * n**n:
                return Fraction(value, n * scale)
        raise ArithmeticError("Bootstrap mass missing")

    return quantile(1), quantile(39)


def contrast(left: dict[str, Fraction], right: dict[str, Fraction]) -> dict:
    """Paired left minus right. Interval is for the mean difference."""
    if left.keys() != right.keys() or len(left) < 2:
        raise ValueError("Need at least two matched papers")
    delta = {p: left[p] - right[p] for p in left}
    return {
        "left": mean(left.values()),
        "right": mean(right.values()),
        "delta": mean(delta.values()),
        "interval": bootstrap_interval(delta.values()),
        "by_paper": delta,
        "omit": {p: mean(x for q, x in delta.items() if p != q) for p in delta},
    }
