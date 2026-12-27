"""Generate exact Python reference cases for the independent browser implementation."""

import json
from fractions import Fraction as F
from pathlib import Path

from audit_pairs.batch import batch_curve
from audit_pairs.budget import distribution, evaluate
from audit_pairs.data import read_scores


def main():
    panels = read_scores()
    rows = []
    for regime in panels:
        for policy in ("mix", "repeat", "gemini+gemini", "claude+gpt"):
            for rule, mode, budget, prior in [
                ("max", "rubric", 25, 10),
                ("min", "full_credit", 45, 50),
                ("mean", "any_credit", 3, 1),
                ("mean", "rubric", 85, 25),
            ]:
                groups = distribution(panels[regime], policy, rule, mode)
                result = evaluate(groups, F(budget, 100), F(prior, 100))
                rows.append(
                    dict(
                        regime=regime,
                        policy=policy,
                        rule=rule,
                        mode=mode,
                        budget=budget,
                        prior=prior,
                        expected=result,
                    )
                )
    fixed = []
    for regime, panel in panels.items():
        for policy in ("mix", "repeat", "gemini+gemini", "claude+gpt"):
            for rule, mode, selection, prior in [
                ("max", "rubric", "best", 10),
                ("mean", "full_credit", "suspicion", 50),
                ("min", "any_credit", "random", 1),
            ]:
                groups = distribution(panel, policy, rule, mode, selection)
                curve = batch_curve(groups, F(prior, 100))
                fixed.append(
                    dict(
                        regime=regime,
                        policy=policy,
                        rule=rule,
                        mode=mode,
                        selection=selection,
                        prior=prior,
                        expected=dict(curve=[r["mean"] for r in curve], by_paper=curve[2]["by_paper"]),
                    )
                )
    path = Path(__file__).resolve().parents[1] / "web" / "reference.json"
    path.write_text(
        json.dumps({"threshold": rows, "fixed": fixed}, default=float, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
