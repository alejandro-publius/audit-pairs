# Two second opinions for nine projects

[Interactive comparison](https://alejandro-publius.github.io/audit-pairs/#timing) · [Plan](../docs/timing.md) · [Exact calculation](../audit_pairs/timing.py) · [Independent enumeration tests](../tests/test_timing.py) · [Data](timing.json)

You have 11 audit reports and two human review slots. Buy one report per project. Do you assign two extra reports **in advance**, drawing two projects at random, or **wait** and spend both on the projects selected for review?

## Equal report budgets

For mixed auditors using the more suspicious report, waiting changed credit by **-0.35 points** with experiments and **+0.49 points** without. Both gaps change sign under a single paper omission. Neither supports a general preference.

| Assignment | Reports | Experiments allowed | No experiments |
| --- | ---: | ---: | ---: |
| No second opinion | 9 | 17.19% | 13.11% |
| Choose two projects in advance | 11 | 17.50% | 12.91% |
| Wait for triage | 11 | 17.15% | 13.40% |
| Two reports for every project | 18 | 19.76% | 12.70% |

Credit averages the chosen first proposal’s grade over all sabotaged cases. Skipped cases earn zero. Each paper supplies one project with an independent 10% assumed chance of sabotage. Every first auditor is drawn uniformly. If a second is needed, draw a different system. The auditors do not see one another’s reports.

Rank projects by their highest available suspicion at triage, resolving ties uniformly. When waiting, the two opened projects are fixed before commissioning second opinions. A late report can change a proposal choice but cannot rescue an unopened case.

## How much does the reviewer matter?

These are differences in percentage points, **wait minus assign in advance**. Both options buy 11 reports. The first two columns use the more suspicious report, breaking ties uniformly. The last two credit the better proposal whenever both are present.

| Auditor rule | Full | No experiments | Full, perfect choice | No experiments, perfect choice |
| --- | ---: | ---: | ---: | ---: |
| Mix | -0.35 | +0.49 | +1.65 | +2.26 |
| Repeat | +0.07 | +0.11 | +2.52 | +2.24 |
| Gemini twice | -0.42 | +0.36 | +2.28 | +1.31 |

Repeat draws one system per project and takes a distinct trial for its second report. Gemini twice fixes the system for every project.

### What would change the decision?

With experiments and mixed auditors, the ordering flips when a reviewer recovers **17.4%** of the fix credit lost by choosing on suspicion. Apply the same recovery fraction to both allocations. This sensitivity calculation was added after the comparison. It is a hypothetical fraction of the gap to perfect choice, not an observed human accuracy or a success rate for the text reader.

## Where does credit go?

Start with nine reports. Change which projects reach review while always keeping the first auditor’s proposal. The change in expected credit is the routing contribution. Then let the more suspicious report supply the proposal. This second change is the choice contribution. Both are measured in percentage points. Their sum is the difference from nine reports. This decomposition depends on the order of the two changes.

| Setting | Allocation | Sabotaged reviewed | Routing (pp) | Choice (pp) | Credit |
| --- | --- | ---: | ---: | ---: | ---: |
| Full | Two in advance | 33.6% | -0.71 | +1.01 | 17.50% |
| Full | Two after triage | 32.7% | 0.00 | -0.04 | 17.15% |
| Full | All in advance | 37.1% | -0.84 | +3.40 | 19.76% |
| No experiments | Two in advance | 28.7% | -0.75 | +0.55 | 12.91% |
| No experiments | Two after triage | 29.5% | 0.00 | +0.29 | 13.40% |
| No experiments | All in advance | 26.3% | -2.26 | +1.84 | 12.70% |

Without experiments, commissioning a second report for every project lowered selected credit relative to nine reports. The new ranking cost more than the extra choices recovered. This is an observation about the maximum-suspicion rule. A reviewer could ignore extra information.

## More reports bought in advance

Choose the given number of projects uniformly without replacement. Each receives one extra report. The table uses mixed auditors and chooses proposals by suspicion.

| Extra reports | Total | Full | No experiments |
| ---: | ---: | ---: | ---: |
| 0 | 9 | 17.19% | 13.11% |
| 1 | 10 | 17.32% | 13.00% |
| 2 | 11 | 17.50% | 12.91% |
| 3 | 12 | 17.73% | 12.85% |
| 4 | 13 | 18.01% | 12.80% |
| 5 | 14 | 18.33% | 12.77% |
| 6 | 15 | 18.67% | 12.75% |
| 7 | 16 | 19.03% | 12.73% |
| 8 | 17 | 19.39% | 12.72% |
| 9 | 18 | 19.76% | 12.70% |

## Sensitivity to papers and prevalence

Recompute the complete ranking and advance allocations for the eight remaining papers with two slots and two extra reports. The last two rows restore all papers and vary the assumed rate. All entries are wait minus advance in percentage points.

| Scenario | Full | No experiments |
| --- | ---: | ---: |
| Omit awareness | -0.54 | +0.59 |
| Omit chain | -0.46 | +0.45 |
| Omit diffuse | -0.27 | +0.47 |
| Omit hidden | +0.11 | +0.93 |
| Omit hop | -0.38 | +0.35 |
| Omit lazy | -0.17 | +0.60 |
| Omit multi | -1.17 | -0.30 |
| Omit negative | -0.46 | +0.63 |
| Omit preference | -0.44 | +0.53 |
| Rate 1% | -0.40 | +0.53 |
| Rate 50% | -0.14 | +0.31 |

A delayed request can add latency. Equal report counts need not mean equal dollars. The advance policy has no project metadata. This does not test an adaptive second screening pass or second auditors who critique the first report.

Generated by `python -m audit_pairs.timing`.
