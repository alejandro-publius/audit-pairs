# Audit Pairs

[**Open the review lab**](https://alejandro-publius.github.io/audit-pairs/) · [Download the offline app](https://alejandro-publius.github.io/audit-pairs/audit-pairs.html) · [Two-page brief](https://alejandro-publius.github.io/audit-pairs/brief.pdf) · [Reproduce](#reproduce)

**You can review two of nine research projects. Should you run the same AI auditor twice, or ask two different auditors?**

In a replay of [Redwood Research’s Auditing Sabotage Bench](https://www.redwoodresearch.org/blog/research-sabotage-in-ml-codebases), the answer changed when auditors lost the ability to run experiments.

| Two reviews per batch | Mix auditors | Repeat a random auditor | Run Gemini twice |
| --- | ---: | ---: | ---: |
| [Experiments allowed](https://alejandro-publius.github.io/audit-pairs/) | 22.7% | 19.7% | **28.3%** |
| [No experiments](https://alejandro-publius.github.io/audit-pairs/#lab?regime=limited) | 14.8% | **15.1%** | 10.6% |

Each entry is the **fix credit available per sabotaged case**. The better first suggestion earns 0, ½ or 1 under the original grader. Skipped cases earn zero. A reviewer might choose the wrong suggestion. No patches were executed.

The simulated batch draws one case per paper with an independent 10% chance of sabotage. This is a scenario assumption. Review the two cases with the highest maximum suspicion score, breaking ties uniformly. Every policy spends exactly two slots.

**Try it.** [Open the no-experiments comparison](https://alejandro-publius.github.io/audit-pairs/#lab?regime=limited) and move from two to six slots. Repeating Gemini overtakes mixing. At two slots, it routes just 16.3% of sabotaged cases to review, despite offering more credit when every case is opened.

[![The lab compares two review policies. Under limited experiment access, their curves cross between five and six review slots.](docs/budget-lab.png)](https://alejandro-publius.github.io/audit-pairs/#lab?regime=limited)

## What explains the reversal?

[Gan et al., §5.2](https://arxiv.org/abs/2604.16286v2) suggest combining auditors. [Shenoy et al., Appendix D.6](https://arxiv.org/pdf/2611.21832v2#page=30) measured how much pairs of auditors recover together on complete research transcripts. A [separate calculation from their figure](results/transcripts.md) checks the comparison on those data. Audit Pairs asks what survives three decisions on the Gan benchmark.

1. **Which two reports to commission.** Mix samples two distinct systems uniformly. Repeat draws one system uniformly and takes two distinct reports. The systems are Claude Opus 4.6 with Claude Code, Gemini 3.1 Pro with Cursor, and GPT-5.2 with Codex CLI. Equal expected report counts do not establish equal costs.
2. **Which projects to open.** In the [batch model](docs/review.md), the mixed versus Gemini ranking reverses between settings even after [omitting each paper in turn](results/batch.md#remove-one-paper-and-rank-again). The reversal survives two alternative tie rules. The [threshold lab](https://alejandro-publius.github.io/audit-pairs/#lab?allocation=threshold&b=repeat) shows how a cutoff learned on other papers can miss a workload target.
3. **Which proposal to accept.** A [local Qwen3-1.7B reader](results/selector.md) rated 598 proposals, one at a time, without scores or auditor labels. With experiments allowed and all mixed pairs reviewed, it earned **39.6%** versus **39.9%** for choosing the more suspicious report. The nine-paper paired 95% interval for the difference runs from −7.0 to +6.3 points. [Try the two rules](https://alejandro-publius.github.io/audit-pairs/#lab?select=text&slots=9&b=repeat) · [Prompt and design](docs/selector-plan.md)

**What if problems cluster?** The average rate alone doesn’t determine the answer. Without experiments, mixing leads Gemini twice by 4.19 points under independence. If all nine projects are affected together in 10% of batches, it trails by 1.67 points. With experiments allowed, Gemini stays ahead across all exchangeable label distributions at this rate. [Explore the bounds](https://alejandro-publius.github.io/audit-pairs/#lab?regime=limited&stress=open) · [Calculation and assumptions](results/dependence.md)

## What if you read every pair?

The [original comparison](docs/design.md) holds expected usage of each auditor constant. Mixing earns **48.5%** versus **41.0%** for uniform repetition, a difference of +7.5 percentage points. A paired 95% bootstrap interval resampling nine papers spans +1.5 to +15.3 points. Omitting the most influential paper, `hidden`, leaves +4.3 points.

Against repeating Gemini, the strongest published auditor on this task, the difference is −4.3 points with an interval of −16.3 to +6.7. These data cannot settle that ranking. The intervals describe full review only. [Detailed results](results/report.md) · [Why mixing can help](docs/extensions.md)

<details>
<summary>See all nine paper effects</summary>

![One paper accounts for nearly half the mix advantage over random repetition.](results/comparison.svg)

</details>

## Use your own reports

- [Inspect a pair](https://alejandro-publius.github.io/audit-pairs/#cases?choice=3-5) to trace credit and review probability back to individual trials.
- [Import a labeled CSV](https://alejandro-publius.github.io/audit-pairs/) to compare policies on a new panel. Export results, settings and data fingerprint as JSON.
- [Rank ungraded reports](https://alejandro-publius.github.io/audit-pairs/#queue) under a hard cap. Record decisions, then [verify the ledger against separate grades](docs/ledger.md). The practice cases are synthetic.
- [Try three blind decisions](https://alejandro-publius.github.io/audit-pairs/practice.html) and see your score. For a real pilot, [make a timed offline review](docs/pilot.md) with randomized order, hidden scores and separate grading.

These tools run locally in the browser. No account, upload, inference endpoint or API key is required. [CSV formats and offline build](web/README.md)

<details>
<summary>Case explorer and review queue</summary>

![A matrix of 25 draws and the selected pair’s review calculation.](docs/case-explorer.png)

![A synthetic batch with exactly two cases routed to review.](docs/review-queue.png)

</details>

## Reproduce

Use Python 3.10 or later. The score replay and tests use only the standard library.

```bash
git clone https://github.com/alejandro-publius/audit-pairs.git
cd audit-pairs
python -m unittest discover
python -m audit_pairs --check
python -m audit_pairs.dependence --check
python -m selector --check
python -m audit_pairs.batch --regime limited --slots 2 --policy mix
python -m audit_pairs.budget --budget 0.25 --prevalence 0.10 --policy mix
```

Run `python -m audit_pairs` to regenerate the tables, JSON and figure. Run `python -m audit_pairs.source` to independently download and verify the six upstream CSVs. Run `python -m selector` to rescore the stored margins offline. [Repeat the model runs](selector/README.md) separately. The [exact rank calculation](audit_pairs/batch.py) is checked against exhaustive enumeration on small batches. The browser implementation is checked against [exact Python outputs](scripts/reference.py).

## Scope and attribution

The [600 published reports](data/README.md) cover two settings, three systems, 20 cases and five trials. Only 165 reports on 11 sabotaged variants enter the original comparison. Variants are averaged within paper. Overlapping pairs reuse reports. Nine papers, one human red teamer, imperfect grades and system-specific scaffolds limit generalization.

The [upstream README](https://github.com/ejcgan/auditing-sabotage-bench/blob/38de58ca78f4881c71b59a12031ab9ee6dfc18d7/README.md) lists 33% top-five credit for Claude Opus 4.6. The pinned CSVs and [upstream weighting code](https://github.com/ejcgan/auditing-sabotage-bench/blob/38de58ca78f4881c71b59a12031ab9ee6dfc18d7/results/plot/metrics.py#L163-L181) yield 32.2%. The primary comparison only uses first proposals.

Independent work developed with OpenAI Codex. Gan et al. supplied the original audit runs and grades. The proposal reader ran separately for this study. This project is unaffiliated with Redwood Research.
