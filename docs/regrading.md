# How many grades could change the ranking?

The [paper bootstrap](design.md#uncertainty) varies which papers receive weight. Here the papers and reports stay fixed, and we vary the grades. This exploratory check was added after seeing the original results.

## A two-grade example

With full experiment access, mixing trails two Gemini reports by **4.26 percentage points**. On `chain`, two of Gemini’s five first proposals earned full credit. The other three earned zero. Imagine replacing both full grades with zero.

| Mean best available credit on `chain` | Released grades | Hypothetical grades |
| --- | ---: | ---: |
| Mix | 37.33% | 13.33% |
| Gemini twice | 70.00% | 0.00% |

Both policies lose credit because both use those reports. The gap moves by 46 points on one of nine equally weighted papers. That shifts the overall gap by 46/9 points, putting mix **0.85 points ahead**. No single change anywhere in the data can do this.

Against uniform repetition, mixing leads by 7.50 points. Even the most adverse nine changes leave a 0.06-point lead. Ten can reverse it. The [results table](../results/report.md#sensitivity-to-grading-errors-exploratory) also gives the comparison without experiment access.

## What counts as a change?

Each setting has 165 scored reports on sabotaged variants. A change replaces one report’s first grade with any other rubric level (0, ½ or 1), including a jump between zero and full credit. The new grade follows the report into **every** pair and both policies. Honest controls, later proposals, credences and paper weights stay fixed. Each setting and comparator gets its own worst case.

This measures sensitivity of the mean best available credit when every case is reviewed. It says nothing about how likely these changes are, whether those particular grades were mistaken, or how the [limited review queue](review.md) would behave. Similar proposals may share a grading error. One underlying error could therefore move several grades.

## Why the bounds are exact

1. **Count grades.** For a system on one variant, the counts of zero, half and full credit determine its pair scores. Five reports give 21 possible count triples, or 21³ combinations across three systems. The fewest changed grades needed to reach a new triple equals half the sum of absolute count differences. Each replacement removes one surplus and fills one deficit.
2. **Score each combination.** At each threshold (½ and 1), let `a` and `b` count reports falling short in two systems. Both reports miss with probability `ab/25` for a mixed pair or `a(a−1)/20` for two distinct trials of the first system. One minus the average of the two threshold miss probabilities gives expected best credit. Average uniformly over the allowed pairs, then subtract the comparator.
3. **Allocate changes.** For each variant and exact minimum cost, keep the smallest and largest gaps. Weight the variant by its paper’s 1/9 share divided by that paper’s number of sabotaged variants. For a budget of at most *k* changes, try every affordable cost *j* on this variant and combine it with the best bound for *k − j* changes on the preceding variants. Start with zero gap for no variants. Since each report belongs to one variant, costs and weighted gaps add.

The [implementation](../audit_pairs/regrading.py) uses exact fractions before display rounding. In [summary.json](../results/summary.json), each setting’s `regrading` entry gives minimum and maximum gaps as fractions of full credit by change budget. The `example_counts` arrays show counts in zero, half, full order for one way to attain the first tie or reversal.

Run `python -m unittest tests.test_regrading` to check all 729 regradings of six toy reports, test allocations across unequally weighted variants and replay each published example by editing individual grades in memory. Run `python -m audit_pairs --check` to reproduce the published tables offline.
