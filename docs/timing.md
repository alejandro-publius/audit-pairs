# When should a second audit be commissioned?

The [original two-slot replay](../results/batch.md) buys two reports for **every** project. That is 18 reports, including 14 on projects that nobody opens. A team that can afford 11 reports has a different decision. Should it commission two second opinions immediately, or save both for the projects that reach review?

This exploratory comparison uses the same nine papers and published results. The question and contrasts were written after the [batch analysis](review.md) and before calculating the delayed policy. No auditor will see the other report.

## What stays fixed

Draw a nine-project batch as in the fixed-slot replay. Use an independent 10% chance of sabotage per project, uniform variants, and uniform order on tied scores. Review exactly two projects. In the main comparison, the first auditor is drawn uniformly per project. For a second opinion, draw uniformly from the other two systems. Treat each report as one unit of work. Unused reports still count.

Pick the first suggestion from the report with **higher suspicion**, using a coin flip on a tie. If there is only one report, take its first suggestion. A skipped project earns zero. Measure expected credited grade per sabotaged case. Count a half-credit fix as ½.

## Policies

| Reports | When to ask for a second opinion | How to rank the projects |
| ---: | --- | --- |
| 9 | Never | First suspicion |
| 11 | Choose two projects uniformly in advance, without replacement | Maximum available suspicion |
| 11 | Wait until two projects have been selected for review, then commission both extra reports for those projects | First suspicion, with no reranking |
| 18 | Always | Maximum of the two suspicions |

The main contrast is **wait minus assign in advance**, separately with and without experiment access. Compare waiting with both the nine-report and 18-report policies as references. Show the rate at which sabotaged projects reach review. Waiting can change proposal selection relative to nine reports, but cannot help a skipped case.

## Secondary checks

- Vary the number of second opinions bought in advance from zero through nine. Keep the review cap at two. A fixed number without replacement matters because review slots are shared.
- Replace higher suspicion with the better grade in hindsight to show what a perfect chooser could recover. Keep the same routing.
- Repeat one uniformly chosen system per project instead of mixing. Also take two Gemini reports as a fixed comparator. For repetitions always draw distinct trials.
- Check the main contrast with each paper omitted at a time, keeping two review slots and two extra reports with eight projects. Check independent rates of 1% and 50% on the full panel.

## Interpretation

The random allocation is a simple option when no project information is available before the first report. A stronger policy could use project metadata, wait for all first reports, or commission extra opinions on borderline cases and rerank. These are different experiments. A deferred request can increase wall-clock time, and reports from different systems need not cost the same. Replaying an independent second opinion cannot estimate the benefit of letting the second auditor critique the first.
