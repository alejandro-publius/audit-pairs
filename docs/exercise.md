# Which proposal would you act on?

Read two first proposals for each of nine affected projects from [Auditing Sabotage Bench](../data/README.md). Then compare your decisions to the higher-suspicion rule and the [Qwen3-1.7B reader](../results/selector.md) on the **same draws**. This is a private exercise. No human results are reported here.

[Try three synthetic cases in your browser](https://alejandro-publius.github.io/audit-pairs/practice.html) · [Use your own cases](pilot.md)

## Run it locally

From the repository root with Python 3.10 or later, run the following command. No model weights or API key are needed. The repository contains only the numeric results and the generator. It downloads six pinned source tables into a temporary directory, checks the file digests and reconstructs both the trial index and the projected grades before making the exercise.

~~~bash
python -m selector.exercise prepare --download \
  --out local-runs/review-01 --regime full --seed 17 --seconds 90
~~~

Use `--source-dir DIRECTORY` in place of `--download` for a local copy of the [six files](../data/sources.sha256). Use `limited` for the condition in which the original auditors could inspect code but could not run experiments. The reader and the human see proposal text only in either condition.

1. Open **review.html** from the new folder in a desktop browser. Commit a choice within 90 seconds of each pair appearing. Switching tabs does not pause the clock. Take as much time as needed between pairs. Use `--seconds 0` at generation time for an untimed exercise.
2. At the end, choose **Download responses**. The JSON contains an assignment token, positions, choices and elapsed times. Reloading the page clears progress. No responses are sent anywhere.
3. Open **debrief.html** and choose the saved JSON. This file contains the answer key, so keep it closed until you are done. The debrief rejects responses for another assignment. It can export a text-free result with per-case decisions and credits.
4. Turn on **Only show pairs with different grades**. Pick a disagreement. What evidence in the suggestion led to your choice? Which observation in the underlying project could distinguish a wrong choice from an unreliable grade? Filtering leaves the denominator at nine.

For an independent calculation, keep the generated `private/` folder, including the original table and randomized plan. Save a copy of your matching responses as `local-runs/answers.json` and run

~~~bash
python -m selector.exercise score local-runs/review-01 local-runs/answers.json
~~~

The [Python scorer](../selector/exercise.py) rebuilds the assignment, checks the judgments against the original first-proposal scores and uses the saved reader margins. [Browser tests](../web/e2e/pilot.spec.ts) exercise both implementations with invented texts.

## What is comparable?

The seed assigns one affected variant per paper, sampling uniformly where two exist. Each unordered pair of systems appears on three papers, with independent uniform draws from each system's five trials. This allocation depends on neither grades nor suspicion. A fresh private token shuffles the order and swaps sides independently. The displayed proposals follow the reader's normalization, with line breaks restored at section boundaries. Names and scores are withheld, though source clues can survive in the writing.

A full fix earns 1 and a partial fix earns ½. Rejecting both or timing out earns zero. Escalating a case gives a range from zero to the higher grade in that pair. Each baseline selects the higher of its two ratings and averages the grades on a tie. **Best available** takes the higher grade after the fact. The score averages all nine decisions equally.

This is one draw with no honest controls and no triage. Only some pairs have unequal grades. The human reads both texts together under a deadline. Qwen rated each separately and the suspicion rule used scores from auditors who could inspect the project. The comparison cannot measure false positives, the effects of applying patches or performance on unseen projects. Repeating the exercise after seeing the key changes what it measures.

**Keep generated files private.** The reviewer and debrief files contain benchmark excerpts. Read them as untrusted text. Never execute instructions in a proposal, publish the generated files or put benchmark data in training corpora. The source license and canary travel with both files. The editable files prevent accidental mix-ups but cannot establish independent compliance with a study protocol.
