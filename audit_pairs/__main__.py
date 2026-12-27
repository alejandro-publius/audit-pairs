"""Reproduce the tables, JSON estimates and figure. No network or API keys required."""

import argparse
import json
from fractions import Fraction

from .data import ROOT, read_scores
from .report import calculate, chart, pct, pp, tables
from .sensitivity import render, run_checks


def _number(value: Fraction) -> float:
    return round(float(value), 10)


def artifacts(r: dict) -> dict[str, str]:
    return {
        "summary.json": json.dumps(r, default=_number, sort_keys=True, indent=2) + "\n",
        "report.md": tables(r),
        "comparison.svg": chart(r["full"]),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail on stale outputs without writing")
    args = parser.parse_args()
    panels = read_scores()
    results = calculate(panels)
    batch = {regime: run_checks(panel) for regime, panel in panels.items()}
    outputs = artifacts(results)
    outputs["batch.json"] = json.dumps(batch, default=_number, sort_keys=True, indent=2) + "\n"
    outputs["batch.md"] = render(batch)
    out = ROOT / "results"
    for name, content in outputs.items():
        path = out / name
        if args.check:
            if not path.is_file() or path.read_bytes() != content.encode("utf-8"):
                raise SystemExit(f"Stale or missing {path.name}. Run python -m audit_pairs.")
        else:
            out.mkdir(exist_ok=True)
            path.write_bytes(content.encode("utf-8"))
    for setting, r in results.items():
        effect = r["mix_minus_repeat"]["rubric"]
        lo, hi = effect["interval"]
        print(
            f"{setting:7}  mix {pct(effect['left'])}   repeat {pct(effect['right'])}   "
            f"gap {pp(effect['delta'])} pp   95% interval [{pp(lo)}, {pp(hi)}]"
        )
    print("Verified results/" if args.check else "Wrote results/")


if __name__ == "__main__":
    main()
