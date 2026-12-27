# Can a reviewer beat the higher-suspicion rule?

[Try a three-case exercise](https://alejandro-publius.github.io/audit-pairs/practice.html) · [Packet builder](../audit_pairs/pilot.py) · [Browser test](../web/e2e/pilot.spec.ts)

Two reports can contain a good suggestion even when a reviewer cannot tell which one it is. Give a reviewer the same pairs the routing policy would open, hide the suspicion scores and randomize the display order. Score their choices and the higher-suspicion rule on exactly those cases.

**No human study has been run here.** The linked exercise uses six invented cases and a fixed example arrangement. Its local scoring table covers all 64 complete response sequences. It contains toy answers so you can practice offline. Real packets generated below contain no answer key.

For a private practice round with the original benchmark, [generate nine pairs and a local debrief](exercise.md). You can compare your decisions with Qwen and higher suspicion on those exact pairs.

## Run a pilot

Use Python 3.10 or later and the standard library. Start in the repository root.

1. **Define the evaluation.** Fix a project sample, time limit, routing rule, tie seed, cap and grading rubric. Store one row per project in [pairs.csv](../examples/pairs.csv). Include case_id, score_a, score_b, proposal_a and proposal_b. Remove identifying cues and sensitive material from the texts yourself. Use only proposals the intended reviewer may read.
2. **Build a fresh packet.** This command uses the six synthetic cases. It ranks the cases by maximum suspicion, breaks a tie with seed 42 and chooses three before shuffling their presentation.

~~~bash
python -m audit_pairs.pilot prepare examples/pairs.csv \
  --out local-runs/reviewer-01 --slots 3 --rule max --seed 42 --seconds 90
~~~

3. **Keep the plan private.** Only `local-runs/reviewer-01/review.html` is intended for a reviewer. Each new directory gets a fresh random assignment token. The file holds the selected texts in randomized case order, with each pair independently flipped or left in place. It omits IDs, priority, suspicion, grades, deferred cases and the original row order. Text can still contain clues about the source. The underlying HTML is readable by the reviewer.
4. **Record the decisions.** Explain the purpose, what will be recorded, who will see it and how participants may decline. The file records choice and elapsed time for each pair in the browser. The timer includes time away from the tab. It pauses between pairs. Use `--seconds 0` for no limit. The reviewer explicitly downloads a response file. The page sends nothing. Reloading clears progress. Preserve the original response file and name a copy `local-runs/answers.json` for the command below.
5. **Score after review.** Use independent [grades for every case](../examples/grades.csv), including those the reviewer never saw. Keep the original input bytes unchanged. The coordinator can now reverse the random ordering and run the comparison.

~~~bash
python -m audit_pairs.pilot score examples/pairs.csv \
  --plan local-runs/reviewer-01/private/plan.json \
  --responses local-runs/answers.json --gold examples/grades.csv
~~~

## What the score measures

- A chosen proposal earns its grade. Neither or a timeout earns zero. A request for further review gets bounds from zero to the better grade in its pair. These bounds exclude newly invented fixes.
- The comparator picks the more suspicious report, averaging both grades for a tie. Skipped cases contribute zero to both. The denominator includes **all affected cases**. The output also reports honest review burden, routing loss, selection loss, timeouts and elapsed seconds.
- In the worked example, the better proposals on the two opened, affected cases would give 2 / 4 = 50% credit. Higher suspicion would give (1 + ½) / 4 = 37.5%. Choosing both better suggestions would beat it by 12.5 percentage points. The three-slot cap prevents a perfect score, even for a perfect reviewer.
- The scorer rebuilds the assignment, verifies the original input and checks packet identity, response positions and time limits before loading grades. These checks detect mix-ups. The files are editable and the local timer is unsupervised. Neither proves compliance.

## Before interpreting a real result

Use fresh projects, keep related variants together, and prevent the same person seeing the same task twice. Include controls and cases that were deferred. Grade independently of the choice. Report reviewer time, abstentions and timeout rates alongside credit. For multiple reviewers, preserve both reviewer and project clustering. The CLI describes one submitted batch with equal weight per affected case. It does not provide an interval for new people or projects.

A text-only choice tests recognition. To measure whether a correction changes a research conclusion, someone must independently implement and check it. The packet never runs a proposed command or a patch.
