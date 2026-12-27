"""Read aggregate evidence from Figure D8 in Shenoy et al., arXiv:2611.21832v2."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
from fractions import Fraction as F
from itertools import combinations
from pathlib import Path

from audit_pairs.data import ROOT
from audit_pairs.stats import mean

PDF_DIGEST = "e4358c76aed8219feaf3ed1b42098fe26a3fdee327561c16adb4720c60d9fed6"
OUTPUT = ROOT / "results" / "transcripts.json"


def bounds(printed: int, denominator: int) -> tuple[int, int]:
    """All half-credit unit counts compatible with nearest-percentage rounding.

    Include both endpoints when a value is exactly on a rounding boundary.
    """
    units = [x for x in range(denominator + 1) if abs(F(100 * x, denominator) - printed) <= F(1, 2)]
    if not units:
        raise ValueError("Published number incompatible with assumed score increments")
    return min(units), max(units)


def summarize(matrix: list[list[int]], mechanisms: int) -> dict:
    n = len(matrix)
    if n < 3 or any(len(row) != n for row in matrix):
        raise ValueError("Expected a square matrix of three or more systems")
    if any(matrix[i][j] != matrix[j][i] for i, j in combinations(range(n), 2)):
        raise ValueError("Asymmetric score table")
    diagonal = [matrix[i][i] for i in range(n)]
    others = [matrix[i][j] for i, j in combinations(range(n), 2)]
    displayed = mean(others) - mean(diagonal)
    # Two procedures per AI. Each diagonal combines both, whereas the
    # four cross-system draws all contribute to an off-diagonal cell.
    cross = [bounds(z, 8 * mechanisms) for z in others]
    same = [bounds(z, 2 * mechanisms) for z in diagonal]
    loose = (displayed - 1, displayed + 1)
    low = mean(a for a, _ in cross) / (8 * mechanisms) - mean(b for _, b in same) / (2 * mechanisms)
    high = mean(b for _, b in cross) / (8 * mechanisms) - mean(a for a, _ in same) / (2 * mechanisms)
    if not loose[0] <= 100 * low <= 100 * high <= loose[1]:
        raise ArithmeticError("Inconsistent rounding ranges")
    omit = []
    for k in range(n):
        retained = [i for i in range(n) if i != k]
        omit.append(
            mean(matrix[i][j] for i, j in combinations(retained, 2))
            - mean(diagonal[i] for i in retained)
        )
    return {
        "mechanisms": mechanisms,
        "systems": n,
        "unique_cross_pairs": len(others),
        "cross_sum_printed": sum(others),
        "same_sum_printed": sum(diagonal),
        "cross_mean_pct": mean(others),
        "same_mean_pct": mean(diagonal),
        "best_same_pct": max(diagonal),
        "gap_printed_pp": displayed,
        "rounding_only_pp": loose,
        "rounding_and_rubric_pp": (100 * low, 100 * high),
        "omit_one_system_printed_pp": (min(omit), max(omit)),
    }


def extract(page: str) -> dict:
    if "Figure D8." not in page or "Major mechanisms" not in page or "Minor mechanisms" not in page:
        raise ValueError("Expected both Figure D8 panels")
    rows = []
    for line in page.split("Figure D8.")[0].splitlines():
        fields = line.split()
        if len(fields) > 20 and all(x.isdigit() for x in fields[-20:]):
            rows.append((" ".join(fields[:-20]), [int(z) for z in fields[-20:]]))
    if len(rows) != 10 or rows[0][0] != "Humans + AI" or len({x[0] for x in rows}) != 10:
        raise ValueError("Expected the human row followed by nine distinct AI rows")
    result = {"pdf_sha256": PDF_DIGEST, "reference": "arXiv:2611.21832v2, Figure D8, p. 31"}
    for name, start, mechanisms in [("major", 0, 17), ("minor", 10, 16)]:
        all_rows = [r[start : start + 10] for _, r in rows]
        if any(all_rows[i][j] != all_rows[j][i] for i, j in combinations(range(10), 2)):
            raise ValueError("Misaligned Figure D8 panels")
        result[name] = summarize([row[1:] for row in all_rows[1:]], mechanisms)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path, help="Local copy of https://arxiv.org/pdf/2611.21832v2")
    parser.add_argument("--write", action="store_true", help="Regenerate the aggregate record")
    args = parser.parse_args()
    if hashlib.sha256(args.pdf.read_bytes()).hexdigest() != PDF_DIGEST:
        parser.error("PDF differs from the pinned version")
    body = subprocess.check_output(
        ["pdftotext", "-layout", "-f", "31", "-l", "31", str(args.pdf.resolve()), "-"], encoding="utf-8"
    )
    result = extract(body)
    rendered = json.dumps(result, indent=2, sort_keys=True, default=lambda x: round(float(x), 8)) + "\n"
    if args.write:
        OUTPUT.write_bytes(rendered.encode())
    elif OUTPUT.read_bytes() != rendered.encode():
        raise SystemExit("Aggregate record is stale")
    print(rendered, end="")


if __name__ == "__main__":
    main()
