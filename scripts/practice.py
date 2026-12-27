"""Build the public toy exercise. No external or user-supplied records are accepted."""

from itertools import product

from audit_pairs.data import ROOT
from audit_pairs.pilot import ANSWERS, design, render, score


def practice() -> str:
    # A public fixed arrangement for this toy, never used by the pilot CLI.
    pairs = ROOT / "examples" / "pairs.csv"
    plan, public, _, _ = design(pairs, 3, "max", 42, 0, "a17d" * 8)
    results = {}
    # Use the real evaluator for all 64 answer sequences, including escalation
    # bounds. The toy alone includes this lookup so it can grade offline.
    for choices in product(("first", "second", "neither", "escalate"), repeat=3):
        response = {
            "format": ANSWERS,
            "packet": public["packet"],
            "answers": [
                {"position": i, "choice": v, "elapsed_ms": 0} for i, v in enumerate(choices, 1)
            ],
        }
        result = score(pairs, plan, response, ROOT / "examples" / "grades.csv")
        if (
            result["score"]["sabotaged"] != 4
            or result["score"]["sabotaged_review_rate"] != 0.5
            or result["higher_suspicion_credit"] != 0.375
            or result["score"]["routed_ceiling"] != 0.5
        ):
            raise ArithmeticError("Update the synthetic case explanations before building")
        results["-".join(choices)] = [float(x) for x in result["score"]["selected_credit"]]
    public["practice"] = results
    return render(public, (ROOT / "scripts" / "feedback.html").read_text(encoding="utf-8"))


if __name__ == "__main__":
    out = ROOT / "web" / "dist" / "practice.html"
    out.parent.mkdir(exist_ok=True, parents=True)
    out.write_text(practice(), encoding="utf-8")
