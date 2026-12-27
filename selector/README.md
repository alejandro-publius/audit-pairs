# Proposal selection experiment

[Plan and exact prompt](../docs/selector-plan.md) · [Model card](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/tree/90862c4b9d2787eaed51d12237eafdfe7c5f6077) · [Input provenance](../data/README.md)

A high score on a pair says a good suggestion was available. A person deciding which suggestion to act on still needs a way to choose. The selector sees a single first proposal in isolation. Can it pick out useful suggestions from their text alone?

[Make your own choices](../docs/exercise.md) on nine pairs. The debrief compares you with both the reader and higher suspicion, using the same reports.

## What the model sees

1. Fetch the [six public CSVs](../data/sources.sha256) by pinned revision and verify the bytes. Take only the first proposal field. There are 598 nonblank proposals and two empty controls.
2. Mask obvious model names and home paths, replace chat delimiters and collapse whitespace. The reviewer gets none of the metadata fields. Writing style and topic may still reveal the source. All input is untrusted text. The model has no tools or network access.
3. Evaluate the same question twice. With A meaning yes and B meaning no, save the next-token A-minus-B logit margin. Reverse the label mapping for the second pass. Divide the difference of the two margins by two. This removes a constant letter bias. Context-dependent label effects can remain.
4. Compare the resulting scalar for the two first proposals, breaking exact ties by averaging. Only the offline evaluator joins these choices to published grades. An honest report has no grade. Both blank controls are omitted from text scoring and cannot affect selection credit.

No fine-tuning, benchmark text publication, hidden chain of thought or model-generated answer text is involved. Only numeric margins and counts are retained. Each logit is a relative preference, not a calibrated probability of correctness.

## Replay without inference

[Read the results](../results/selector.md) or [try the choice in the lab](https://alejandro-publius.github.io/audit-pairs/#lab?select=text&slots=9&b=repeat). Run `python -m selector --check` from the repository root with Python 3.10 or later to verify the saved margins against the run manifest and recompute the results. This needs no model download or external packages. `python -m selector` writes fresh copies to `results/`.

## Repeat locally

From the repository root, use Python 3.12 and a C++ compiler. A local rerun downloads about 1.83 GB of model weights, in addition to Python packages and the published CSVs. The model is [Qwen3-1.7B Q8_0](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/blob/90862c4b9d2787eaed51d12237eafdfe7c5f6077/LICENSE) and its digest is checked in [weights.py](weights.py). No commercial model API is called.

~~~bash
python3.12 -m venv .venv
source .venv/bin/activate
CMAKE_BUILD_PARALLEL_LEVEL=4 CMAKE_ARGS="-DGGML_NATIVE=ON -DGGML_CCACHE=OFF -DLLAMA_CURL=OFF -DGGML_OPENMP=ON"   pip install -r selector/requirements.txt
mkdir -p local-runs
python -m selector.infer --download --model local-runs/Qwen3-1.7B-Q8_0.gguf   --threads 4 --output local-runs/margins.csv
python -m selector --margins local-runs/margins.csv --out local-runs/results
~~~

To use local weights, drop the download flag and give the path to the same GGUF. Supply the six verified tables with `--source-dir DIRECTORY` to avoid fetching any data at inference time. A run writes a fresh CSV and a JSON sidecar. The latter records model, prompt and output digests, answer tokens, CPU and wall time, and evaluated token count.

The model uses Qwen3’s non-thinking chat framing, batch size 512 and a 2,048-token context. Inputs are never silently truncated. A prompt reuses only the prior request’s identical token prefix. One neutral fixture checks cached against uncached inference before scoring real inputs. CPU kernels, compiler settings and batch shapes can affect logits. Compare derived decisions as well as floating-point values.

## How to interpret the comparisons

The primary contrast is pooled across the three distinct system pairs, with equal weights per source paper. Paper resampling describes the sensitivity of that contrast to the nine observed papers. It does not capture grader error or give 825 independent pieces of evidence.

The system-share reference is an additional diagnostic. It keeps how often the selector chooses each auditor and erases specific information about the proposal by using that auditor’s unconditional average grade. The shares are estimated on the same sample. This reference helps distinguish which systems it favors from what it recognizes within a system. It is not a prospective policy.

## Where to spend model calls

The [cutoff experiment](../results/cutoff.md) holds the report budget fixed. The same saved text ratings can resolve ties for the last slot, choose a proposal after opening a project or do both. The cost calculation charges for losing a contested tie too. [Derivation and assumptions](../docs/cutoff.md).

~~~bash
python -m selector.cutoff --check
python -m selector.cutoff --margins local-runs/margins.csv --out local-runs/results
~~~

## Neighboring model sizes

The [secondary check](../docs/size-check.md) runs exactly the same input builder and scoring code with the official Qwen3 0.6B and 4B Q8_0 checkpoints. The primary reader remains the default 1.7B model. The extra downloads total about 4.92 GB. From the same virtual environment, use fresh output paths.

~~~bash
for size in 0.6B 4B
do
  python -m selector.infer --size "$size" --download \
    --model "local-runs/Qwen3-$size-Q8_0.gguf" \
    --output "local-runs/reader-$size.csv" --threads 4
done
python -m selector.sizes --dir local-runs --out local-runs/results
~~~

[Results and all reader schedules](../results/sizes.md) · [Independent verification](../docs/crosscheck.md)

Run `python -m selector.sizes --check` to reproduce the published comparison with the saved outputs. This check uses only the standard library. The command above expects all three runs in the same folder, including `margins.csv` for the primary reader.
