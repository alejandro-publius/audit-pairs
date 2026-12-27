# When is it worth calling a small model?

The [first selection experiment](selector-plan.md) asked a model to choose between two proposed fixes. That choice happens **after** triage. There is another place to spend the same kind of inference. If four projects tie for one remaining slot, a reviewer could ask the model which pair sounds most promising.

This follow-up was designed after inspecting the earlier selection and batch results, including the sensitivity to arbitrary tie orders. The Qwen3-1.7B ratings already exist. This document specifies the comparison **before** computing the new routing outcomes. The relevant independent evidence remains nine papers. This is an exploratory reanalysis.

## Decision and outcome

Use the [nine-paper batch](review.md), two slots, mixed systems, maximum suspicion and independent 10% sabotage probability. **Primary contrast:** in the full-experiment setting, does resolving the cutoff tie with Qwen3-1.7B earn more first-proposal credit than a uniform tie lottery, if the reviewer always takes the more suspicious report once a case is opened? Report the difference per affected case, in percentage points. A skipped case earns zero.

- Draw two different systems uniformly for each case. Take one of the five reports uniformly per system. Keep the order of all unequal maximum suspicion scores.
- Call a tied group *contested* only if at least one case in it will get a slot and at least one will be left out. Resolve only this group. A tie entirely above the cutoff needs no model call.
- Rate the first proposal of each report in the contested group using the original two-pass, answer-reversed protocol. Rank projects by the larger of their two average yes-minus-no margins. A missing proposal ranks last and needs no prompt. Resolve any residual ties uniformly.
- Keep the same rule for choosing a proposal inside each reviewed pair. A tied suspicion score there means a fair coin. The reader sees no grades. Grading occurs after both decisions.

## Alternatives and cost

Compare the four combinations of calling the reader at the cutoff, after opening a pair to choose a fix, at both stages, or neither. If both stages use it, reuse scores for the same reports. Include two ways to break cutoff ties without inference, holding the choice inside a pair fixed to higher suspicion. Prefer the higher **lower** suspicion score (agreement) or the longer of the two normalized first proposals. Never choose an ordering after seeing grades.

Report expected prompts per nine-project batch, chance of a contested cutoff, and expected number of projects in that group, including zero when nothing is contested. Count two prompts per nonblank proposal. Include the expected number of input tokens evaluated, using the saved run counts. Also report the fraction of honest projects opened. All policies still buy 18 original reports. This is a replay of a selective call schedule on saved ratings. The original inference experiment actually rated all nonblank proposals. Calls measure work, not dollars, latency or a cap in each individual batch.

## Sensitivity and checks

Repeat without experiment access, show all slot counts from zero through nine and compare the primary contrast with each paper omitted. For an eight-paper batch preserve the expected review fraction of 2/9 by drawing one slot with probability 2/9 or two with probability 7/9. Recompute the queue after each omission. Do not select a winning prompt, reader size or review count from this table.

Use exact finite distributions over independent project draws. Verify the algorithm by enumerating small batches, including a cutoff tie, a tie that fits, ties within proposals and a missing proposal. Reproduce the existing lottery and post-review selection results. At zero or nine slots the cutoff alone must use no calls and have no effect.

A text score can reward confident wording and specificity on honest work. More credit under the benchmark rubric does not show that a suggested patch works, that reviewers would apply it, or that real deployment risk would fall.

## Follow-up on reader choice

The [first version of this plan](https://github.com/alejandro-publius/audit-pairs/blob/1139d09aaee8a4f92b750169932f78f2cc2b4751/docs/cutoff.md) fixed the 1.7B comparison. After seeing +1.78 points with experiments and −0.47 without, a natural question is how much of that result depends on the checkpoint. Repeat the same schedules with the [two other readers](size-check.md), keeping the prompt, scoring, controls and primary reader fixed. Show the full set of comparisons. This follow-up was decided before computing either secondary reader's routing effects. None of the readers provides a new set of projects.
