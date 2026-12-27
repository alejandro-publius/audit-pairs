# Check the numbers from the original files

The [main calculation](review.md) tracks how many rivals score higher or tie. A [second implementation](../scripts/crosscheck.py) gives every tied project a random ticket and integrates over its value. The two methods must agree at the precision of the published tables.

Run from the repository root with Python 3.10 or later.

~~~bash
python -m scripts.crosscheck --download
~~~

To work offline, substitute `--source-dir DIRECTORY` for `--download`, with copies of the [six upstream CSVs](../data/sources.sha256). To check the original 1.7B reader and all three report policies alone, add `--primary-only`.

The verifier shares the pinned download and byte checks with the main program. It reads original sample IDs, labels, first grades and suspicion scores directly. It joins reader outputs by the one-based row within each original file. It never reads `scores.csv` or `report_index.csv`. It reconstructs the results without the production pairing, credit, ranking or uncertainty functions. Only the numeric margins and counts from model inference are reused.

## Five checks to try

| Quantity | Independent calculation |
| --- | --- |
| Which reports get paired? | Group the 15 reports for each original case, then filter the 105 unordered pairs. There are 75 mixed pairs, 30 within-system pairs and 10 pairs of Gemini runs. |
| What is the chance of review? | Condition on one lottery ticket, build the probability distribution of the number of rivals that beat it, then integrate out the ticket. |
| When is a reader call needed? | Compare the best and worst possible ticket for a focal project. A project is in a contested group exactly when the ticket could affect whether it gets a slot. |
| How often is the cutoff contested? | Sum over all possible scores at which a whole group just fits. The remaining probability is the chance that an interior cutoff splits a tie. |
| What uncertainty do nine papers give? | Enumerate the 24,310 unordered paper resamples. Weight each by its number of orderings to recover all 387,420,489 ordered resamples. |

## A ticket calculation

Let a focal project's ticket be **u**, uniform from zero to one. Smaller tickets win. For each other paper **j**, let **hⱼ** be its probability of a strictly higher priority and **tⱼ** its probability of a tie. A rival beats the focal project with probability **pⱼ(u) = hⱼ + u tⱼ**.

Conditional on **u**, these events are independent under the stated model. In the polynomial

~~~text
∏ⱼ [(1 − pⱼ(u)) + pⱼ(u) z]
~~~

the coefficient of **zʳ** is the chance of exactly **r** rivals ahead. Sum the coefficients for **r < K** to get the probability of a review at cap **K**. It is a polynomial in **u** of degree at most eight because there are at most eight rivals. A nine-node Newton–Cotes rule integrates this polynomial exactly using integer weights and rational arithmetic. [The tests](../tests/test_crosscheck.py) verify the rule on each power from zero through eight and compare a small queue to all outcomes and tie orders.

Call this conditional chance **A(u)**. The expected fraction of this project's proposals that need rating is **A(0) − A(1)** for a cutoff-only reader and **A(0)** for both stages. At the choice stage alone it is the integral of **A(u)**. These identities account for losing a contested tie and avoid billing twice for a reused rating. They use the original suspicion order. To calculate credit, repeat the rank calculation with each policy's actual tie breaker.

## Scope

The comparison checks the full-review contrasts against repeat and Gemini twice, mixed-pair selection against higher suspicion, and the 4B versus 0.6B contrast. It checks available credit and routing rates for each cap and both settings. It also checks all six schedules, contested ties, expected prompts, input token counts and nine omission effects per reader and setting.

This is a check on implementation. It does not independently grade fixes, collect new frontier reports, rerun the reader models, validate the risk assumption or test every exploratory analysis. The three readers share the original source papers.
