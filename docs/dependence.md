# What if problems come in clusters?

The [two-slot analysis](review.md) assumes each of nine projects is sabotaged independently with probability 10%. This is a stylized scenario. A lab working through a common process could instead have many unaffected batches and a few batches with several affected projects. The average rate alone cannot distinguish these worlds.

## Question and design

This is an exploratory stress test designed **after** seeing the independent-batch reversal. Keep every project's marginal sabotage probability at 10% and keep the two-slot cap. How much can the Mix minus Gemini twice contrast move if class assignments within a batch are dependent? Compare both experiment settings, retaining the original maximum suspicion ranking with uniform tiebreaks. First measure available credit, then select the more suspicious report. Include uniform repetition for context.

Let M be the number of sabotaged projects in a batch of nine. Conditional on M, sample the affected subset uniformly among the subsets of that size. This is exchangeability of the class indicators only. Each paper keeps its own observed grade and score distributions. Draw reports independently across papers given the subset.

Three examples all have the same 10% marginal rate.

- **Isolated problems.** With probability 0.9 one project is sabotaged. Otherwise none are.
- **Independent problems.** M is binomial with nine trials and probability 0.1.
- **Shared shock.** With probability 0.1 all nine are sabotaged. Otherwise none are.

Report the mean credit of a random sabotaged *case*, including a zero for each skipped case. A batch with three such cases contributes three times the weight of a batch with one. For each M from one to nine compute that conditional credit and the paired policy gaps. Use a common distribution of M for every policy. Verify that binomial weighting recovers the original results exactly. Quantify the smallest and largest possible gap at a common marginal rate, and whether the sign can change. These are scenario bounds, not confidence intervals.

## Why the bounds are sharp

Write cₘ for expected credit per affected case given M = m, and qₘ for the probability of that count. Pooled affected-case credit is

    Σₘ m qₘ cₘ / E[M].

The paired gap uses exactly the same weights. At a 10% marginal rate, E[M] = 0.9. For **any** m from one to nine, putting probability 0.9/m on m and the remaining probability on zero keeps the mean at 0.9. All affected cases then come from batches of size m affected. The minimum and maximum conditional gaps are therefore attainable. No other count mixture can go beyond them because it is a weighted average. This argument relies on E[M] ≤ 1.

This exercise varies the dependence of class labels. It does not allow a particular paper to be targeted more often, change a report in response to other reports, introduce correlated errors in the auditors, or model how actual research projects are chosen. The benchmark does not estimate any of these distributions.
