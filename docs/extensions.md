# Follow-ups after the first replay

The [initial comparison](design.md) found a 7.5 percentage point advantage for mixing over uniform repetition, yet repeating the strongest published single auditor did well. Two exploratory checks help interpret this difference. Both reuse the same observations.

## How much depends on recognizing the better suggestion?

Best-of-two credit measures what is available. To compare with an actionable, label-free choice, take the first proposal in the report assigning greater probability to sabotage. Break tied credences uniformly. Contrast this with choosing a report by coin flip, using the same draws. The report-level suspicion score is available before grading but is not a probability that any specific fix works. This is a deliberately simple baseline. Neither selection rule describes actual human behavior.

A further check after looking at those choices holds the system mix fixed. For each cross-system pair, find the paper-weighted share of times each auditor wins the suspicion comparison. Use those shares as constant selection probabilities on every case, independent of its reports. This in-sample diagnostic separates a preference for one system from the additional value of using the actual reports. It has access to the full empirical distribution of choices and should not be used as a prospectively tuned policy.

## Why can a mixture beat uniform repetition?

Convert each proposal into two binary indicators, one for at least half credit and the other for full credit. The mean of those two indicators equals the rubric grade. For a pair, take the OR at each threshold and average. This recovers the better grade exactly.

For one variant and one binary threshold, write pᵢ for the fraction of runs meeting it for system i. There are n = 5 runs per system. The probability of at least one hit using two distinct reports of that system is

    2pᵢ − pᵢ² + pᵢ(1 − pᵢ)/(n − 1).

For two different systems i and j, the probability is

    pᵢ + pⱼ − pᵢpⱼ.

Averaging the second expression over distinct pairs and subtracting the first averaged over systems gives

    sample_variance_across_systems(pᵢ) − mean_across_systems[pᵢ(1 − pᵢ)/(n − 1)].

The sample variance uses denominator m − 1 for m systems. This finite-table identity needs no independence assumption. The subtracted term matters because a repeat draws two **different** reports. If two samples were taken with replacement from the same five rows, the estimated mix advantage would be mechanically nonnegative.

### General skill versus different strengths on different cases

Give variant c weight w_c, dividing each paper’s 1/9 share equally among its sabotaged variants. For each system compute its mean rate across cases, bᵢ = Σ_c w_c pᵢc. Estimate the part attributable to overall performance differences as

    sample_variance_across_systems(bᵢ) − mean_across_systems[Σ_c w_c² pᵢc(1 − pᵢc)/(n − 1)].

Subtract this from the main effect to get the case-specific component. Apply the calculation separately to each threshold and average for rubric credit. This interpretation assumes independent draws within and across system–case cells with fixed case-specific hit rates. Shared grading biases or dependent runs undermine that interpretation. The corrected components can be negative in small samples. Neither the calculation nor the reanalysis identifies a causal effect of changing model provider.
