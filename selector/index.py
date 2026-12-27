"""Create the deterministic source-row lookup. Only the offline evaluator needs it."""

from __future__ import annotations

import argparse
import csv
import io
from pathlib import Path

from audit_pairs.data import DATA, REGIMES, SYSTEMS
from audit_pairs.source import project, source_bytes

INDEX = DATA.with_name("report_index.csv")
HEADER = ["regime", "system", "source_row", "paper", "variant", "trial"]


def build(directory: Path | None) -> bytes:
    digests = {}
    for line in DATA.with_name("sources.sha256").read_text(encoding="utf-8").splitlines():
        checksum, filename = line.split()
        digests[filename] = checksum
    buffer = io.StringIO(newline="")
    out = csv.writer(buffer, lineterminator="\n")
    out.writerow(HEADER)
    all_scores = []
    for regime, setting in REGIMES.items():
        for system, model in SYSTEMS.items():
            filename = f"{setting}__{model}.csv"
            raw = source_bytes(filename, digests[filename], directory)
            rows = project(raw, regime, system)
            for i, row in enumerate(rows, 1):
                out.writerow([regime, system, i, *row[2:5]])
            all_scores.extend([list(map(str, r)) for r in sorted(rows)])
    with DATA.open(encoding="utf-8", newline="") as fd:
        scores = csv.reader(fd)
        next(scores)
        if list(scores) != all_scores:
            raise ValueError("Source order does not reconstruct the committed reports")
    return buffer.getvalue().encode("utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--from-dir", type=Path)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    packed = build(args.from_dir)
    if args.write:
        INDEX.write_bytes(packed)
    if INDEX.read_bytes() != packed:
        raise SystemExit("Inconsistent source-row mapping")
    print("Verified source order for 600 proposals.")


if __name__ == "__main__":
    main()
