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

## Exact calculation

Fix the focal project's score. Each rival supplies two distributions on three outcomes (higher, tied or lower), one for a single report and one for a pair. Integrate over the rival's class, variants, assignments and trials inside each distribution. Let D(j,h,t) accumulate the probability mass summed over all subsets of j rivals with a second opinion, with h strictly higher scores and t ties. Start with D(0,0,0) = 1. For each new rival update once with each of its two distributions, incrementing j only on the paired branch. States with h ≥ K cannot be reviewed.

Conditional on j and focal score, divide by the number of subsets C(n−1,j). Within each state the focal case takes one of t+1 possible ranks uniformly. Its inclusion probability is min(1, (K−h)/(t+1)). For a fixed advance budget of m extra reports, the focal case has two with probability m/n. Then j=m−1. Otherwise j=m. The focal project’s grade and ranking score are integrated **jointly**, including both possible orders of each system and trial pair. The outer average assigns 1/n to each source paper.

For the deferred allocation rank every project on the first report alone. Marginalize a hypothetical second report independently of the selection event conditional on the first report and the case. Only K selected projects receive second reports. Unopened cases earn zero. The implementation verifies the expected number reviewed and that waiting leaves both class review rates unchanged relative to one report.

[Tests](../tests/test_timing.py) enumerate every assignment, class realization and tie order on a small panel. At m = n the answer must also match the original all-pairs calculation.

## Follow-up calculations after seeing the main contrast

First, separate routing from proposal choice. Keep the new review order but pay out the first report's grade even when the second auditor is more suspicious. Subtract the nine-report result to obtain the routing contribution. Switching to the chosen report gives the remaining contribution.

Second, interpolate between the two selectors already specified. If q of the missed credit is recovered, expected credit is (1−q) times the suspicion result plus q times the better-grade result. Apply the same q to both allocations. This is equivalent to a coin that invokes a perfect chooser with probability q. For differences d₀ and d₁ at the two endpoints, the break-even recovery fraction is d₀/(d₀−d₁) when this lies in [0,1] and the denominator is nonzero. Compute the same sensitivity on each eight-paper subset. The interpolation is a device for asking when reviewer skill would matter, not a model fitted to reviewer behavior.
