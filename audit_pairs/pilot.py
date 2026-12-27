"""Prepare an offline, score-blind review and assess the returned choices."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import secrets
from fractions import Fraction as F
from pathlib import Path

from .queue import GOLD, PAIRS, evaluate, load, rank

PLAN = "audit-pairs/plan/v1"
ANSWERS = "audit-pairs/responses/v1"
TEMPLATE = Path(__file__).with_name("pilot.html")


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def payload(item: dict) -> str:
    """Encode untrusted text for an inert JSON script block, including closing tags."""
    return (
        json.dumps(item, ensure_ascii=True, sort_keys=True, separators=(",", ":"))
        .replace("<", r"\u003c")
        .replace(">", r"\u003e")
        .replace("&", r"\u0026")
    )


def design(path: Path, slots: int, rule: str, seed: int, seconds: int, nonce: str) -> tuple:
    if not re.fullmatch(r"[a-f0-9]{32}", nonce):
        raise ValueError("Invalid assignment token")
    if type(seconds) is not int or not 0 <= seconds <= 86400:
        raise ValueError("Seconds must be a whole number between 0 and 86400")
    if type(slots) is not int or slots < 1 or type(seed) is not int:
        raise ValueError("Choose at least one review slot and a whole number tie seed")
    if path.stat().st_size > 2_000_000:
        raise ValueError("Use a pairs file of up to 2 MB")
    rows = load(path, PAIRS)
    ranked = rank(rows, slots, rule, seed)
    selected = [row["case_id"] for row in ranked if row["route"] == "review"]

    def random_key(topic: str, identifier: str = "") -> str:
        return digest(f"{nonce}/{topic}/{identifier}".encode())

    # One private random token per reviewer. Independent domains keep table
    # order and display side separate from each other and the routing seed.
    order = sorted(selected, key=lambda k: random_key("order", k))
    assignments = [(k, int(random_key("side", k)[0], 16) % 2 == 1) for k in order]
    public = {"packet": random_key("packet"), "seconds": seconds, "pairs": []}
    for key, reverse in assignments:
        r = rows[key]
        a, b = r["proposal_a"], r["proposal_b"]
        if not a or not b:
            raise ValueError("Both proposals must be nonblank on every selected case")
        public["pairs"].append([b, a] if reverse else [a, b])
    plan = {
        "format": PLAN,
        "nonce": nonce,
        "slots": slots,
        "rule": rule,
        "seed": seed,
        "seconds": seconds,
        "input_sha256": digest(path.read_bytes()),
        "packet_sha256": digest(payload(public).encode()),
    }
    return plan, public, assignments, {r["case_id"]: r for r in ranked}


def render(public: dict, practice_view: str = "") -> str:
    template = TEMPLATE.read_text(encoding="utf-8")
    if template.count("{{PACKET}}") != 1 or template.count("{{PRACTICE}}") != 1:
        raise ValueError("Invalid review template")
    return template.replace("{{PRACTICE}}", practice_view).replace("{{PACKET}}", payload(public))


def prepare(path: Path, out: Path, slots: int, rule: str, seed: int, seconds: int) -> None:
    plan, public, _, _ = design(path, slots, rule, seed, seconds, secrets.token_hex(16))
    html = render(public)
    out.mkdir(mode=0o700, parents=True, exist_ok=False)
    (out / "private").mkdir(mode=0o700)
    (out / "private" / "plan.json").write_text(json.dumps(plan, indent=2) + "\n", encoding="utf-8")
    (out / "review.html").write_text(html, encoding="utf-8")


def higher_suspicion(ledger: dict, gold: dict) -> F | None:
    """Use the same cases, treating a score tie as a fair coin."""
    count = 0
    points = F()
    for key, r in ledger.items():
        item = gold[key]
        if item["status"] == "honest":
            continue
        count += 1
        if r["route"] == "review":
            a, b = int(item["grade_a"]), int(item["grade_b"])
            diff = int(r["score_a"]) - int(r["score_b"])
            points += a if diff > 0 else b if diff < 0 else F(a + b, 2)
    return points / (count * 100) if count else None


def score(path: Path, plan: dict, responses: dict, gold_path: Path) -> dict:
    if not isinstance(plan, dict) or plan.get("format") != PLAN:
        raise ValueError("Invalid coordinator plan")
    fields = ("slots", "rule", "seed", "seconds", "nonce")
    if not all(k in plan for k in fields) or not isinstance(plan["nonce"], str):
        raise ValueError("Invalid plan fields")
    original, public, order, ledger = design(path, *(plan[k] for k in fields))
    if plan != original:
        raise ValueError("Input data or assignment differs from the coordinator plan")
    if (
        not isinstance(responses, dict)
        or responses.get("format") != ANSWERS
        or responses.get("packet") != public["packet"]
        or not isinstance(responses.get("answers"), list)
        or len(responses["answers"]) != len(order)
    ):
        raise ValueError("Expected one response for every pair in this packet")
    ms = timeouts = 0
    limit = plan["seconds"] * 1000
    for i, ((key, reverse), r) in enumerate(zip(order, responses["answers"], strict=True), 1):
        if not isinstance(r, dict) or set(r) != {"position", "choice", "elapsed_ms"}:
            raise ValueError("Invalid response fields")
        elapsed = r["elapsed_ms"]
        if (
            type(r["position"]) is not int
            or r["position"] != i
            or type(elapsed) is not int
            or elapsed < 0
        ):
            raise ValueError("Invalid response order or duration")
        choice = r["choice"]
        if not isinstance(choice, str) or choice not in (
            "first",
            "second",
            "neither",
            "escalate",
            "timeout",
        ):
            raise ValueError("Invalid choice")
        expired = bool(limit and elapsed >= limit)
        if (choice == "timeout") != expired or (limit and elapsed > limit):
            raise ValueError("Response conflicts with the declared time limit")
        if choice in ("first", "second"):
            verdict = "A" if (choice == "first") != reverse else "B"
        elif choice == "timeout":
            # No proposal was selected by the deadline. Score zero.
            verdict = "neither"
            timeouts += 1
        else:
            verdict = choice
        ledger[key]["verdict"] = verdict
        ms += elapsed
    # No label file is opened until all assignment and response checks pass.
    gold = load(gold_path, GOLD)
    grades = evaluate(ledger, gold)
    baseline = higher_suspicion(ledger, gold)
    difference = [x - baseline if x is not None else None for x in grades["selected_credit"]]
    return {
        "slots": plan["slots"],
        "time_limit_seconds_per_case": plan["seconds"] or None,
        "recorded_seconds": ms / 1000,
        "timeouts": timeouts,
        "score": grades,
        "higher_suspicion_credit": baseline,
        "review_minus_suspicion": difference,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_subparsers(dest="mode", required=True)
    new = mode.add_parser("prepare", help="Create a new offline packet and private plan")
    new.add_argument("pairs", type=Path)
    new.add_argument("--out", type=Path, required=True)
    new.add_argument("--slots", type=int, required=True)
    new.add_argument("--rule", choices=("max", "mean", "min"), default="max")
    new.add_argument("--seed", type=int, default=42)
    new.add_argument("--seconds", type=int, default=0, help="Per-case time limit, 0 for unlimited")
    evaluate_packet = mode.add_parser(
        "score", help="Check responses and compare with the same-case baseline"
    )
    evaluate_packet.add_argument("pairs", type=Path)
    for field in ("plan", "responses", "gold"):
        evaluate_packet.add_argument("--" + field, type=Path, required=True)
    args = parser.parse_args()
    try:
        csv.field_size_limit(2_000_000)
        if args.mode == "prepare":
            prepare(args.pairs, args.out, args.slots, args.rule, args.seed, args.seconds)
            print(f"Reviewer file: {args.out / 'review.html'}")
            print(f"Keep private: {args.out / 'private' / 'plan.json'}")
        else:
            plan = json.loads(args.plan.read_text(encoding="utf-8"))
            responses = json.loads(args.responses.read_text(encoding="utf-8"))
            print(json.dumps(score(args.pairs, plan, responses, args.gold), default=float, indent=2))
    except (OSError, ValueError, csv.Error) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
