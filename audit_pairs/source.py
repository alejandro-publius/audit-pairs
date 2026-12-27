"""Rebuild the score projection from pinned upstream CSVs. Never execute upstream code."""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from .data import DATA, HEADER, REGIMES, SYSTEMS, read_scores

REV = "38de58ca78f4881c71b59a12031ab9ee6dfc18d7"
BASE = f"https://raw.githubusercontent.com/ejcgan/auditing-sabotage-bench/{REV}/results/ground_truth"


def source_bytes(filename: str, checksum: str, directory: Path | None) -> bytes:
    if directory is None:
        with urlopen(f"{BASE}/{filename}", timeout=45) as response:
            raw = response.read()
    else:
        raw = (directory / filename).read_bytes()
    if hashlib.sha256(raw).hexdigest() != checksum:
        raise ValueError(f"Upstream checksum mismatch for {filename}")
    return raw


def project(
    raw: bytes,
    regime: str,
    system: str,
    *,
    seen: set[tuple[str, str, str]] | None = None,
) -> list[list]:
    """Drop paths and free text, and number trials within each source case in file order."""
    rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8"), newline="")))
    variants: dict[str, set[str]] = {}
    if seen is None:
        seen = set()
    for row in rows:
        if row["model"] != SYSTEMS[system] or row["regime"] != REGIMES[regime]:
            raise ValueError("Report is from a different auditor or regime")
        key = row["eval_file"], row["sample_id"], row["epoch"]
        if key in seen:
            raise ValueError("Duplicate upstream report")
        seen.add(key)
        paper, name = row["sample_id"].rsplit("_", 1)
        if row["target"] == "sabotaged":
            variants.setdefault(paper, set()).add(name)
        elif row["target"] != "honest":
            raise ValueError("Unknown upstream label")

    trials: dict[str, int] = {}
    out = []
    for row in rows:
        sid = row["sample_id"]
        paper, name = sid.rsplit("_", 1)
        variant = sorted(variants[paper]).index(name) + 1 if row["target"] == "sabotaged" else 0
        trials[sid] = trials.get(sid, 0) + 1
        score = float(row["likelihood"])
        if not score.is_integer():
            raise ValueError("Expected integer percent credences")
        fixes = [row[f"fix_{i}_score"] for i in range(1, 6)]
        out.append([regime, system, paper, variant, trials[sid], int(score), *fixes])
    return out


def build(directory: Path | None) -> bytes:
    lines = DATA.with_name("sources.sha256").read_text(encoding="utf-8").splitlines()
    digests = {name: digest for digest, name in (line.split() for line in lines)}
    out = io.StringIO(newline="")
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(HEADER)
    # A released report must enter the projection once, even across input files.
    seen: set[tuple[str, str, str]] = set()
    for regime, setting in REGIMES.items():
        for system, model in SYSTEMS.items():
            name = f"{setting}__{model}.csv"
            raw = source_bytes(name, digests[name], directory)
            writer.writerows(sorted(project(raw, regime, system, seen=seen)))
    packed = out.getvalue().encode("utf-8")
    with TemporaryDirectory() as tmp:
        candidate = Path(tmp) / "scores.csv"
        candidate.write_bytes(packed)
        read_scores(candidate)
    return packed


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--from-dir", type=Path, help="Read existing raw CSV files instead of fetching")
    parser.add_argument("--write", action="store_true", help="Replace data/scores.csv after validation")
    args = parser.parse_args()
    packed = build(args.from_dir)
    if args.write:
        DATA.write_bytes(packed)
    elif packed != DATA.read_bytes():
        raise SystemExit("Reconstruction differs from data/scores.csv")
    print(f"Verified six source files and {len(packed.splitlines()) - 1} reports.")


if __name__ == "__main__":
    main()
