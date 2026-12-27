# Audit Pairs

**Should you run one AI auditor twice or ask two different auditors?**

With two reports and room to read one proposed fix from each, mixing auditors earned **48.5%** of possible fix credit. Repeating a randomly chosen auditor earned **41.0%**. Repeating Gemini 3.1 Pro, the strongest published auditor, earned **52.8%**. The choice of baseline changes the conclusion.

[Results and sensitivity checks](results/report.md) · [Study design](docs/design.md) · [Code and data provenance](data/README.md)

![Mixing beats random repetition, but one of nine papers accounts for nearly half the gap.](results/comparison.svg)

## What counts as success?

Imagine a researcher checking whether an AI-generated research result can be trusted. Two auditors submit reports. How often do the proposals in front of the researcher actually address the underlying problem?

[Gan et al.](https://arxiv.org/abs/2604.16286v2) suggest combining auditors in §5.2 of *Auditing Sabotage Bench*. This independent follow-up replays their released reports. It holds expected auditor usage constant and changes **which reports are paired**.

- **Repeat** draws one of three systems uniformly, then two distinct reports from that system on the same case.
- **Mix** draws two different systems uniformly, then one report from each on the same case.

The better first suggestion earns 0, ½ or 1 according to the benchmark grader. This is the credit **available** to a reviewer who recognizes the better fix. No fixes were executed here. The [selection check](results/report.md#selecting-just-one-suggestion-exploratory) drops mixed credit to 39.9% when the reviewer always chooses the more suspicious report.

## How strong is the result?

The full-experiment difference is **+7.5 percentage points** against uniform repetition. A paired 95% bootstrap interval across nine papers runs from +1.5 to +15.3 points. Dropping the most influential paper, `hidden`, leaves +4.3 points. Against repeating Gemini, the difference is **−4.3 points**, with an interval of −16.3 to +6.7. These data leave the ranking of those two strategies unresolved.

On `hidden`, Gemini finds the issue in every first suggestion. The other two auditors never do. A mixed pair includes Gemini two-thirds of the time, versus one-third under uniform repetition. That one paper accounts for almost half the average gain. [Why the arithmetic matters](docs/extensions.md)

How many grades would have to change to erase a lead? With full experiment access, it takes at least **10 of 165** first-proposal grades to erase the advantage of mixing over uniform repetition. **Two** well-chosen changes can erase Gemini’s lead over mixing. This [worst-case check](docs/regrading.md) allows any replacement grade and gives no evidence that the original grades are wrong.

## Reproduce locally

Python 3.10+ with the standard library. The committed analysis runs offline.

```bash
git clone https://github.com/alejandro-publius/audit-pairs.git
cd audit-pairs
python -m unittest discover
python -m audit_pairs --check
```

Run `python -m audit_pairs` to regenerate the [tables](results/report.md), [JSON](results/summary.json) and figure. To independently fetch and verify the six upstream CSVs, run `python -m audit_pairs.source`.

## Scope and attribution

The 600 released reports cover two settings, three auditor systems and five trials on 20 cases. Only 165 reports on 11 sabotaged variants enter the primary comparison. The honest controls measure review workload. Variants are averaged within their source paper. The analysis enumerates all eligible pairs and resamples whole papers together.

The results depend on one human red teamer, nine papers, the original graders and each model’s agent scaffold. Review time and inference costs were not logged here. The study cannot establish real-world sabotage rates or prove a system’s intent.

The [upstream README](https://github.com/ejcgan/auditing-sabotage-bench/blob/38de58ca78f4881c71b59a12031ab9ee6dfc18d7/README.md) lists 33% top-five credit for Claude Opus 4.6. The pinned CSVs and [upstream weighting code](https://github.com/ejcgan/auditing-sabotage-bench/blob/38de58ca78f4881c71b59a12031ab9ee6dfc18d7/results/plot/metrics.py#L163-L181) give 32.2%. This analysis uses the released rows. The main comparison only uses first proposals.

Developed with OpenAI Codex. All model runs and labels are from [Auditing Sabotage Bench](https://www.redwoodresearch.org/blog/research-sabotage-in-ml-codebases). This project is independent of Redwood Research.
