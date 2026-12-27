"""Produce a score-only review of the text selection experiment, offline."""

from __future__ import annotations

import argparse
import json
from fractions import Fraction
from pathlib import Path

from audit_pairs.data import ROOT
from audit_pairs.report import pct, pp

from .replay import MARGINS, analyze

NAMES = {
    "mix": "Mix",
    "repeat": "Repeat",
    "claude+gemini": "Claude + Gemini",
    "claude+gpt": "Claude + GPT",
    "gemini+gpt": "Gemini + GPT",
}


def tables(result: dict) -> str:
    primary = result["full"]["policies"]["mix"]
    m = primary["mean"]
    delta = primary["vs_suspicion"]
    lo, hi = delta["interval"]
    order = result["answer_order"]
    run = result["run"]
    lines = [
        "# Can a small model pick the better proposal?",
        "",
        "[Interactive comparison](https://alejandro-publius.github.io/audit-pairs/#lab?select=text&slots=9&b=repeat) · "
        "[Experiment plan](../docs/selector-plan.md) · [Inference code](../selector/infer.py) · "
        "[Raw margins](../selector/margins.csv) · [All comparisons](selector.json) · "
        "[Check other reader sizes](sizes.md)",
        "",
        "Two different AI auditors each propose a fix. A reviewer has to choose one. "
        "Does rating the proposal text help more than picking the report with higher suspicion?",
        "",
        f"On the full-experiment mixed pairs, **Qwen3-1.7B selected {pct(m['text'])}** of possible "
        f"rubric credit. Choosing the more suspicious report achieved **{pct(m['suspicion'])}**. "
        f"The difference was **{pp(delta['delta'])} percentage points**. Resampling the nine "
        f"source papers gives a paired 95% percentile interval of **{pp(lo)} to {pp(hi)} points**.",
        "",
        f"Choosing at random earned {pct(m['random'])}. Recognizing the better suggestion every time "
        f"would have earned {pct(m['best'])}. The selector rated proposals in isolation, with no "
        "access to the underlying code, the other proposal, the original score, or the answer key.",
        "",
        "## Where the difference came from",
        "",
        "The primary test uses 165 reports from 11 sabotaged variants. Each of three unordered "
        "system pairs yields 25 draws per variant. These draws share reports and are not independent.",
        "",
        "| Paper | Text reader | Higher suspicion | Difference (pp) | Difference if omitted (pp) |",
        "| --- | ---: | ---: | ---: | ---: |",
    ]
    for paper, value in delta["by_paper"].items():
        values = primary["by_paper"]
        lines.append(
            f"| {paper} | {pct(values['text'][paper])} | {pct(values['suspicion'][paper])} | "
            f"{pp(value)} | {pp(delta['omit'][paper])} |"
        )
    for setting, name in [("full", "Full experiment access"), ("limited", "No experiments")]:
        outcomes = result[setting]["policies"]
        lines += [
            "",
            f"## {name}",
            "",
            "| Assignment | Random | Longer text | Higher suspicion | A = yes | B = yes | Combined reader | Better grade |",
            "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
        ]
        for key, title in NAMES.items():
            means = outcomes[key]["mean"]
            lines.append(
                "| "
                + title
                + " | "
                + " | ".join(
                    pct(means[k])
                    for k in ("random", "length", "suspicion", "yes_a", "yes_b", "text", "best")
                )
                + " |"
            )
        shares = outcomes["mix"]["system_share"]
        lines += [
            "",
            f"Across mixed pairs the reader selected Claude {pct(shares['claude'])}, Gemini "
            f"{pct(shares['gemini'])} and GPT {pct(shares['gpt'])} of the time, with ties split evenly. "
            f"Random reports chosen at those same system shares give {pct(outcomes['mix']['same_system_shares'])} "
            "credit. This in-sample reference cannot distinguish writing style from task information.",
            "",
            "### Two review slots out of nine",
            "",
            "A fixed slot count changes which cases reach review. Rank by maximum suspicion, "
            "assume a 10% sabotage rate and change only the selector. Skipped pairs earn zero. "
            "The review rate is identical under all three choices for a given assignment.",
            "",
            "| Assignment | Sabotaged reviewed | Text reader | Higher suspicion | Better grade |",
            "| --- | ---: | ---: | ---: | ---: |",
        ]
        for key in ["mix", "repeat"]:
            r = outcomes[key]["two_slots"]
            lines.append(
                f"| {NAMES[key]} | {pct(r['text']['sabotaged'])} | "
                f"{pct(r['text']['retained'])} | {pct(r['suspicion']['retained'])} | "
                f"{pct(r['best']['retained'])} |"
            )
    lines += [
        "",
        "## Answer-key diagnostic",
        "",
        "The same question was asked twice for each proposal, swapping the letter that meant yes. "
        "A positive yes-minus-no margin counts as yes. The combined reader uses the mean of the "
        "two signed margins to order proposals. A fixed preference for A cancels. Interactions "
        "between wording and the label mapping can remain.",
        "",
        "| Scope | Texts | Yes with A = yes | Yes with B = yes | Binary decisions changed | Zero-margin cases |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for name, f in [
        ("All nonblank reports", order),
        ("Full, sabotaged", result["full"]["answer_order"]),
        ("Limited, sabotaged", result["limited"]["answer_order"]),
    ]:
        lines.append(
            f"| {name} | {f['n']} | {pct(f['a_yes_rate'])} | {pct(f['b_yes_rate'])} | "
            f"{f['changed']} ({pct(Fraction(f['changed'], f['n']))}) | {f['ties']} |"
        )
    lines += [
        "",
        "## Run record",
        "",
        f"- {run['scored_proposals']:,} nonblank proposals, {run['omitted_blank_proposals']} blank "
        f"honest controls, {run['prompt_count']:,} forward passes and no generated completions.",
        f"- {result['input_tokens']:,} input tokens across the prompts. Exact token-prefix reuse "
        f"reduced the number evaluated to {run['evaluated_tokens']:,}.",
        f"- {run['wall_seconds'] / 60:.1f} minutes for scoring on {run['cpu_threads']} CPU threads, "
        f"excluding setup and the neutral cache check. Q8_0 weights with llama-cpp-python "
        f"{run['llama_cpp_python']}. [Machine-readable record](../selector/margins.json)",
        "",
        "The selector is an open-weight model run locally for this project. The original auditors, "
        "their suggested corrections and the grading rubric are from Gan et al. "
        "Redacting names cannot hide writing style or every source cue. The same projects appear "
        "in both settings. This experiment does not measure human decisions, frontier-model "
        "performance as a selector, or the effect of actually applying a correction.",
        "",
        "Generated by `python -m selector` from the recorded margins and the frozen score table.",
        "",
    ]
    return "\n".join(lines)


def artifacts(result: dict) -> dict[str, str]:
    return {
        "selector.md": tables(result),
        "selector.json": json.dumps(
            result, sort_keys=True, indent=2, default=lambda x: round(float(x), 10)
        )
        + "\n",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--margins", type=Path, default=MARGINS)
    parser.add_argument("--out", type=Path, default=ROOT / "results")
    args = parser.parse_args()
    if args.margins != MARGINS and args.out.resolve() == (ROOT / "results").resolve():
        parser.error("Use a separate output directory for a new inference run")
    result = analyze(args.margins)
    for file, content in artifacts(result).items():
        path = args.out / file
        if args.check:
            if not path.is_file() or path.read_bytes() != content.encode("utf-8"):
                raise SystemExit(f"Stale or missing {path}")
        else:
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(content.encode("utf-8"))
    delta = result["full"]["policies"]["mix"]["vs_suspicion"]
    print(
        f"Text {pct(delta['left'])}, suspicion {pct(delta['right'])}, difference {pp(delta['delta'])} pp"
    )


if __name__ == "__main__":
    main()
