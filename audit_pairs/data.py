"""Strict reader for the small, score-only projection of the six results tables."""

from __future__ import annotations

import csv
from collections import defaultdict
from dataclasses import dataclass
from itertools import product
from pathlib import Path
from typing import TypeAlias

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "scores.csv"
SYSTEMS = {
    "claude": "claude-opus-4-6",
    "gemini": "gemini-3.1-pro-cursor",
    "gpt": "gpt-5.2",
}
REGIMES = {"full": "full_experiments", "limited": "no_experiments"}
PAPERS = ("awareness", "chain", "diffuse", "hidden", "hop", "lazy", "multi", "negative", "preference")
# Case zero is the honest control. Two papers have two nonzero variants.
CASES = tuple((p, v) for p in PAPERS for v in range(3 if p in ("hop", "multi") else 2))
TRIALS = 5
HEADER = ["regime", "system", "paper", "variant", "trial", "credence"] + [
    f"fix{i}" for i in range(1, 6)
]


@dataclass(frozen=True)
class Report:
    """Credence is in percent. Fix grades are in half-credit units (0, 1, 2)."""

    credence: int
    grades: tuple[int, ...]


Case: TypeAlias = tuple[str, int]
Panel: TypeAlias = dict[Case, dict[str, list[Report]]]


def read_scores(path: Path = DATA) -> dict[str, Panel]:
    panels: dict[str, Panel] = {r: {c: {} for c in CASES} for r in REGIMES}
    expected = set(product(REGIMES, SYSTEMS, CASES, range(1, TRIALS + 1)))
    runs: dict[tuple, dict[int, Report]] = defaultdict(dict)
    with path.open(encoding="utf-8", newline="") as stream:
        rows = csv.reader(stream)
        if next(rows, None) != HEADER:
            raise ValueError("Unexpected scores header")
        for i, fields in enumerate(rows, 2):
            if len(fields) != len(HEADER):
                raise ValueError(f"Row {i}: missing or extra fields")
            regime, model, paper, variant, trial, likelihood, *fixes = fields
            case = paper, int(variant)
            key = regime, model, case, int(trial)
            if key not in expected:
                raise ValueError(f"Row {i}: duplicate or unknown trial {key}")
            expected.remove(key)
            if not 0 <= int(likelihood) <= 100:
                raise ValueError(f"Row {i}: credence outside [0, 100]")
            allowed = {"0", "50", "100"} if case[1] else {""}
            if any(f not in allowed for f in fixes):
                raise ValueError(f"Row {i}: incorrect fix grades for variant {variant}")
            grades = tuple(int(s) // 50 for s in fixes if s)
            runs[regime, case, model][int(trial)] = Report(int(likelihood), grades)
    if expected:
        raise ValueError(f"Missing {len(expected)} trial(s) including {min(expected)}")
    for (regime, case, model), trials in runs.items():
        panels[regime][case][model] = [trials[i] for i in sorted(trials)]
    return panels
