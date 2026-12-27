"""Expected cost and credit of calling a reader only on a contested review cutoff."""

from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from fractions import Fraction as F
from itertools import combinations, product
from typing import NamedTuple

from audit_pairs.analysis import credit
from audit_pairs.batch import rank_counts
from audit_pairs.budget import selected_grade
from audit_pairs.data import Panel

from .replay import Candidate, Ratings, prefer


@dataclass(frozen=True)
class Draw:
    """One possible pair of reports, with probability conditional on the paper."""

    probability: F
    high: int
    low: int
    length: int
    margin: F | None
    prompts: int
    tokens: int
    suspicion_credit: F | None
    reader_credit: F | None

    def priority(self, rule: str) -> tuple[int, bool, F | int]:
        """Grade-free lexicographic key. A blank ranks below any real margin."""
        if rule == "text":
            return self.high, self.margin is not None, self.margin or 0
        return self.high, True, {"lottery": 0, "agreement": self.low, "length": self.length}[rule]


Batch = dict[str, list[Draw]]


def pair(x: Candidate, y: Candidate, weight: F, affected: bool) -> Draw:
    actual = [item.rating for item in (x, y) if item.rating.characters]
    ordinary = reader = None
    if affected:
        ordinary = selected_grade(x.report, y.report, "rubric", "suspicion")
        left = prefer(x, y, "text")
        reader = left * credit(x.report.grades[0]) + (1 - left) * credit(y.report.grades[0])
    return Draw(
        weight,
        max(x.report.credence, y.report.credence),
        min(x.report.credence, y.report.credence),
        max(x.rating.characters, y.rating.characters),
        max((r.text for r in actual), default=None),
        2 * len(actual),
        sum(r.tokens for r in actual),
        ordinary,
        reader,
    )


def batch(panel: Panel, ratings: Ratings, regime: str, prior: F) -> Batch:
    """Independent paper draws. Integrate class, variant, assignment and trial."""
    if not 0 < prior < 1:
        raise ValueError("Prior must be strictly between zero and one")
    variants = Counter(p for p, v in panel if v)
    result: Batch = {}
    for (paper, v), case in panel.items():
        mass = prior / variants[paper] if v else 1 - prior
        pairs = list(combinations(sorted(case), 2))
        candidates = {
            system: [
                Candidate(system, r, ratings[regime, system, paper, v, i])
                for i, r in enumerate(runs, 1)
            ]
            for system, runs in case.items()
        }
        draws = result.setdefault(paper, [])
        for a, b in pairs:
            weight = mass / (len(pairs) * len(case[a]) * len(case[b]))
            for x, y in product(candidates[a], candidates[b]):
                draws.append(pair(x, y, weight, bool(v)))
    return result


class Position(NamedTuple):
    admitted: F  # inclusion with a uniform lottery
    certain: F  # entire group fits
    contested: F  # only part of this group fits
    event_share: F  # sum this over all cases to count a contested batch once


def positions(rivals: Iterable[tuple[F, F, F]], caps: tuple[int, ...]) -> dict[int, Position]:
    """Compute both expected inclusion and the cost of resolving a tie."""
    n, counts = rank_counts(rivals)
    if any(k < 0 or k > n for k in caps):
        raise ValueError("Invalid review cap")
    out = {}
    for k in caps:
        certain = contested = admitted = share = F()
        for (higher, tied), prob in counts.items():
            remaining = k - higher
            if remaining <= 0:
                continue
            size = tied + 1
            if remaining >= size:
                certain += prob
                admitted += prob
            else:
                contested += prob
                admitted += prob * remaining / size
                share += prob / size
        out[k] = Position(admitted, certain, contested, share)
    return out


def ranked(draws: Batch, rule: str, caps: tuple[int, ...]):
    """Sweep scores, maintaining the probability mass above the current group."""
    buckets = defaultdict(lambda: defaultdict(list))
    for paper, rows in draws.items():
        for row in rows:
            buckets[row.priority(rule)][paper].append(row)
    above = Counter()
    for key in sorted(buckets, reverse=True):
        ties = buckets[key]
        equal = Counter({p: sum(row.probability for row in rows) for p, rows in ties.items()})
        for paper, rows in ties.items():
            rivals = ((above[p], equal[p], 1 - above[p] - equal[p]) for p in draws if p != paper)
            yield rows, positions(rivals, caps)
        above.update(equal)


RULES = {
    "lottery": ("neither", "choice"),
    "text": ("cutoff", "both"),
    "agreement": ("agreement",),
    "length": ("length",),
}


def simulate(draws: Batch, caps: tuple[int, ...], *, controls: bool = True) -> dict[int, dict]:
    """Apply the same 18-report budget in the nine-project experiment.

    Compute reader costs for all four schedules using only the *primary* rank.
    The order within a contested group affects credit, never how many texts need
    scoring. Calling the reader at both stages reuses every scored report.
    """
    n = len(draws)
    if n < 2 or not caps or len(set(caps)) != len(caps):
        raise ValueError("Need a batch and distinct caps")
    for rows in draws.values():
        if sum(d.probability for d in rows) != 1 or any(d.probability <= 0 for d in rows):
            raise ValueError("Expected a probability distribution per paper")
        if any((d.suspicion_credit is None) != (d.reader_credit is None) for d in rows):
            raise ValueError("Both selectors need grades on exactly the affected draws")
    affected = sum(
        d.probability for rows in draws.values() for d in rows if d.suspicion_credit is not None
    )
    if not 0 < affected < n:
        raise ValueError("Need both honest and affected draws")

    rules = RULES if controls else {r: RULES[r] for r in ("lottery", "text")}
    ledger = {k: {stage: Counter() for stages in rules.values() for stage in stages} for k in caps}
    tie_chance = Counter()
    tied_projects = Counter()
    for rule, stages in rules.items():
        for rows, by_cap in ranked(draws, rule, caps):
            # All rows here have the same ranking key and focal paper.
            honest = sum((d.probability for d in rows if d.suspicion_credit is None), F())
            mass = sum(d.probability for d in rows)
            ordinary = sum(d.probability * (d.suspicion_credit or 0) for d in rows)
            reader = sum(d.probability * (d.reader_credit or 0) for d in rows)
            if rule == "lottery":
                prompts = sum(d.probability * d.prompts for d in rows)
                tokens = sum(d.probability * d.tokens for d in rows)
            for k, pos in by_cap.items():
                for stage in stages:
                    row = ledger[k][stage]
                    value = reader if stage in ("choice", "both") else ordinary
                    row["credit"] += value * pos.admitted
                    row["honest"] += honest * pos.admitted
                    row["affected"] += (mass - honest) * pos.admitted
                if rule == "lottery":
                    tie_chance[k] += mass * pos.event_share
                    tied_projects[k] += mass * pos.contested
                    for stage, chance in (
                        ("choice", pos.admitted),
                        ("cutoff", pos.contested),
                        ("both", pos.certain + pos.contested),
                    ):
                        ledger[k][stage]["prompts"] += prompts * chance
                        ledger[k][stage]["tokens"] += tokens * chance

    output = {}
    for k, policies in ledger.items():
        if (
            not 0 <= tie_chance[k] <= 1
            or not 2 * tie_chance[k] <= tied_projects[k] <= n * tie_chance[k]
        ):
            raise ArithmeticError("Invalid probability of a contested group")
        outcomes = {}
        for stage, v in policies.items():
            if v["honest"] + v["affected"] != k:
                raise ArithmeticError("The schedule changed review workload")
            outcomes[stage] = {
                "credit": v["credit"] / affected,
                "honest_reviewed": v["honest"] / (n - affected),
                "affected_reviewed": v["affected"] / affected,
                "prompts": F(v["prompts"]),
                "tokens": F(v["tokens"]),
            }
        output[k] = {
            "contested": tie_chance[k],
            "tied_projects": tied_projects[k],
            "policies": outcomes,
            "cutoff_effect": outcomes["cutoff"]["credit"] - outcomes["neither"]["credit"],
        }
    return output
