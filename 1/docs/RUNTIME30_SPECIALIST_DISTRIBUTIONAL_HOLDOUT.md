# RUNTIME-30 specialist distributional holdout gate

**Scope:** private self-supervised specialist pretraining only. This is not a linguistic-comprehension, interpretation-accuracy, or Gold evaluation.

## Why this gate exists

The specialist checkpoint stores hashed, unlabelled distributional features. It does not contain adjudicated parses or meaning labels. Requiring a Gold ordinary/ambiguous/adversarial case matrix for that artifact was correctly preventing checkpoint promotion, because no reviewed 30-language case set currently exists. This change does not invent such a set or weaken the Gold gate.

## Evaluation design

Each training cycle evaluates the same nine specialist layers on the first 1,500 Unicode code points of one reserved complete work per base language (30 different source works). The holdout work is removed before statistical, neural, or specialist training. The evaluator checks the immutable work-level `sourceId` against both baseline and candidate training ledgers; source-version hashes are retained as metadata but never treated as independent works.

A changed specialist checkpoint is compared against either:
- the previous compatible specialist checkpoint, when its source ledger is available; or
- a deterministic bootstrap baseline built from one authorized training work per language, excluding the independent holdout. The candidate uses the full authorized training partition.

The report provides two per-language measures, each macro-averaged equally over the nine layers:

- **Independent feature coverage:** fraction of distinct hashed features extracted from the held-out work that are retained in the training profile.
- **Independent cross-source feature coverage:** fraction of held-out features that match retained training features supported by at least two distinct training works.

Both metrics are descriptive measures of distributional transfer/generalization. They do not prove lexical correctness, morphological function, syntax, semantics, idiomaticity, pragmatics, or cultural interpretation. Hash overlap can reflect repeated surface patterns. They must never be presented as accuracy or comprehension.

## Promotion boundary

The private specialist pretraining checkpoint may pass this separate gate only when all 30 languages and all nine layers have complete hashed evidence, every holdout is source-disjoint from baseline and candidate training, the per-language metrics are finite and internally reconciled, and there are no per-language regressions in either measure. The cycle still needs the existing statistical and neural independent holdout gates.

The existing adjudicated specialist Gold path remains unchanged: it still requires one disjoint source per language and ordinary, ambiguous, and adversarial reviewed cases. A distributional report cannot satisfy or impersonate that Gold matrix. The runtime diagnostic remains explicitly inconclusive and is not converted into correctness evidence.

Raw holdout text is processed transiently to derive hashes and feature counts; it is not included in the report or checkpoint.
