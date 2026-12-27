"""Exploratory diagnostics using the same data as the primary comparison."""

from __future__ import annotations

from fractions import Fraction
from statistics import variance

from .analysis import PAIRS, credit, draws, family, uniform
from .data import SYSTEMS, Panel, Report
from .stats import by_paper, mean


def pick(x: Report, y: Report) -> Fraction:
    """Choose one first proposal by report-level suspicion. Average ties."""
    if x.credence == y.credence:
        return (credit(x.grades[0]) + credit(y.grades[0])) / 2
    chosen = x if x.credence > y.credence else y
    return credit(chosen.grades[0])


def selection(panel: Panel) -> dict:
    """A feasible choice and a random-choice control, under both assignment policies."""
    suspicion, random, mix_only = {}, {}, {}
    for a, b in PAIRS:
        chosen, coin, prefer_a, score_a, score_b = {}, {}, {}, {}, {}
        for case, trials in panel.items():
            if not case[1]:
                continue
            chosen[case] = mean(pick(x, y) for x, y in draws(trials, a, b))
            score_a[case] = mean(credit(t.grades[0]) for t in trials[a])
            score_b[case] = mean(credit(t.grades[0]) for t in trials[b])
            coin[case] = (score_a[case] + score_b[case]) / 2
            if a != b:
                prefer_a[case] = mean(
                    Fraction(1, 2) if x.credence == y.credence else int(x.credence > y.credence)
                    for x, y in draws(trials, a, b)
                )
        suspicion[a, b] = by_paper(chosen)
        random[a, b] = by_paper(coin)
        # Retain the overall share of selections of each system, but erase the
        # connection between selecting that system and this particular report.
        share = mean(by_paper(prefer_a).values()) if prefer_a else Fraction(1, 2)
        mix_only[a, b] = by_paper({c: share * score_a[c] + (1 - share) * score_b[c] for c in score_a})

    def evaluate(pairs: dict, mix: bool) -> Fraction:
        return mean(uniform(family(pairs, mix=mix)).values())

    return {
        name: {
            "suspicion": evaluate(suspicion, mix),
            "coin": evaluate(random, mix),
            "same_shares": evaluate(mix_only, mix),
        }
        for name, mix in (("mix", True), ("repeat", False))
    }


def binary_components(panel: Panel, threshold: int) -> dict[str, Fraction]:
    """Independent closed-form calculation of the mix effect. See docs/extensions.md."""
    cases = [c for c in panel if c[1]]
    papers = {p for p, _ in cases}
    weight = {c: Fraction(1, len(papers) * sum(p == c[0] for p, _ in cases)) for c in cases}
    rates = {s: Fraction() for s in SYSTEMS}
    raw = correction = overall_noise = Fraction()
    for c in cases:
        ps, errors = [], []
        for system, trials in panel[c].items():
            p = mean(int(t.grades[0] >= threshold) for t in trials)
            rates[system] += weight[c] * p
            ps.append(p)
            errors.append(p * (1 - p) / (len(trials) - 1))
        raw += weight[c] * variance(ps)
        correction += weight[c] * mean(errors)
        overall_noise += weight[c] ** 2 * mean(errors)
    overall = variance(rates.values()) - overall_noise
    return {
        "with_replacement": raw,
        "finite_sample_correction": correction,
        "overall": overall,
        "case_specific": raw - correction - overall,
        "total": raw - correction,
    }


def decompose(panel: Panel) -> dict:
    any_hit, full = (binary_components(panel, t) for t in (1, 2))
    return {
        "any_credit": any_hit,
        "full_credit": full,
        "rubric": {k: (any_hit[k] + full[k]) / 2 for k in any_hit},
    }
