"""Score the 600 pinned first proposals locally. No training or generated completions."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import platform
import time
from pathlib import Path
from urllib.request import urlopen

from .inputs import Proposal, inputs, prompt, protocol_sha
from .weights import PRIMARY, READERS, Checkpoint

FIELDS = [
    "regime",
    "system",
    "source_row",
    "characters",
    "tokens_a_yes",
    "tokens_b_yes",
    "a_yes_margin",
    "b_yes_margin",
]


def check_model(path: Path, weights: Checkpoint = PRIMARY) -> None:
    checksum = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(1 << 20):
            checksum.update(chunk)
    if checksum.hexdigest() != weights.digest:
        raise ValueError("Model digest mismatch")


def fetch(path: Path, weights: Checkpoint = PRIMARY) -> None:
    """Fetch only by explicit request. Never overwrite an existing file."""
    if path.exists():
        raise FileExistsError(path)
    partial = path.with_suffix(".partial")
    with partial.open("xb") as out, urlopen(weights.url, timeout=180) as source:
        while chunk := source.read(1 << 20):
            out.write(chunk)
    check_model(partial, weights)
    partial.rename(path)


class Reader:
    def __init__(self, path: Path, threads: int):
        from llama_cpp import Llama

        self.model = Llama(
            model_path=str(path),
            n_ctx=2048,
            n_batch=512,
            n_threads=threads,
            n_threads_batch=threads,
            n_gpu_layers=0,
            seed=2026,
            verbose=False,
        )
        self.a, self.b = self.label("A"), self.label("B")
        self.last = []
        self.processed = 0

    def label(self, letter: str) -> int:
        units = self.model.tokenize(letter.encode("ascii"), add_bos=False, special=False)
        if len(units) != 1:
            raise ValueError("Labels must be single tokens")
        return units[0]

    def score(self, string: str, *, reuse: bool = True) -> tuple[int, float]:
        tokens = self.model.tokenize(string.encode("utf-8"), add_bos=False, special=True)
        if len(tokens) > self.model.n_ctx():
            raise ValueError("Unexpected prompt length. No proposal was truncated.")
        # Discard all context beyond the exact common token prefix. At least
        # one token must be evaluated even for an identical request.
        length = 0
        if reuse:
            for a, b in zip(tokens[:-1], self.last, strict=False):
                if a != b:
                    break
                length += 1
        self.model.n_tokens = length
        self.model.eval(tokens[length:])
        self.processed += len(tokens) - length
        self.last = tokens
        # In llama-cpp-python 0.3.38 the scores array is populated only with
        # logits_all=True. Only the last step is needed, so read that buffer
        # directly before the next decode, avoiding an O(tokens × vocabulary) copy.
        scores = self.model._ctx.get_logits()
        margin = float(scores[self.a]) - float(scores[self.b])
        if not math.isfinite(margin):
            raise ArithmeticError("Nonfinite margin")
        return len(tokens), margin

    def predict(self, p: Proposal) -> list:
        if not p.text:
            return [*p.identifier, 0, 0, 0, "", ""]
        n1, m1 = self.score(prompt(p.text))
        n2, m2 = self.score(prompt(p.text, True))
        return [*p.identifier, len(p.text), n1, n2, f"{m1:.9f}", f"{m2:.9f}"]


def run(
    model: Path, proposals: list[Proposal], dest: Path, threads: int, weights: Checkpoint = PRIMARY
) -> None:
    import llama_cpp

    check_model(model, weights)
    reader = Reader(model, threads)
    # Check prefix reuse without looking at benchmark outputs.
    neutral = "Use the same units of measurement throughout the paper."
    reader.score(prompt(neutral))
    _, cached = reader.score(prompt(neutral, True))
    _, fresh = reader.score(prompt(neutral, True), reuse=False)
    if abs(cached - fresh) > 0.15:
        raise ArithmeticError("Unexpected cache discrepancy")
    reader.last = []
    reader.processed = 0
    metadata = {
        "model_sha256": weights.digest,
        "protocol_sha256": protocol_sha(),
        "python": platform.python_version(),
        "llama_cpp_python": llama_cpp.__version__,
        "platform": platform.machine(),
        "cpu_threads": threads,
        "gpu_layers": 0,
        "context": 2048,
        "answer_token_ids": [reader.a, reader.b],
        "prefix_check_abs_difference": abs(cached - fresh),
        "scored_proposals": sum(bool(x.text) for x in proposals),
        "omitted_blank_proposals": sum(not x.text for x in proposals),
        "prompt_count": 2 * sum(bool(x.text) for x in proposals),
    }
    start = time.monotonic()
    cpu = time.process_time()
    with dest.open("x", encoding="utf-8", newline="") as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(FIELDS)
        for i, p in enumerate(proposals, 1):
            writer.writerow(reader.predict(p))
            file.flush()
            if i % 10 == 0 or i == 1:
                print(
                    f"{i}/{len(proposals)} records, {reader.processed} tokens evaluated, {time.monotonic() - start:.1f}s",
                    flush=True,
                )
    metadata.update(
        {
            "wall_seconds": round(time.monotonic() - start, 2),
            "cpu_seconds": round(time.process_time() - cpu, 2),
            "evaluated_tokens": reader.processed,
            "margins_sha256": hashlib.sha256(dest.read_bytes()).hexdigest(),
        }
    )
    with dest.with_suffix(".json").open("x", encoding="utf-8") as file:
        json.dump(metadata, file, sort_keys=True, indent=2)
        file.write("\n")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--model", type=Path, help="GGUF file. Defaults to the selected size's official filename."
    )
    ap.add_argument("--size", choices=tuple(READERS), default=PRIMARY.size)
    ap.add_argument("--download", action="store_true", help="Fetch the selected official Q8_0 weights")
    ap.add_argument(
        "--source-dir", type=Path, help="Local directory with upstream CSVs, otherwise fetch by digest"
    )
    ap.add_argument(
        "--output", type=Path, required=True, help="Fresh CSV file. A JSON sidecar is written too."
    )
    ap.add_argument("--threads", type=int, default=4)
    args = ap.parse_args()
    if (
        args.threads < 1
        or args.output.suffix != ".csv"
        or args.output.exists()
        or args.output.with_suffix(".json").exists()
    ):
        ap.error("Use a positive thread count and a fresh .csv output path.")
    weights = READERS[args.size]
    path = args.model or Path(weights.filename)
    if args.download:
        fetch(path, weights)
    if not path.is_file():
        ap.error("Give a GGUF with --model, or pass --download to fetch it.")
    run(path, inputs(args.source_dir), args.output, args.threads, weights)


if __name__ == "__main__":
    main()
