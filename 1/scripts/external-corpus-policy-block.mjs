/**
 * Generic third-party corpus entrypoints remain blocked. Dedicated RUNTIME-30
 * statistical and private-neural training pipelines may use only the exact
 * 30-source owner allowlist after per-work provenance/license verification.
 * This guard closes generic acquisition, persistence, processing, training and
 * product-integration entrypoints; it does not disable the dedicated trainers.
 */
const message = [
  "EXTERNAL CORPUS OPERATION BLOCKED: generic and legacy corpus operations are not authorized.",
  "Non-allowlisted external resources remain blocked; reference consultation does not authorize acquisition, processing, evaluation, training or incorporation.",
  "Only works individually verified as CC0 1.0 or public domain, recorded in the versioned RUNTIME-30 allowlist, may enter the dedicated statistical and private project-owned neural trainers.",
  "The allowlist is expandable by source count, but every work requires its own verified rights, provenance, language/variant and integrity record before acquisition.",
  "The 2026-12-06 neural authorization permits private project-owned checkpoints; it does not permit third-party models, weights, code, APIs, generic adapters, raw-text persistence, or product/library incorporation.",
  "Tatoeba, Universal Dependencies, LitBank, StorySparkQA and every unreviewed adapter remain blocked. Common Voice is usable only through the exact individually authorized CC0 entries and dedicated trainer path.",
  "See the RUNTIME-30 source registry and the current project permissions."
].join("\n");
process.stderr.write(message + "\n");
process.exitCode = 9;
