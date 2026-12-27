# Did the queue spend its reviews well?

The planner computes expected credit under a hypothetical distribution. A real review team can also evaluate **its own decisions**. Keep the answer key separate until the decisions have been recorded. No inference endpoint is involved.

## Six-case example

[Open the queue with three slots](https://alejandro-publius.github.io/audit-pairs/#queue?slots=3) and import [pairs.csv](../examples/pairs.csv). The example is synthetic. Use the higher score and tie seed 42. The cases named loss and units tie for the last slot. The seeded order admits loss. Export your decisions to a CSV.

The following commands reproduce the ranking, verify the [example decisions](../examples/decisions.csv), and only then join the [example grades](../examples/grades.csv).

~~~bash
python -m audit_pairs.queue examples/pairs.csv --slots 3
python -m audit_pairs.queue examples/pairs.csv --slots 3 \
  --ledger examples/decisions.csv --gold examples/grades.csv
~~~

| What happened | Credit per sabotaged case |
| --- | ---: |
| Best of each pair if all six cases were opened | 100% |
| Lost on the two skipped sabotaged cases | −50 points |
| Lost on a partial choice in an opened case | −12.5 points |
| **Credit of the selected proposals** | **37.5%** |

One of the three slots went to an honest case. Two of the four sabotaged cases reached review. The reviewer got full credit on one and half credit on the other. The denominator stays at four, so (1 + ½) / 4 gives 37.5%.

## Run it on your own batch

1. Save the [input CSV](../web/README.md#routing-ungraded-cases). Keep case IDs stable and freeze the review budget, aggregation rule and seed before reading labels. Use opaque IDs and remove identifying metadata if you need a blinded assessment.
2. Rank the batch in the browser or with the Python command. Record decisions. Keep your original ledger unchanged. For an independent audit, have someone else retain a timestamped copy of the inputs, settings and exported ledger.
3. Obtain independent labels on **every** case. Grading only the cases sent to review hides routing failures. Use a CSV with columns case_id, status, grade_a and grade_b. Each status is honest or sabotaged. Both grades must be blank for honest cases. Use 0, 50 or 100 for each proposal on sabotaged cases.
4. Pass the original inputs and declared settings to the verifier. A mismatched cap, route, priority, score, seed, rank, boundary tie or ID causes an error before any grade is loaded. Omit the gold file to verify routing alone.

~~~bash
python -m audit_pairs.queue pairs.csv --slots 12 --rule mean --seed 2026 \
  --ledger audit-pairs-decisions.csv --gold grades.csv
~~~

The score report excludes notes and proposal texts. It reports routing loss, selection loss and selected credit as fractions. Each case has equal weight here. The benchmark analysis separately equalizes weights across papers.

- A and B earn their respective proposal grade. Rejecting both earns zero.
- Pending or escalated cases get bounds, from zero to the better grade in the pair. These are logical limits, not statistical intervals. A new fix invented during escalation lies outside this evaluation.
- Deferred cases earn zero even if they carry an old decision from a larger budget. An absent class produces null metrics.
- Verification establishes consistency with the provided input and plan. It cannot establish that the plan predates the grades, that an ID was never reassigned, or that the labels are correct.

Comparing two policies on the same batch requires consistent labels, equivalent review time and a selection protocol that prevents seeing the same case twice from influencing the result.
