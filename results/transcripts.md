# What carries over to end-to-end research audits?

[Shenoy et al., Figure D8](https://arxiv.org/pdf/2611.21832v2#page=31) · [Extraction code](../scripts/transcripts.py) · [Aggregate values](transcripts.json)

Shenoy and colleagues already measured the pooled coverage of pairs of auditors on research transcripts. Appendix D.6 compares all auditor combinations and warns that heterogeneous pairs do not always outperform a strong single model. Appendix D.5 also compares splitting a fixed amount of active human time. Those analyses use the best diagnosis in hindsight.

Here is a separate, descriptive check of the matched assignment contrast from Audit Pairs, using the **rounded percentages** printed in Figure D8. It asks how much coverage is available when each AI system gets the same expected share of reports. The transcript scores stay separate from the [Gan et al. replay](report.md).

| Diagnosis credit | Two different systems | Same system, two procedures | Difference (pp) | Highest diagonal |
| --- | ---: | ---: | ---: | ---: |
| Major mechanisms | 39.97% | 36.89% | +3.08 | 56% |
| Minor mechanisms | 29.81% | 28.33% | +1.47 | 38% |

The difference is positive in both panels. Both mixed averages are below the highest diagonal in the corresponding panel. The latter is a hindsight comparison. The precision above describes arithmetic on rounded inputs.

## How to check it

1. Use the two 10 × 10 panels on page 31. Exclude the human row and column. The remaining nine AI systems each supply two procedures. Check matrix symmetry.
2. For a mixed assignment, average the 36 distinct off-diagonal cells once. Their printed values sum to 1,439 for major and 1,073 for minor mechanisms. Each system appears in eight of the 36 pairs.
3. For a same-system assignment, average the nine diagonal cells. Their sums are 332 and 255. Each system contributes two reports with probability 1/9. This matches the expected 2/9 reports per system under mixing.
4. Omit each AI system in turn and recompute both averages. The major gap ranges from +2.00 to +4.11 points and the minor gap from +1.02 to +1.98 points.

## How much can rounding change?

If each cell was rounded to the nearest percentage point, each of the two means can move at most half a point. The difference can move at most one point. Even this loose bound leaves both signs positive.

A second check uses the grade increments described in Appendix H.3. There are 17 major mechanisms and 16 minor ones. For M mechanisms and half credit for partial identification, a diagonal cell lies on a grid with denominator 2M. The off-diagonal average covers four pairs of procedures, with denominator 8M. For each printed cell, retain all grid points within half a percentage point, including exact ties. Subtract the largest possible diagonal average from the smallest cross-system average, then reverse the extremes.

| Source of uncertainty | Major gap (pp) | Minor gap (pp) |
| --- | ---: | ---: |
| Nearest-point rounding alone | +2.08 to +4.08 | +0.47 to +2.47 |
| Rounding plus the grade grid | +2.78 to +3.29 | +1.09 to +1.56 |

These are outer bounds on printing error. Joint constraints across cells could narrow them. **They say nothing about sampling uncertainty.** The figure cannot supply independent paper effects, a confidence interval, a routing curve or the outcome of a realistic selector.

## Where this comparison ends

Shenoy et al. pool the better diagnosis for each mechanism, so a pair could receive credit from both reports on different mechanisms. Audit Pairs scores the first proposed correction in each report on a different task. Its hard-cap replay makes nine projects compete for a fixed number of human reviews, and its selector can act on only one suggestion in an opened pair. The two studies share a question about assignment. Their percentages have different denominators and should never be averaged together.

## Reproduce the extraction

The script reads only page 31 with Poppler’s `pdftotext`, checks the PDF digest, validates both matrices and compares the resulting aggregates with the saved JSON. It makes no network requests. The PDF is not redistributed.

~~~bash
mkdir -p local-runs
curl --fail --location https://arxiv.org/pdf/2611.21832v2 -o local-runs/shenoy-v2.pdf
python -m scripts.transcripts local-runs/shenoy-v2.pdf
~~~

This exploratory calculation was added after reading the published figure and after the primary replay. All underlying transcript-audit results belong to [Shenoy et al. (2026)](https://arxiv.org/abs/2611.21832v2).
