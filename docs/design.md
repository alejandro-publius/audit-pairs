# Two reports, two review slots

**Question.** When auditing a research project for possible sabotage, does a second, different AI auditor surface better candidate fixes than another run of the first?

This is a secondary analysis of [Gan et al., Auditing Sabotage Bench](https://arxiv.org/abs/2604.16286v2), especially §5.2 on ensembling. [Shenoy et al.](https://arxiv.org/abs/2611.21832v2) also distinguish general suspicion from identifying specific problems in end-to-end research traces. The two studies use different tasks. Only the first supplies data here.

This design was recorded after reading the paper, inspecting the released table structure and checking marginal score counts, before calculating the policy comparisons. It is exploratory and has no prospective registration.

## Decision

A reviewer can read two suggestions per case. The primary comparison uses two reports under each policy. Take the **first** suggested fix from each report, without using the answers, grades or relative confidence to select it.

1. **Repeat.** Choose one of the three auditor systems uniformly. Sample two distinct reports from that system on the same case.
2. **Mix.** Choose one of the three unordered pairs of distinct systems uniformly. Sample one report per system on the same case.

Both policies give each system the same expected share of reports. Systems include the model and its agent scaffold. Equal report counts need not mean equal tokens, dollars or reviewer time.

**Primary quantity.** Mix minus repeat in mean best available fix credit, in percentage points, on the human-sabotaged variants with full experiment access. The released rubric gives 0, 0.5 or 1 credit. Take the higher grade of the two proposals, then average over possible draws. This is an opportunity for a reviewer. It assumes they can recognize the better proposal. It does not establish that a person would choose it, that a patch runs, or that a model intended sabotage.

## Data and comparisons

Use the three systems from the main comparison in Figure 2, Claude Opus 4.6 with Claude Code, Gemini 3.1 Pro with Cursor, and GPT-5.2 with Codex CLI. Check published top-1 and top-5 fix credit and discrimination before interpreting any extension. Use the release at [38de58c](https://github.com/ejcgan/auditing-sabotage-bench/tree/38de58ca78f4881c71b59a12031ab9ee6dfc18d7/results/ground_truth).

- There are five trials per system and case. Enumerate every pair within a case. Repeated epoch numbers across different source files do not imply paired random seeds.
- Average over variants within each source paper, then equally over the nine papers. Keep honest cases separate. Pair comparisons within the same paper.
- As practical alternatives, report each of the six fixed pairs, including repeating Gemini 3.1 Pro, the strongest published single auditor for this task. Compare against reading two suggestions from one report, which costs one fewer report.
- Evaluate an adaptive policy that selects a mixed pair or a repeated system by training-set mean credit on eight papers and measures it on the ninth. Average tied choices. Never use the held-out paper's outcomes to choose. This is internal validation on nine related tasks.
- Repeat the primary comparison with only full-credit fixes counting, with any positive credit counting, and with the published no-experiment runs. These runs share the same cases. They are sensitivity checks.
- Check one simple review rule. Open both proposals only if at least one report assigns sabotage probability at or above the threshold. Report the fraction of honest cases sent to review and the mean credit retained per sabotaged case, counting closed cases as zero. Show 30%, 50%, 70% and 90%. No threshold is selected for deployment.

## Uncertainty

Calculate a paired percentile bootstrap interval by resampling **whole papers** with replacement, keeping their variants, systems and runs together. Use the exact bootstrap distribution of the nine observed differences. Also report all nine paper effects and the range of leave-one-paper-out means. Never treat the hundreds of overlapping report pairs as independent observations.

A small convenience sample, one human red teamer, repeated attempts on the same tasks and fallible rubric labels limit generalization. The interval describes sensitivity to resampling these papers. It cannot cover different graders, saboteurs or a different distribution of projects. Report null and adverse comparisons alongside the most favorable one.
