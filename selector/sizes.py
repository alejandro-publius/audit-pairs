"""Secondary check of the same proposal reader at neighboring model sizes."""

from __future__ import annotations

import argparse
import json
from collections import Counter
from fractions import Fraction as F
from itertools import combinations
from pathlib import Path

from audit_pairs.data import ROOT, Panel, read_scores
from audit_pairs.report import pct, pp
from audit_pairs.stats import by_paper, contrast, mean

from .cutoff import SETTINGS
from .cutoff import analyze as evaluate_schedule
from .replay import MARGINS, Ratings, flips, load, pairs, prefer, summarize
from .weights import PRIMARY, READERS


def disagreement(panel: Panel, regime: str, left: Ratings, right: Ratings) -> dict:
    """Fraction choosing different proposals, retaining original paper weights."""
    n = Counter()
    changed, relevant, changed_relevant = Counter(), Counter(), Counter()
    first = pairs(panel, left, regime, "mix")
    second = pairs(panel, right, regime, "mix")
    for (case, x, y), (other, a, b) in zip(first, second, strict=True):
        if (case, x.system, y.system, x.report, y.report) != (
            other,
            a.system,
            b.system,
            a.report,
            b.report,
        ):
            raise ValueError("Comparison order mismatch")
        move = abs(prefer(x, y, "text") - prefer(a, b, "text"))
        n[case] += 1
        changed[case] += move
        if x.report.grades[0] != y.report.grades[0]:
            relevant[case] += 1
            changed_relevant[case] += move

    def weighted(values):
        return mean(by_paper({k: F(values[k], count) for k, count in n.items()}).values())

    weight = weighted(relevant)
    return {
        "all": weighted(changed),
        "unequal_grade_share": weight,
        "given_unequal": weighted(changed_relevant) / weight if weight else None,
    }


def verify_schedules(schedules: dict, records: dict) -> None:
    """Changing readers can change the ranking, never the eligible calls or controls."""
    base = schedules[PRIMARY.size]
    for name, run in schedules.items():
        if run["margins_sha256"] != records[name]["run"]["margins_sha256"]:
            raise ValueError("Selection and scheduling used different runs")
        if any(base[k] != run[k] for k in ("prior", "papers", "policy")):
            raise ValueError("Inconsistent workload or audit policy")
        for regime in SETTINGS:
            for a, b in zip(base[regime]["curve"], run[regime]["curve"], strict=True):
                if a["contested"] != b["contested"] or a["tied_projects"] != b["tied_projects"]:
                    raise ArithmeticError("The reader changed the original ties")
                for stage, original in a["policies"].items():
                    now = b["policies"][stage]
                    if stage in ("neither", "length", "agreement") and now != original:
                        raise ArithmeticError("A control changed with reader size")
                    if now["prompts"] != original["prompts"]:
                        raise ArithmeticError("Reader size changed the number of prompts")


def examine(directory: Path) -> dict:
    values = {}
    records = {}
    schedules = {}
    for size, checkpoint in READERS.items():
        path = directory / ("margins.csv" if checkpoint == PRIMARY else f"reader-{size}.csv")
        ratings, run = load(path, weights=checkpoint)
        values[size] = ratings
        records[size] = {
            "run": run,
            "answer_order": flips(list(ratings.values())),
            "input_tokens": sum(r.tokens for r in ratings.values()),
        }
        schedules[size] = evaluate_schedule(path, weights=checkpoint)
    for k in values[PRIMARY.size]:
        if len({table[k].characters for table in values.values()}) != 1:
            raise ValueError("Reader inputs differ in length")
    verify_schedules(schedules, records)
    output = {"checkpoints": records, "schedules": schedules}
    for regime, panel in read_scores().items():
        results = {s: summarize(panel, t, regime, "mix") for s, t in values.items()}
        for baseline in ["suspicion", "random", "length", "best"]:
            if len({r["mean"][baseline] for r in results.values()}) != 1:
                raise ArithmeticError("Reader size changed a non-reader baseline")
        gaps = {
            a + " vs " + b: disagreement(panel, regime, values[a], values[b])
            for a, b in combinations(values, 2)
        }
        output[regime] = {
            "mix": results,
            "declared_order_strictly_increasing": (
                results["0.6B"]["mean"]["text"]
                < results["1.7B"]["mean"]["text"]
                < results["4B"]["mean"]["text"]
            ),
            "large_minus_small": contrast(
                results["4B"]["by_paper"]["text"], results["0.6B"]["by_paper"]["text"]
            ),
            "disagreement": gaps,
        }
    return output


def interval(c):
    lo, hi = c["interval"]
    return f"{pp(lo)} to {pp(hi)}"


def placement(r: dict) -> list[str]:
    def cutoff(size: str, access: str) -> str:
        return pp(r["schedules"][size][access]["curve"][2]["cutoff_effect"], 2)

    lines = [
        "## Does the cutoff result survive a change of reader?",
        "",
        f"With experiments, using the reader only to resolve a tie changes credit by "
        f"**{cutoff('1.7B', 'full')} points for 1.7B** and **{cutoff('4B', 'full')} for 4B**. "
        "Those opposite signs survive each single-paper omission. Without experiments, the changes "
        f"are {cutoff('1.7B', 'limited')} and {cutoff('4B', 'limited')} points, respectively. "
        "Changing the checkpoint can reverse the answer even though all the prompts are identical.",
        "",
        "The [placement follow-up](../docs/cutoff.md) was specified after seeing the 1.7B "
        "routing effects and before calculating the two new ones. The comparison holds the "
        "report draws, suspicion scores and two-slot budget fixed. It varies where a reader "
        "rates proposals. Every policy ranks by maximum suspicion first.",
        "",
        "The baseline draws lots at the cutoff and then selects the more suspicious report. "
        "The next three columns give changes from that baseline in percentage points. "
        "The final column recomputes the cutoff-only change after omitting each paper in turn, "
        "preserving the expected review fraction. The range is a sensitivity check.",
        "",
        "| Access | Reader | Baseline | Cutoff only (pp) | Choice only (pp) | Both (pp) | Cutoff, omit one (pp) |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for regime, label in SETTINGS.items():
        for size, result in r["schedules"].items():
            block = result[regime]
            policies = block["curve"][2]["policies"]
            base = policies["neither"]["credit"]
            deltas = " | ".join(
                pp(policies[stage]["credit"] - base, 2) for stage in ("cutoff", "choice", "both")
            )
            effects = block["omit"].values()
            lines.append(
                f"| {label} | {size} | {pct(base, 2)} | {deltas} | "
                f"{pp(min(effects), 2)} to {pp(max(effects), 2)} |"
            )
    lines.append("")
    for regime, label in SETTINGS.items():
        v = r["schedules"][PRIMARY.size][regime]["curve"][2]["policies"]
        costs = ", ".join(f"{float(v[s]['prompts']):.2f}" for s in ("cutoff", "choice", "both"))
        lines += [
            f"**{label}.** Breaking a tie by the higher minimum suspicion score earns "
            f"{pct(v['agreement']['credit'], 2)}. Using the longer proposal earns "
            f"{pct(v['length']['credit'], 2)}. Both are free of reader calls. "
            f"Mean prompts for cutoff, choice and both are {costs} per batch, respectively.",
            "",
        ]
    lines += [
        "At two slots, all six estimates for using a reader only to pick a fix are below the "
        "suspicion baseline. Without experiments, the simple agreement rule also beats all three "
        "readers at breaking cutoff ties. These are comparisons on the original nine papers.",
        "",
        "A call at the cutoff scores every nonblank proposal in the contested group, including "
        "projects that lose the tie. Opening a project then reuses any ratings already computed. "
        "The number of prompts is the same at each model size. Compute per prompt can differ. "
        "[Explore all ten slot counts](https://alejandro-publius.github.io/audit-pairs/#reader) "
        "or read the [primary routing analysis](cutoff.md).",
    ]
    return lines


def text(r: dict) -> str:
    primary = r["full"]
    extreme = primary["large_minus_small"]
    small = primary["mix"]["0.6B"]["mean"]["text"]
    middle = primary["mix"]["1.7B"]["mean"]["text"]
    large = primary["mix"]["4B"]["mean"]["text"]
    changed = primary["disagreement"]["0.6B vs 4B"]
    order = r["checkpoints"]["0.6B"]["answer_order"]
    big = r["checkpoints"]["4B"]["answer_order"]
    lines = [
        "# Does the proposal choice change with reader size?",
        "",
        "[Design](../docs/size-check.md) · [Primary experiment](selector.md) · "
        "[Computation](../selector/sizes.py) · [Numerical results](sizes.json)",
        "",
        f"With experiments and all mixed pairs open, credit rose from {pct(small)} at 0.6B "
        f"to {pct(middle)} at 1.7B, then fell to {pct(large)} at 4B. The 4B and 0.6B models "
        f"disagreed on {pct(changed['given_unequal'])} of pairs where choosing differently could "
        f"affect the grade. The net gain for 4B was **{pp(extreme['delta'])} points** "
        f"(paired 95% paper bootstrap interval {interval(extreme)}).",
        "",
        "Using the reader earlier gave a different result. At two slots, "
        "[breaking a review tie](#does-the-cutoff-result-survive-a-change-of-reader) with 1.7B "
        "helped when experiments were allowed, while 4B hurt. The direction changed without experiments.",
        "",
        "Each reader saw the same first proposals and two answer mappings. These are checkpoints from "
        "one family, tested on the same nine papers. The primary reader remains Qwen3-1.7B. "
        "No reader was selected based on these results.",
    ]
    for regime, title in SETTINGS.items():
        block = r[regime]
        readers = block["mix"]
        reference = readers[PRIMARY.size]
        full = reference["mean"]
        slots = reference["two_slots"]
        lines += [
            "",
            "## " + title,
            "",
            f"Choose by suspicion and earn {pct(full['suspicion'])} credit with full review, "
            f"or {pct(slots['suspicion']['retained'])} with two slots. A coin flip earns "
            f"{pct(full['random'])} with full review. The better suggestion in hindsight earns "
            f"{pct(full['best'])}. Every policy here draws two distinct auditors.",
            "",
            "| Reader | Full review | vs suspicion (pp) | Paired 95% interval (pp) | Two slots | vs suspicion at two slots (pp) |",
            "| --- | ---: | ---: | ---: | ---: | ---: |",
        ]
        for s, t in readers.items():
            v = t["vs_suspicion"]
            chosen = t["two_slots"]["text"]["retained"]
            lines.append(
                f"| {s} | {pct(v['left'])} | {pp(v['delta'])} | {interval(v)} | {pct(chosen)} | "
                f"{pp(chosen - slots['suspicion']['retained'])} |"
            )
        lines += [
            "",
            "The intervals apply to full review. The two-slot comparison uses the nine-case model, "
            "a 10% assumed rate, maximum suspicion routing and random ties.",
            "",
            "### Does the choice change on consequential pairs?",
            "",
            "| Readers | Preference changed | Share with unequal grades | Changed given unequal grades |",
            "| --- | ---: | ---: | ---: |",
        ]
        for label, d in block["disagreement"].items():
            lines.append(
                f"| {label} | {pct(d['all'])} | {pct(d['unequal_grade_share'])} | {pct(d['given_unequal'])} |"
            )
        lines += [
            "",
            "A switch can affect credit only if the grades differ. A strict choice versus a tie counts "
            "as half a switch. Two ties count as zero. All pairs keep their original paper and variant "
            "weights before conditioning. The comparison uses 825 overlapping pairs of 165 reports.",
            "",
            "### Difference from suspicion by source paper",
            "",
            "| Paper | 0.6B (pp) | 1.7B (pp) | 4B (pp) |",
            "| --- | ---: | ---: | ---: |",
        ]
        for paper in sorted(reference["vs_suspicion"]["by_paper"]):
            row = " | ".join(pp(item["vs_suspicion"]["by_paper"][paper]) for item in readers.values())
            lines.append(f"| {paper} | {row} |")

    lines += [
        "",
        *placement(r),
        "",
        "## Run records",
        "",
        "| Reader | Forward passes | Input tokens | Answer changed on label swap | Minutes |",
        "| --- | ---: | ---: | ---: | ---: |",
    ]
    for s, rec in r["checkpoints"].items():
        run, order = rec["run"], rec["answer_order"]
        file = "margins" if s == PRIMARY.size else "reader-" + s
        lines.append(
            f"| [{s}](../selector/{file}.csv) | {run['prompt_count']:,} | {rec['input_tokens']:,} | "
            f"{order['changed']} / {order['n']} ({pct(F(order['changed'], order['n']))}) | "
            f"[{run['wall_seconds'] / 60:.1f}](../selector/{file}.json) |"
        )
    lines += [
        "",
        f"When A meant yes, the 0.6B reader answered yes on {pct(order['a_yes_rate'])} of texts. "
        f"With B meaning yes, the rate was {pct(order['b_yes_rate'])}. The 4B reader answered yes on "
        f"{pct(big['a_yes_rate'])} and {pct(big['b_yes_rate'])} of texts. The scoring rule compares "
        "continuous margins averaged across both mappings. It does not count these yes votes.",
        "",
        "The last diagnostic asks whether a **single text** crosses the yes/no boundary when the label "
        "mapping is reversed. The previous tables ask whether a **pair** changes order between readers. "
        "The two phenomena need not coincide.",
        "",
        "Wall time excludes setup, downloading and the neutral cache check. CPU load varied. "
        "Model size alone cannot explain differences between checkpoints. No new frontier auditor was run.",
        "",
        "Generated by `python -m selector.sizes`. [Repeat locally](../selector/README.md) · "
        "[Independent calculation](../docs/crosscheck.md)",
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    cli.add_argument("--dir", type=Path, default=MARGINS.parent)
    cli.add_argument("--out", type=Path, default=ROOT / "results")
    args = cli.parse_args()
    if (
        args.dir.resolve() != MARGINS.parent.resolve()
        and args.out.resolve() == (ROOT / "results").resolve()
    ):
        cli.error("Use a separate output directory for a fresh experiment")
    r = examine(args.dir)
    content = {
        "sizes.md": text(r),
        "sizes.json": json.dumps(r, default=lambda x: round(float(x), 10), indent=2, sort_keys=True)
        + "\n",
    }
    for name, value in content.items():
        path = args.out / name
        if args.check:
            if not path.is_file() or path.read_bytes() != value.encode("utf-8"):
                raise SystemExit(f"Stale or missing {path}")
        else:
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(value.encode("utf-8"))
    print("Compared 0.6B, 1.7B and 4B on the same proposal pairs.")


if __name__ == "__main__":
    main()
