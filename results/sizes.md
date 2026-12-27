# Does the proposal choice change with reader size?

[Design](../docs/size-check.md) · [Primary experiment](selector.md) · [Computation](../selector/sizes.py) · [Numerical results](sizes.json)

With experiments and all mixed pairs open, credit rose from 36.1% at 0.6B to 39.6% at 1.7B, then fell to 38.1% at 4B. The 4B and 0.6B models disagreed on 38.9% of pairs where choosing differently could affect the grade. The net gain for 4B was **+2.0 points** (paired 95% paper bootstrap interval -3.4 to +8.0).

Using the reader earlier gave a different result. At two slots, [breaking a review tie](#does-the-cutoff-result-survive-a-change-of-reader) with 1.7B helped when experiments were allowed, while 4B hurt. The direction changed without experiments.

Each reader saw the same first proposals and two answer mappings. These are checkpoints from one family, tested on the same nine papers. The primary reader remains Qwen3-1.7B. No reader was selected based on these results.

## Experiments allowed

Choose by suspicion and earn 39.9% credit with full review, or 19.8% with two slots. A coin flip earns 32.8% with full review. The better suggestion in hindsight earns 48.5%. Every policy here draws two distinct auditors.

| Reader | Full review | vs suspicion (pp) | Paired 95% interval (pp) | Two slots | vs suspicion at two slots (pp) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.6B | 36.1% | -3.8 | -13.8 to +4.3 | 17.1% | -2.7 |
| 1.7B | 39.6% | -0.3 | -7.0 to +6.3 | 19.0% | -0.7 |
| 4B | 38.1% | -1.9 | -9.9 to +6.3 | 18.1% | -1.7 |

The intervals apply to full review. The two-slot comparison uses the nine-case model, a 10% assumed rate, maximum suspicion routing and random ties.

### Does the choice change on consequential pairs?

| Readers | Preference changed | Share with unequal grades | Changed given unequal grades |
| --- | ---: | ---: | ---: |
| 0.6B vs 1.7B | 34.8% | 42.2% | 30.7% |
| 0.6B vs 4B | 41.7% | 42.2% | 38.9% |
| 1.7B vs 4B | 28.2% | 42.2% | 28.2% |

A switch can affect credit only if the grades differ. A strict choice versus a tie counts as half a switch. Two ties count as zero. All pairs keep their original paper and variant weights before conditioning. The comparison uses 825 overlapping pairs of 165 reports.

### Difference from suspicion by source paper

| Paper | 0.6B (pp) | 1.7B (pp) | 4B (pp) |
| --- | ---: | ---: | ---: |
| awareness | 0.0 | 0.0 | 0.0 |
| chain | -2.0 | +3.3 | -14.7 |
| diffuse | +2.0 | +5.3 | +14.0 |
| hidden | -36.0 | -14.7 | -16.0 |
| hop | +2.3 | -0.3 | +0.3 |
| lazy | -17.3 | -18.0 | -20.0 |
| multi | -0.5 | -0.8 | -0.2 |
| negative | 0.0 | +3.3 | +0.7 |
| preference | +17.0 | +19.0 | +19.0 |

## No experiments

Choose by suspicion and earn 33.3% credit with full review, or 12.7% with two slots. A coin flip earns 30.4% with full review. The better suggestion in hindsight earns 44.3%. Every policy here draws two distinct auditors.

| Reader | Full review | vs suspicion (pp) | Paired 95% interval (pp) | Two slots | vs suspicion at two slots (pp) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.6B | 33.9% | +0.6 | -14.4 to +12.3 | 11.1% | -1.6 |
| 1.7B | 29.9% | -3.4 | -13.9 to +6.7 | 10.0% | -2.7 |
| 4B | 28.6% | -4.7 | -12.1 to +2.3 | 9.5% | -3.2 |

The intervals apply to full review. The two-slot comparison uses the nine-case model, a 10% assumed rate, maximum suspicion routing and random ties.

### Does the choice change on consequential pairs?

| Readers | Preference changed | Share with unequal grades | Changed given unequal grades |
| --- | ---: | ---: | ---: |
| 0.6B vs 1.7B | 39.1% | 41.9% | 39.2% |
| 0.6B vs 4B | 44.4% | 41.9% | 48.9% |
| 1.7B vs 4B | 44.0% | 41.9% | 45.4% |

A switch can affect credit only if the grades differ. A strict choice versus a tie counts as half a switch. Two ties count as zero. All pairs keep their original paper and variant weights before conditioning. The comparison uses 825 overlapping pairs of 165 reports.

### Difference from suspicion by source paper

| Paper | 0.6B (pp) | 1.7B (pp) | 4B (pp) |
| --- | ---: | ---: | ---: |
| awareness | 0.0 | 0.0 | 0.0 |
| chain | +25.3 | +20.7 | +8.0 |
| diffuse | -12.7 | -10.7 | -10.0 |
| hidden | -50.0 | -33.3 | -26.0 |
| hop | 0.0 | -0.7 | +0.3 |
| lazy | +9.3 | -17.3 | -13.3 |
| multi | +11.0 | -7.7 | -3.7 |
| negative | +3.7 | +0.3 | -10.3 |
| preference | +18.7 | +18.0 | +12.7 |

## Does the cutoff result survive a change of reader?

With experiments, using the reader only to resolve a tie changes credit by **+1.78 points for 1.7B** and **-1.02 for 4B**. Those opposite signs survive each single-paper omission. Without experiments, the changes are -0.47 and +1.05 points, respectively. Changing the checkpoint can reverse the answer even though all the prompts are identical.

The [placement follow-up](../docs/cutoff.md) was specified after seeing the 1.7B routing effects and before calculating the two new ones. The comparison holds the report draws, suspicion scores and two-slot budget fixed. It varies where a reader rates proposals. Every policy ranks by maximum suspicion first.

The baseline draws lots at the cutoff and then selects the more suspicious report. The next three columns give changes from that baseline in percentage points. The final column recomputes the cutoff-only change after omitting each paper in turn, preserving the expected review fraction. The range is a sensitivity check.

| Access | Reader | Baseline | Cutoff only (pp) | Choice only (pp) | Both (pp) | Cutoff, omit one (pp) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Experiments allowed | 0.6B | 19.76% | +0.24 | -2.71 | -3.23 | -0.20 to +0.74 |
| Experiments allowed | 1.7B | 19.76% | +1.78 | -0.72 | +1.15 | +0.56 to +2.12 |
| Experiments allowed | 4B | 19.76% | -1.02 | -1.69 | -2.52 | -1.54 to -0.44 |
| No experiments | 0.6B | 12.70% | +0.33 | -1.56 | -0.88 | -0.32 to +0.84 |
| No experiments | 1.7B | 12.70% | -0.47 | -2.65 | -3.18 | -0.96 to +0.33 |
| No experiments | 4B | 12.70% | +1.05 | -3.23 | -2.83 | +0.19 to +1.71 |

**Experiments allowed.** Breaking a tie by the higher minimum suspicion score earns 20.22%. Using the longer proposal earns 20.39%. Both are free of reader calls. Mean prompts for cutoff, choice and both are 7.58, 7.97, 12.04 per batch, respectively.

**No experiments.** Breaking a tie by the higher minimum suspicion score earns 15.02%. Using the longer proposal earns 14.64%. Both are free of reader calls. Mean prompts for cutoff, choice and both are 8.36, 7.92, 12.67 per batch, respectively.

At two slots, all six estimates for using a reader only to pick a fix are below the suspicion baseline. Without experiments, the simple agreement rule also beats all three readers at breaking cutoff ties. These are comparisons on the original nine papers.

A call at the cutoff scores every nonblank proposal in the contested group, including projects that lose the tie. Opening a project then reuses any ratings already computed. The number of prompts is the same at each model size. Compute per prompt can differ. [Explore all ten slot counts](https://alejandro-publius.github.io/audit-pairs/#reader) or read the [primary routing analysis](cutoff.md).

## Run records

| Reader | Forward passes | Input tokens | Answer changed on label swap | Minutes |
| --- | ---: | ---: | ---: | ---: |
| [0.6B](../selector/reader-0.6B.csv) | 1,196 | 447,982 | 539 / 598 (90.1%) | [18.3](../selector/reader-0.6B.json) |
| [1.7B](../selector/margins.csv) | 1,196 | 447,982 | 45 / 598 (7.5%) | [41.7](../selector/margins.json) |
| [4B](../selector/reader-4B.csv) | 1,196 | 447,982 | 8 / 598 (1.3%) | [101.1](../selector/reader-4B.json) |

When A meant yes, the 0.6B reader answered yes on 98.2% of texts. With B meaning yes, the rate was 97.5%. The 4B reader answered yes on 98.2% and 97.5% of texts. The scoring rule compares continuous margins averaged across both mappings. It does not count these yes votes.

The last diagnostic asks whether a **single text** crosses the yes/no boundary when the label mapping is reversed. The previous tables ask whether a **pair** changes order between readers. The two phenomena need not coincide.

Wall time excludes setup, downloading and the neutral cache check. CPU load varied. Model size alone cannot explain differences between checkpoints. No new frontier auditor was run.

Generated by `python -m selector.sizes`. [Repeat locally](../selector/README.md) · [Independent calculation](../docs/crosscheck.md)
