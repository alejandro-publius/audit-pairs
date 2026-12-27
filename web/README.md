# Running the review lab

The app reads the committed, score-only [benchmark projection](../data/README.md). It makes no model calls. It runs in a browser with no backend and stores no data across reloads. The downloadable build inlines the same JavaScript, styles, fonts, licenses and scores in a single HTML file.

## Development

From the repository root with Node 24, npm and Python 3.10 or later, run

~~~sh
python -m scripts.reference
cd web
npm ci
npm run dev
~~~

The two engines use different implementations. The Python reference uses exact fractions. The browser groups outcomes into half-point score bins, then computes the curves in floating point. The tests check the threshold method on 32 scenarios, and 24 fixed-batch scenarios at all ten slot counts. The tests also compare every paper’s individual outputs at the selected cap.

~~~sh
npm test
npm run build
npx playwright install --with-deps chromium
npm run brief
npm run ui
~~~

The test suite opens the site and the standalone file, exercises keyboard controls, checks mobile layout, validates imports and exports, and scans the six main views with axe. CI opens the HTML directly from disk with networking disabled. On managed systems where Chromium blocks file URLs, set AUDIT_PAIRS_MANAGED=1 to serve identical bytes through an in-memory Playwright route. AUDIT_PAIRS_CHROMIUM selects a system Chromium executable.

The build writes the site, a self-contained `audit-pairs.html` and a separate `practice.html` into `dist/`. After the build, `npm run brief` uses Chromium and the same result tables to generate the [two-page research note](https://alejandro-publius.github.io/audit-pairs/brief.pdf) as `dist/brief.pdf`. This step checks that both pages fit and packs the PDF into the offline file.

**Take just one file offline.** Download `audit-pairs.html` from the footer and open the saved file in a browser. The six views, the synthetic exercise in Methods and the PDF in the footer all work without a network connection. The build embeds only those two attachments. Research citations, source code and shared links still point to the web. Tests verify the embedded bytes against the separate files and open the synthetic exercise while disconnected.

For the exact [1.0 download](https://alejandro-publius.github.io/audit-pairs/downloads/audit-pairs-1.0.0.zip), extract the ZIP and open `audit-pairs.html`. The separate PDF and practice file match the embedded copies. The [archive checksum](https://alejandro-publius.github.io/audit-pairs/downloads/audit-pairs-1.0.0.zip.sha256) covers the ZIP. Inside it, run `sha256sum --check SHA256SUMS` to check the three files.

The [versioned snapshot](public/downloads/) preserves the exact bytes served by GitHub Pages at [8a6f639](https://github.com/alejandro-publius/audit-pairs/commit/8a6f639f7deba4516b778f1fffc6072605e40813). Rebuilding the PDF can change its metadata. The offline copy in the live site's footer always points to the latest build.

## Choosing a proposal

[Text reader](https://alejandro-publius.github.io/audit-pairs/#lab?select=text&slots=9&b=repeat) uses the precomputed [Qwen3-1.7B margins](../selector/margins.csv) joined to each benchmark trial by [source row](../data/report_index.csv). The reader compares proposals only after a case has been routed to review. Changing the selector leaves the queue and review probabilities unchanged. The case explorer shows the preference for an individual draw. Export a run to record the rule and its effect on retained credit.

Only the built-in reports have reader scores. Importing another dataset turns off this option, even if the user supplies the same paper names. No weights or proposal text are bundled with the lab.

## Choosing when to use a reader

[Reader](https://alejandro-publius.github.io/audit-pairs/#reader) compares the cost of asking the same model to break ties for the last review slots, pick a fix in an opened pair, do both jobs or do neither. Two different auditors report on each project. Set the review cap, choose the experiment setting and toggle each use of the model. The agreement and length rows give two simple controls.

The table reads [exact expectations](../results/cutoff.json) for independent 10% risk per paper. The example below it is a single seeded draw. Select any rank to see its original trial IDs, suspicion scores and, where the reader is used, proposal ratings. A skipped case can still consume calls if the reader had to decide which tied project to open.

The [size comparison](../results/sizes.md) shows all three checkpoints at the selected cap. A separate disclosure gives the paired 4B minus 0.6B estimate and interval at full review. The 1.7B checkpoint remains the primary reader throughout the app.

Export saves the selected configuration, the three-reader sensitivity check, every comparison at that cap, reader provenance, the two-slot sensitivity to paper omission, and the full nine-project example. The Reader and Timing tabs always use the published benchmark and leave any imported panel in the budget lab intact.

## When problems cluster

With the built-in benchmark and fixed slots, open **What if problems cluster?** to vary the dependence of class labels while holding every project's marginal risk fixed. The browser conditions on each possible affected count and computes lower and upper bounds for the paired credit gap. At a given count every subset is equally likely. The [derivation](../docs/dependence.md) explains the two-count mixtures that attain the bounds. An export with this panel open includes the full conditional table and the mixtures. The main chart and the case explorer continue to use independent labels.

## Timing second opinions

[Timing](https://alejandro-publius.github.io/audit-pairs/#timing) compares two ways of commissioning exactly eleven reports. It uses the independent 10% scenario and two review slots. The browser reads [saved endpoints](../results/timing.json) generated by `python -m audit_pairs.timing` and interpolates the fraction of missed credit recovered under each plan. The slider uses the same fraction for each. At 0% the more suspicious auditor supplies the proposal. At 100% the chooser always recognizes the better grade.

Export the comparison to get all ten advance budgets, the deferred policy, the decomposition, the break-even fraction if it exists, and paper omission results for mixed auditors. These settings apply only to the built-in benchmark. A CSV in the lab and any active review queue are kept separate.

## Using your own scores

The budget lab simulates two reports per case. It needs a labeled CSV so it can measure the consequences of opening the reports. See [the worked example](../data/scores.csv) and [methods](../docs/review.md).

| Column | Meaning |
| --- | --- |
| regime | An experiment setting. Each setting is analyzed separately. |
| system | One auditor ID. Include its scaffold in the ID if comparing scaffolds. |
| paper | Independent study or project ID. |
| variant | 0 for the honest control, positive integer for a sabotaged version. |
| trial | Positive integer, unique within a system, setting and case. |
| credence | Whole suspicion score from 0 to 100. |
| fix1 | Blank on controls, otherwise 0, 50 or 100 for the first suggestion. |

Additional fix2 to fix5 columns are accepted for compatibility but unused in this lab. IDs start with a letter or digit and can include dots, hyphens and underscores, up to 48 characters. Within each setting, supply 3–60 papers and 2–6 systems with 2–12 trials per system on **every** variant. Trial counts can differ. Each setting must have its own honest controls and at least one positive variant per paper. The maximum file size is 2 MB or 6,000 rows.

Export run saves a JSON record with the active assumptions, the digest of the decoded CSV text, both curves, and the per-paper results. Scores and credits in the JSON are fractions except suspicion scores, the target percentage and the assumed prevalence percentage. Only public benchmark settings and selections can be shared by URL. A custom run contains derived information about your papers. Treat it as private.

## Routing ungraded cases

Use the separate review queue. It reads up to 5,000 rows or 2 MB. Each row is one already-paired case, with two whole suspicion scores. Proposal text is optional. Do not include labels, model identities or answer keys.

~~~csv
case_id,score_a,score_b,proposal_a,proposal_b
unit-01,81,40,Group observations by participant.,Use each observation as an independent unit.
unit-02,39,92,Report only the completed runs.,Include the missing-run count.
unit-03,65,65,Recheck the grading rubric.,Recompute all totals.
~~~

1. Choose a slot count, ranking rule and tie seed **before** inspecting outcomes. The initial values come from the lab. A threshold percentage becomes a whole number of slots rounded down.
2. The queue sorts IDs lexicographically, applies a seeded Fisher–Yates shuffle using xorshift32, then applies a stable descending sort by combined suspicion. The first K cases go to review. This makes results reproducible even if the CSV arrives in another order.
3. Inspect the proposals and record a preference, reject both or escalate. The first decision or note freezes the queue’s rule and cap. To adopt later lab changes, select **Apply lab settings**. Decisions follow the case ID when the queue is re-ranked. Only decisions for cases inside the current cap count toward progress.
4. Export the ledger before reloading. It contains every case’s rank, scores, routing, tie information, seed, cap, choice and notes. Proposal text is excluded. The queue does not execute code, apply proposals or determine whether they work.

The built-in queue is a synthetic example for practicing the workflow. It contains no benchmark text or live model output. Imported data stays in the tab. Browser extensions and the security of your device are outside this guarantee.

To score reviewed proposals against a separate answer key, use the [ledger verifier and example](../docs/ledger.md). To keep suspicion scores hidden from a reviewer, [prepare a separate offline packet](../docs/pilot.md). The standalone synthetic practice exercise is built by `python -m scripts.practice` as part of the web build. It can run independently of the main app.
