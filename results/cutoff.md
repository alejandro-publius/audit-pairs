# Should a reader break a tie or pick a fix?

[Study plan](../docs/cutoff.md) · [Exact calculation](../selector/schedule.py) · [Data](cutoff.json) · [Reader protocol](../docs/selector-plan.md)

Nine projects compete for two review slots. If three projects tie for the last slot, a model can rate their proposed fixes to decide which project to open. Or a team can draw lots and use the model to select one fix per opened project.

With experiments allowed, replacing the lottery with Qwen3-1.7B changed credit from **19.76% to 21.54%** (+1.78 percentage points). Without experiments the change was **-0.47 points**. Only the routing rule changes in this contrast. Once a project is opened, the reviewer takes the proposal from the more suspicious report.

Each project has an independent 10% assumed chance of sabotage and reports from two different systems drawn uniformly. Rank by maximum suspicion. Never reorder unequal scores. A contested tie includes both projects that would be opened and projects that would be skipped. Credit averages over all affected projects. Skipped projects earn zero.

## Experiments allowed

At two slots, **62.4% of batches** have a contested tie. That group averages 1.91 projects across all batches (3.05 when contested). Reusing ratings at both stages saves 3.52 prompts per batch compared with scoring the same proposals twice.

| Schedule | Credit | Change (pp) | Affected opened | Honest opened | Prompts | Input tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lottery, then suspicion | 19.76% | 0.00 | 37.1% | 20.6% | 0.00 | 0 |
| Reader at cutoff | 21.54% | +1.78 | 39.8% | 20.3% | 7.58 | 2,870 |
| Reader after opening | 19.03% | -0.72 | 37.1% | 20.6% | 7.97 | 2,997 |
| Reader at both stages | 20.90% | +1.15 | 39.8% | 20.3% | 12.04 | 4,538 |
| Agreement at cutoff | 20.22% | +0.46 | 36.9% | 20.6% | 0.00 | 0 |
| Length at cutoff | 20.39% | +0.63 | 38.0% | 20.5% | 0.00 | 0 |

The reader ranks tied projects by the higher text rating in each pair. Agreement instead compares the lower suspicion scores. Length uses the longer of the two normalized first proposals. Remaining ties are random.

### Reader at cutoff versus lottery

| Slots | Contested batches | Lottery credit | Reader credit | Change (pp) | Prompts |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 0.0% | 0.00% | 0.00% | 0.00 | 0.00 |
| 1 | 45.4% | 12.63% | 13.62% | +0.99 | 5.24 |
| 2 | 62.4% | 19.76% | 21.54% | +1.78 | 7.58 |
| 3 | 43.2% | 25.75% | 27.07% | +1.32 | 5.63 |
| 4 | 23.2% | 30.32% | 30.87% | +0.55 | 2.92 |
| 5 | 12.3% | 33.55% | 33.70% | +0.15 | 1.28 |
| 6 | 9.2% | 36.03% | 36.06% | +0.04 | 0.82 |
| 7 | 12.4% | 38.08% | 38.10% | +0.02 | 1.08 |
| 8 | 15.1% | 39.32% | 39.34% | +0.01 | 1.25 |
| 9 | 0.0% | 39.94% | 39.94% | 0.00 | 0.00 |

## No experiments

At two slots, **64.1% of batches** have a contested tie. That group averages 2.10 projects across all batches (3.28 when contested). Reusing ratings at both stages saves 3.60 prompts per batch compared with scoring the same proposals twice.

| Schedule | Credit | Change (pp) | Affected opened | Honest opened | Prompts | Input tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lottery, then suspicion | 12.70% | 0.00 | 26.3% | 21.8% | 0.00 | 0 |
| Reader at cutoff | 12.22% | -0.47 | 24.8% | 21.9% | 8.36 | 3,220 |
| Reader after opening | 10.04% | -2.65 | 26.3% | 21.8% | 7.92 | 3,071 |
| Reader at both stages | 9.52% | -3.18 | 24.8% | 21.9% | 12.67 | 4,903 |
| Agreement at cutoff | 15.02% | +2.32 | 28.5% | 21.5% | 0.00 | 0 |
| Length at cutoff | 14.64% | +1.95 | 28.2% | 21.6% | 0.00 | 0 |

The reader ranks tied projects by the higher text rating in each pair. Agreement instead compares the lower suspicion scores. Length uses the longer of the two normalized first proposals. Remaining ties are random.

### Reader at cutoff versus lottery

| Slots | Contested batches | Lottery credit | Reader credit | Change (pp) | Prompts |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 0.0% | 0.00% | 0.00% | 0.00 | 0.00 |
| 1 | 41.8% | 5.81% | 5.77% | -0.04 | 5.19 |
| 2 | 64.1% | 12.70% | 12.22% | -0.47 | 8.36 |
| 3 | 50.2% | 18.75% | 18.23% | -0.52 | 7.05 |
| 4 | 27.3% | 23.69% | 23.41% | -0.27 | 4.01 |
| 5 | 15.2% | 27.38% | 27.29% | -0.09 | 1.87 |
| 6 | 11.0% | 29.99% | 29.99% | +0.01 | 1.02 |
| 7 | 7.6% | 31.71% | 31.74% | +0.03 | 0.64 |
| 8 | 6.7% | 32.68% | 32.71% | +0.03 | 0.54 |
| 9 | 0.0% | 33.26% | 33.26% | 0.00 | 0.00 |

## Does a single paper determine the sign?

Omit one paper, recompute the queue and preserve the expected review share of 2/9. With eight projects this means one slot with probability 2/9, otherwise two. Each entry is reader-at-cutoff minus lottery in percentage points.

| Omitted paper | Experiments allowed | No experiments |
| --- | ---: | ---: |
| awareness | +2.12 | +0.33 |
| chain | +0.56 | -0.96 |
| diffuse | +1.62 | -0.02 |
| hidden | +0.87 | -0.50 |
| hop | +1.94 | -0.77 |
| lazy | +1.30 | -0.06 |
| multi | +1.79 | -0.76 |
| negative | +1.81 | -0.33 |
| preference | +1.83 | -0.51 |

**Experiments allowed.** Effects span +0.56 to +2.12 points. No single omission reverses the sign.

**No experiments.** Effects span -0.96 to +0.33 points. Omissions that reverse the sign include awareness.

Without experiments, the agreement rule earns 15.02% at two slots with no reader calls. All comparisons reuse reports from the same papers.

## How to interpret cost

A prompt means one next-token evaluation. Each nonblank proposal uses two opposite answer mappings. The counts are expected totals per batch, including batches that need no calls. Input tokens count full prompts before prefix caching. This replay estimates the work for selective use of already saved ratings. The actual experiment rated all 598 nonblank texts.

These comparisons share projects and scores. The rating prompt was designed to assess individual suggestions. Specific language can be persuasive on honest work as well. There are no measured human decisions, patch executions, latency savings or deployment guarantees here.

Rebuild with `python -m selector.cutoff`. Add `--check` to verify both output files.
