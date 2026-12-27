"""Replay four reader schedules, keeping Qwen3-1.7B as the primary reader."""

from __future__ import annotations

import argparse
import json
from fractions import Fraction as F
from pathlib import Path

from audit_pairs.data import ROOT, read_scores
from audit_pairs.report import pct, pp

from .replay import MARGINS, load, summarize
from .schedule import batch, simulate
from .weights import PRIMARY, Checkpoint

LABELS = {
    "neither": "Lottery, then suspicion",
    "cutoff": "Reader at cutoff",
    "choice": "Reader after opening",
    "both": "Reader at both stages",
    "agreement": "Agreement at cutoff",
    "length": "Length at cutoff",
}
SETTINGS = {"full": "Experiments allowed", "limited": "No experiments"}


def analyze(path: Path = MARGINS, *, weights: Checkpoint = PRIMARY) -> dict:
    ratings, run = load(path, weights=weights)
    prior = F(1, 10)
    output = {
        "model": f"Qwen3-{weights.size} Q8_0",
        "margins_sha256": run["margins_sha256"],
        "prior": prior,
        "policy": "mix",
        "papers": 9,
    }
    for regime, panel in read_scores().items():
        draws = batch(panel, ratings, regime, prior)
        curve = simulate(draws, tuple(range(10)))
        # Reproduce the original analysis without relying on a printed value.
        original = summarize(panel, ratings, regime, "mix")
        for selector, stage in (("suspicion", "neither"), ("text", "choice")):
            before = original["two_slots"][selector]
            now = curve[2]["policies"][stage]
            if (now["credit"], now["honest_reviewed"], now["affected_reviewed"]) != (
                before["retained"],
                before["honest"],
                before["sabotaged"],
            ):
                raise ArithmeticError("Schedules changed original results")
            if curve[9]["policies"][stage]["credit"] != original["mean"][selector]:
                raise ArithmeticError("Schedules changed full-review results")
        for k, row in curve.items():
            v = row["policies"]
            if k in (0, 9) and (v["neither"] != v["cutoff"] or v["both"] != v["choice"]):
                raise ArithmeticError("No contested tie can occur at this cap")
            for measure in ("prompts", "tokens"):
                a, b = v["cutoff"][measure], v["choice"][measure]
                if not max(a, b) <= v["both"][measure] <= a + b:
                    raise ArithmeticError("Inconsistent reuse of scores")

        omissions = {}
        for paper in sorted(draws):
            rest = {p: rows for p, rows in draws.items() if p != paper}
            smaller = simulate(rest, (1, 2), controls=False)
            omissions[paper] = (
                F(2, 9) * smaller[1]["cutoff_effect"] + F(7, 9) * smaller[2]["cutoff_effect"]
            )
        output[regime] = {"curve": [curve[k] for k in sorted(curve)], "omit": omissions}
    return output


def report(result: dict) -> str:
    full, limited = (result[s]["curve"][2] for s in SETTINGS)
    lines = [
        "# Should a reader break a tie or pick a fix?",
        "",
        "[Study plan](../docs/cutoff.md) · [Exact calculation](../selector/schedule.py) · "
        "[Data](cutoff.json) · [Reader protocol](../docs/selector-plan.md)",
        "",
        "Nine projects compete for two review slots. If three projects tie for the last slot, "
        "a model can rate their proposed fixes to decide which project to open. Or a team can "
        "draw lots and use the model to select one fix per opened project.",
        "",
        "With experiments allowed, replacing the lottery with Qwen3-1.7B changed credit from "
        f"**{pct(full['policies']['neither']['credit'], 2)} to {pct(full['policies']['cutoff']['credit'], 2)}** "
        f"({pp(full['cutoff_effect'], 2)} percentage points). Without experiments the change was "
        f"**{pp(limited['cutoff_effect'], 2)} points**. Only the routing rule changes in this contrast. "
        "Once a project is opened, the reviewer takes the proposal from the more suspicious report.",
        "",
        "Each project has an independent 10% assumed chance of sabotage and reports from two "
        "different systems drawn uniformly. Rank by maximum suspicion. Never reorder unequal scores. "
        "A contested tie includes both projects that would be opened and projects that would be skipped. "
        "Credit averages over all affected projects. Skipped projects earn zero.",
    ]
    for setting, title in SETTINGS.items():
        rows = result[setting]["curve"]
        two = rows[2]
        base = two["policies"]["neither"]["credit"]
        savings = (
            sum(two["policies"][s]["prompts"] for s in ("cutoff", "choice"))
            - two["policies"]["both"]["prompts"]
        )
        lines += [
            "",
            "## " + title,
            "",
            f"At two slots, **{pct(two['contested'])} of batches** have a contested tie. "
            f"That group averages {float(two['tied_projects']):.2f} projects across all batches "
            f"({float(two['tied_projects'] / two['contested']):.2f} when contested). "
            f"Reusing ratings at both stages saves {float(savings):.2f} prompts per batch compared "
            "with scoring the same proposals twice.",
            "",
            "| Schedule | Credit | Change (pp) | Affected opened | Honest opened | Prompts | Input tokens |",
            "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
        ]
        for stage, title in LABELS.items():
            rec = two["policies"][stage]
            lines.append(
                f"| {title} | {pct(rec['credit'], 2)} | {pp(rec['credit'] - base, 2)} | "
                f"{pct(rec['affected_reviewed'])} | {pct(rec['honest_reviewed'])} | "
                f"{float(rec['prompts']):.2f} | {float(rec['tokens']):,.0f} |"
            )
        lines += [
            "",
            "The reader ranks tied projects by the higher text rating in each pair. "
            "Agreement instead compares the lower suspicion scores. Length uses the longer "
            "of the two normalized first proposals. Remaining ties are random.",
            "",
            "### Reader at cutoff versus lottery",
            "",
            "| Slots | Contested batches | Lottery credit | Reader credit | Change (pp) | Prompts |",
            "| ---: | ---: | ---: | ---: | ---: | ---: |",
        ]
        for i, rec in enumerate(rows):
            v = rec["policies"]
            lines.append(
                f"| {i} | {pct(rec['contested'])} | {pct(v['neither']['credit'], 2)} | "
                f"{pct(v['cutoff']['credit'], 2)} | {pp(rec['cutoff_effect'], 2)} | "
                f"{float(v['cutoff']['prompts']):.2f} |"
            )
    lines += [
        "",
        "## Does a single paper determine the sign?",
        "",
        "Omit one paper, recompute the queue and preserve the expected review share of 2/9. "
        "With eight projects this means one slot with probability 2/9, otherwise two. "
        "Each entry is reader-at-cutoff minus lottery in percentage points.",
        "",
        "| Omitted paper | Experiments allowed | No experiments |",
        "| --- | ---: | ---: |",
    ]
    for paper in sorted(result["full"]["omit"]):
        a, b = (result[s]["omit"][paper] for s in SETTINGS)
        lines.append(f"| {paper} | {pp(a, 2)} | {pp(b, 2)} |")
    lines.append("")
    for setting, label in SETTINGS.items():
        values = result[setting]["omit"]
        main_effect = result[setting]["curve"][2]["cutoff_effect"]
        changes = [p for p, x in values.items() if x * main_effect < 0]
        lines.append(
            f"**{label}.** Effects span {pp(min(values.values()), 2)} to "
            f"{pp(max(values.values()), 2)} points. "
            + (
                "Omissions that reverse the sign include " + ", ".join(changes) + "."
                if changes
                else "No single omission reverses the sign."
            )
        )
        lines.append("")
    lines += [
        "Without experiments, the agreement rule earns "
        f"{pct(limited['policies']['agreement']['credit'], 2)} at two slots with no reader calls. "
        "All comparisons reuse reports from the same papers.",
        "",
        "## How to interpret cost",
        "",
        "A prompt means one next-token evaluation. Each nonblank proposal uses two opposite "
        "answer mappings. The counts are expected totals per batch, including batches that need "
        "no calls. Input tokens count full prompts before prefix caching. This replay estimates the work for "
        "selective use of already saved ratings. The actual experiment rated all 598 nonblank texts.",
        "",
        "These comparisons share projects and scores. The rating prompt was designed to assess "
        "individual suggestions. Specific language can be persuasive on honest work as well. "
        "There are no measured human decisions, patch executions, latency savings or deployment "
        "guarantees here.",
        "",
        "Rebuild with `python -m selector.cutoff`. Add `--check` to verify both output files.",
    ]
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--margins", type=Path, default=MARGINS)
    parser.add_argument("--out", type=Path, default=ROOT / "results")
    args = parser.parse_args()
    result = analyze(args.margins)
    files = {
        "cutoff.md": report(result),
        "cutoff.json": json.dumps(
            result, default=lambda x: round(float(x), 10), indent=2, sort_keys=True
        )
        + "\n",
    }
    for name, value in files.items():
        path = args.out / name
        if args.check:
            if not path.is_file() or path.read_bytes() != value.encode("utf-8"):
                raise SystemExit(f"Stale or missing {path}")
        else:
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(value.encode("utf-8"))
    print("Verified the cost and credit of selective reader calls across both settings.")


if __name__ == "__main__":
    main()
