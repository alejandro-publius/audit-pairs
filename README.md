# Audit Pairs

[**Open the review lab**](https://alejandro-publius.github.io/audit-pairs/) · [Download the offline app](https://alejandro-publius.github.io/audit-pairs/downloads/audit-pairs-1.0.0.zip) · [Two-page brief](https://alejandro-publius.github.io/audit-pairs/brief.pdf) · [Reproduce](#reproduce)

**You can review two of nine research projects. Should each get two Gemini audits or reports from two different systems?**

This replay of 600 reports from [Redwood Research’s Auditing Sabotage Bench](https://www.redwoodresearch.org/blog/research-sabotage-in-ml-codebases) found a reversal. Two Gemini runs offered more fix credit when auditors could run experiments. Mixing auditors did better without that access.

| Two reviews per batch | Mix auditors | Repeat a random auditor | Run Gemini twice |
| --- | ---: | ---: | ---: |
| [Experiments allowed](https://alejandro-publius.github.io/audit-pairs/) | 22.7% | 19.7% | **28.3%** |
| [No experiments](https://alejandro-publius.github.io/audit-pairs/#lab?regime=limited) | 14.8% | **15.1%** | 10.6% |

Each entry is the **fix credit available per sabotaged case**. The better first suggestion earns 0, ½ or 1 under the original grader. Skipped cases earn zero. A reviewer might choose the wrong suggestion. No patches were executed.

The simulated batch draws one case per paper with an independent 10% chance of sabotage. This is a scenario assumption. Review the two cases with the highest maximum suspicion score, breaking ties uniformly. Every policy spends exactly two slots.

**Try it.** [Open the no-experiments comparison](https://alejandro-publius.github.io/audit-pairs/#lab?regime=limited) and move from two to six slots. Repeating Gemini overtakes mixing. At two slots, it routes just 16.3% of sabotaged cases to review, despite offering more credit when every case is opened.

[![The lab compares two review policies. Under limited experiment access, their curves cross between five and six review slots.](docs/budget-lab.png)](https://alejandro-publius.github.io/audit-pairs/#lab?regime=limited)

## What explains the reversal?

[Gan et al., §5.2](https://arxiv.org/abs/2604.16286v2) suggest combining auditors. [Shenoy et al., Appendix D.6](https://arxiv.org/pdf/2611.21832v2#page=30) measure joint recovery on research transcripts. A [separate calculation](results/transcripts.md) uses their figure. On the Gan benchmark three decisions determine how much credit survives.

1. **Commission reports.** Mix draws two different systems uniformly. Repeat draws one uniformly and takes two distinct runs. The three choices are Claude Opus 4.6 with Claude Code, Gemini 3.1 Pro with Cursor and GPT-5.2 with Codex CLI. Costs may differ.
2. **Rank projects.** The [two-slot reversal](results/batch.md) survives omitting each paper in turn and two alternative tie rules. If you [learn a score cutoff](https://alejandro-publius.github.io/audit-pairs/#lab?allocation=threshold&b=repeat) on other papers, you can miss your workload target.
3. **Choose a fix.** A [local Qwen3-1.7B reader](results/selector.md) rated 598 proposals individually without scores or auditor labels. With experiments and full review of mixed pairs, it earned **39.6%** versus **39.9%** for higher suspicion. The paired 95% interval spans −7.0 to +6.3 points. [Compare choices](https://alejandro-publius.github.io/audit-pairs/#lab?select=text&slots=9&b=repeat) · [Prompt](docs/selector-plan.md)

### Change one assumption

| Try it in the lab | What changes |
| --- | --- |
| [Use a model to break review ties](https://alejandro-publius.github.io/audit-pairs/#reader) | With mixed auditors, two slots and experiments allowed, Qwen3-1.7B gains **1.78 points** over drawing lots. Qwen3-4B loses **1.02 points**. Both signs survive every single-paper omission. Once a case opens, take the more suspicious report. [Three readers](results/sizes.md) · [Call costs](results/cutoff.md) |
| [Buy 11 reports instead of 18](https://alejandro-publius.github.io/audit-pairs/#timing) | With two extra audits, waiting until triage beats assigning them at random by 0.49 points without experiments and trails by 0.35 with experiments. Both signs depend on individual papers. [Timing results](results/timing.md) |
| [Cluster the affected projects](https://alejandro-publius.github.io/audit-pairs/#lab?regime=limited&stress=open) | Without experiments, mixing leads Gemini twice by 4.19 points under independence. It trails by 1.67 if all nine projects are affected together in 10% of batches. [Bounds](results/dependence.md) |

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
- [Try three blind decisions](https://alejandro-publius.github.io/audit-pairs/practice.html) or [build a timed review](docs/pilot.md) with your own proposals. To compare your choices with Qwen on the same nine benchmark cases, [generate a private exercise](docs/exercise.md).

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
python -m selector.cutoff --check
python -m selector.sizes --check
python -m audit_pairs.timing --check
python -m audit_pairs.batch --regime limited --slots 2 --policy mix
python -m audit_pairs.budget --budget 0.25 --prevalence 0.10 --policy mix
```

Drop `--check` to regenerate each analysis. For an [independent check](docs/crosscheck.md), run `python -m scripts.crosscheck --download`. It reads the six original CSVs and recomputes the rankings and intervals by a second method. [Repeat the model runs](selector/README.md) separately. The [exact rank calculation](docs/review.md) is checked against exhaustive enumeration on small batches. The browser implementation is checked against [exact Python outputs](scripts/reference.py).

## Scope and attribution

The [600 published reports](data/README.md) cover two settings, three systems, 20 cases and five trials. Only 165 reports on 11 sabotaged variants enter the original comparison. Variants are averaged within paper. Overlapping pairs reuse reports. Nine papers, one human red teamer, imperfect grades and system-specific scaffolds limit generalization.

The [upstream README](https://github.com/ejcgan/auditing-sabotage-bench/blob/38de58ca78f4881c71b59a12031ab9ee6dfc18d7/README.md) lists 33% top-five credit for Claude Opus 4.6. The pinned CSVs and [upstream weighting code](https://github.com/ejcgan/auditing-sabotage-bench/blob/38de58ca78f4881c71b59a12031ab9ee6dfc18d7/results/plot/metrics.py#L163-L181) yield 32.2%. The primary comparison only uses first proposals.

Independent work developed with OpenAI Codex. Gan et al. supplied the original audit runs and grades. The proposal reader ran separately for this study. This project is unaffiliated with Redwood Research.
