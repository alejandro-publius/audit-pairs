# Does the text-selection result hold at other model sizes?

This secondary check was specified while the [1.7B experiment](selector-plan.md) was running and before scoring its outcomes. The original primary test and reader stay fixed. Two neighboring sizes from the same Qwen3 release provide a check on sensitivity to the reader. All three see the same data. This adds no new independent papers.

## Fixed comparisons

Keep the text processing, prompts, answer-key reversal, quantization family, inference settings and grade join unchanged. Use all 600 source rows, including two blank controls. Run the smaller 0.6B and larger 4B model once each, without prompt tuning or selecting a winner for use in the main analysis. Verify the model file against its published SHA-256 digest. If a model cannot be run, disclose the reason.

| Qwen3 reader | Official Q8_0 revision | Role |
| --- | --- | --- |
| 0.6B | [23749fe](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/tree/23749fefcc72300e3a2ad315e1317431b06b590a) | Smaller check |
| 1.7B | [90862c4](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/tree/90862c4b9d2787eaed51d12237eafdfe7c5f6077) | Primary reader |
| 4B | [bc64014](https://huggingface.co/Qwen/Qwen3-4B-GGUF/tree/bc640142c66e1fdd12af0bd68f40445458f3869b) | Larger check |

The main quantity for each reader is its mean selected first-proposal grade minus the higher-suspicion rule, with full review and experiments allowed, averaged over mixed pairs and then over variants within paper and papers. Show paper-level paired percentile intervals and all three sets of differences. Report the 4B minus 0.6B contrast on the same papers. Inspect whether selected credit increases monotonically across these three checkpoints, with no fitted scaling law.

Report limited experiment access and two-slot results as secondary. Include the rate of changed yes/no decisions after reversing the answer key and the frequency with which **the preferred proposal** actually changes across model sizes. For that comparison use half weight for a tie against a strict preference and zero if both are tied. Include the same measure restricted to pairs with unequal grades, retaining the original paper and variant weights before conditioning. Show the share of original comparison mass in this subset.

## Interpretation

The three checkpoints share a model family and may share training data, inductive biases and benchmark exposure. The study cannot estimate a pure effect of parameter count. Holding the prompt fixed may disadvantage some sizes. Different CPU cache behavior and system load also make wall time an unreliable cost comparison. The 1.7B result remains the one in the interactive selector even if another checkpoint scores better.
