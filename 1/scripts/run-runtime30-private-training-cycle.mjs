#!/usr/bin/env node
/**
 * Private RUNTIME-30 training cycle.
 *
 * Pulls the previous three-engine bundle from a verified private store,
 * resumes training with the approved CC0/public-domain allowlist, then
 * encrypts and round-trip verifies the new bundle before the runner is cleaned.
 * Raw corpus text and plaintext checkpoints never enter Git or public artifacts.
 */
import { chmod, lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createHash, hkdfSync } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  encryptRuntime30PrivateCheckpoint,
  decryptRuntime30PrivateCheckpoint,
} from "../dist/runtime30-private-checkpoint-crypto.js";
import { runEncryptedApprovedTraining } from "./train-encrypted-approved-literature-runtime30.mjs";
import {
  pullRuntime30Checkpoint,
  pushRuntime30Checkpoint,
  encryptRuntime30Checkpoint,
  decryptRuntime30Checkpoint,
} from "./runtime30-private-checkpoint-store.mjs";
import {
  RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE,
  assertRuntime30TrainingSourceCountsPerLanguage
} from "./runtime30-training-source-diversity.mjs";
import { summarizeRuntime30AcceptedLearning } from "./runtime30-parameter-delta.mjs";
export { RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE } from "./runtime30-training-source-diversity.mjs";

const AREA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPOSITORY_ROOT = path.resolve(AREA, "..");
const KEY_ENV = "RUNTIME30_CHECKPOINT_ENCRYPTION_KEY";
const URL_ENV = "RUNTIME30_CHECKPOINT_STORE_URL";
const TOKEN_ENV = "RUNTIME30_CHECKPOINT_STORE_TOKEN";
const CACHE_ENV = "RUNTIME30_CHECKPOINT_CACHE_PATH";
// The legacy automatic push workflow still passes 36k explicitly. Promote that
// one automatic fallback inside the in-scope runner so every language keeps
// enough post-holdout text for the unchanged two-independent-work floor.
export const RUNTIME30_AUTOMATIC_PUSH_MAX_CODE_POINTS = 120_000;
const LEGACY_AUTOMATIC_PUSH_MAX_CODE_POINTS = 36_000;
export const RUNTIME30_BASE_LANGUAGE_TAGS = Object.freeze([
  "en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur",
  "tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta",
]);


function fail(message, code = "RUNTIME30_PRIVATE_TRAINING_CYCLE_FAILED") {
  throw Object.assign(new Error(message), { code });
}
/**
 * A full retrain rebuilds statistical and neural engines from approved data.
 * The specialist may be skipped only when its exact previous checkpoint is
 * reused unchanged; this is not counted as specialist training or promotion.
 * Neural adapter-only replay is never a full rebuild.
 */
export function assertRuntime30FullRetrainCompleted(training, requested) {
  if (requested !== true) return true;
  const engines = training?.engineTrainingExecuted;
  if (!engines || engines.statistical !== true || engines.neural !== true) {
    fail("A requested full retrain did not rebuild the statistical and neural engines.", "FULL_RETRAIN_INCOMPLETE");
  }
  if (engines.specialist !== true ||
      training?.specialistTrainingMode === "reused-unchanged-checkpoint" ||
      training?.specialistCorpusCheckpointReused === true) {
    fail("A requested full retrain must rebuild the specialist corpus engine; unchanged checkpoint reuse is not a full three-engine rebuild.", "FULL_RETRAIN_INCOMPLETE");
  }
  const neuralRebuiltFromScratch =
    training?.neuralFullCorpusRebuild === true &&
    training?.neuralTrainingCheckpointResumed === false &&
    training?.neuralReplayCompatibleBaseline === false &&
    training?.neuralIncrementalUpdateScope === "all-parameters" &&
    training?.neuralTrainingMode === "full-corpus-rebuild-from-approved-sources" &&
    typeof training?.neuralBaselinePreservedForEvaluation === "boolean";
  if (!neuralRebuiltFromScratch) {
    fail("A requested full retrain reused neural checkpoint weights or ran an adapter-only replay; all neural parameters must be rebuilt from the authorized training partition.", "FULL_RETRAIN_INCOMPLETE");
  }
  return true;
}

/**
 * Acquisition volume is not learning. Every executed engine must report a
 * complete canonical 30-language parameter-delta ledger. A deterministic
 * no-op in one engine is reported as unchanged, while the cycle proceeds only
 * when at least one engine has a positive numeric delta. Independent pre/post
 * holdout quality is still required before any candidate checkpoint is saved.
 * Examples and processed records are deliberately ignored as evidence.
 */
export function assertRuntime30NewLearningApplied(training, required) {
  if (required !== true) return true;
  const engines = training?.engineTrainingExecuted;
  if (!engines || typeof engines !== "object") {
    fail("The cycle did not report which model engines actually executed.", "NO_NEW_LEARNING_APPLIED");
  }
  const executed = Object.entries(engines).filter(([, value]) => value === true);
  if (training?.trainingExecuted !== true || executed.length === 0) {
    const reusedAllEngines = ["statistical", "neural", "specialist"].every(engine =>
      training?.engineTrainingExecuted?.[engine] === false &&
      training?.[engine + "TrainingMode"] === "reused-unchanged-checkpoint"
    );
    fail(
      reusedAllEngines
        ? "All three engines reused unchanged checkpoints because no new approved source versions entered their training partitions; acquisition, probes and checkpoint serialization are not learning."
        : "The cycle did not execute a model engine; acquisition and validation alone are not new learning.",
      "NO_NEW_LEARNING_APPLIED"
    );
  }

  // Engines may legitimately finish with different deltas: rebuilding a
  // deterministic statistical profile from an unchanged source partition can
  // produce the exact same counters while the neural model learns new tensors.
  // Validate every executed engine's full 30-language ledger, but require at
  // least one engine to demonstrate a real numeric change before continuing
  // to the independent pre/post quality gate.
  let enginesWithVerifiedChanges = 0;
  for (const [engine] of executed) {
    const delta = training?.[engine + "ParameterDelta"];
    const rows = delta?.perLanguage;
    const tags = Array.isArray(rows) ? rows.map(row => row?.languageTag) : [];
    const changedCountsValid = Array.isArray(rows) && rows.every(row =>
      Number.isSafeInteger(row?.changedParameterCount) &&
      row.changedParameterCount >= 0
    );
    const totalChanged = delta?.changedParameterCount;
    const parameterCount = delta?.parameterCount;
    const statusMatchesCount =
      (delta?.status === "changed" && Number.isSafeInteger(totalChanged) && totalChanged > 0) ||
      (delta?.status === "unchanged" && Number.isSafeInteger(totalChanged) && totalChanged === 0);
    if (!statusMatchesCount ||
        !Number.isSafeInteger(parameterCount) || parameterCount < totalChanged ||
        !changedCountsValid ||
        !Array.isArray(rows) || rows.length !== RUNTIME30_BASE_LANGUAGE_TAGS.length ||
        new Set(tags).size !== RUNTIME30_BASE_LANGUAGE_TAGS.length ||
        tags.some(tag => !RUNTIME30_BASE_LANGUAGE_TAGS.includes(tag)) ||
        RUNTIME30_BASE_LANGUAGE_TAGS.some(tag => !tags.includes(tag))) {
      fail("Engine " + engine + " was marked as executed without a valid numeric parameter delta and a complete canonical 30-language ledger.", "ENGINE_PARAMETER_DELTA_MISSING");
    }
    // Per-language neural rows measure language embeddings; shared embeddings,
    // position tensors and output weights are reported separately. Therefore
    // the sum of language rows must not exceed the global tensor delta.
    const perLanguageChanged = rows.reduce((sum, row) => sum + row.changedParameterCount, 0);
    if (!Number.isSafeInteger(perLanguageChanged) || perLanguageChanged > totalChanged) {
      fail("Engine " + engine + " has an inconsistent per-language parameter delta.", "ENGINE_PARAMETER_DELTA_MISSING");
    }
    if (delta.status === "changed") enginesWithVerifiedChanges++;
  }
  if (enginesWithVerifiedChanges === 0) {
    fail("No executed engine changed numeric model parameters; source acquisition, profile recomputation and processed examples do not count as learning.", "NO_NEW_LEARNING_APPLIED");
  }
  return true;
}

export function assertRuntime30PrePostNonRegression(training, required) {
  if (required !== true || training?.trainingExecuted !== true) return true;
  const evaluation = training?.prePostHoldoutEvaluation;
  const statistical = evaluation?.statistical;
  const neural = evaluation?.neural;
  const specialist = evaluation?.specialist;
  const specialistDistributional = specialist?.evaluationKind === "independent-source-distributional-generalization";
  const complete = section => section?.status === "comparable" &&
    section.completeLanguageCoverage === true &&
    section.languagesCompared === RUNTIME30_BASE_LANGUAGE_TAGS.length;
  // The specialist currently exposes source-disjoint runtime diagnostics, not
  // adjudicated Gold accuracy. It may be omitted from promotion only when its
  // checkpoint is provably unchanged and the specialist engine did not execute.
  // A changed/rebuilt specialist checkpoint still requires its own comparable
  // 30-language ordinary/ambiguous/adversarial evaluation and cannot piggyback
  // on neural or statistical gains.
  // RUNTIME30-RETRAIN-NEURAL-120K: keep neural/statistical promotion independent
  // while requiring exact unchanged-specialist evidence before omitting Gold.
  const specialistDelta = training?.specialistParameterDelta;
  const specialistDeltaRows = specialistDelta?.perLanguage;
  const specialistDeltaTags = Array.isArray(specialistDeltaRows)
    ? specialistDeltaRows.map(row => row?.languageTag)
    : [];
  const specialistUnchangedAndReused =
    training?.engineTrainingExecuted?.specialist === false &&
    training?.specialistTrainingMode === "reused-unchanged-checkpoint" &&
    specialistDelta?.status === "unchanged" &&
    specialistDelta?.changedParameterCount === 0 &&
    Number.isSafeInteger(specialistDelta?.parameterCount) &&
    specialistDelta.parameterCount > 0 &&
    Array.isArray(specialistDeltaRows) &&
    specialistDeltaRows.length === RUNTIME30_BASE_LANGUAGE_TAGS.length &&
    new Set(specialistDeltaTags).size === RUNTIME30_BASE_LANGUAGE_TAGS.length &&
    RUNTIME30_BASE_LANGUAGE_TAGS.every(tag =>
      specialistDeltaRows.some(row =>
        row?.languageTag === tag &&
        Number.isSafeInteger(row.changedParameterCount) &&
        row.changedParameterCount === 0
      )
    );
  if (!complete(statistical) || !complete(neural) ||
      (!specialistUnchangedAndReused && !complete(specialist))) {
    fail("A newly trained checkpoint requires comparable independent-source holdouts for all 30 languages in every changed engine; an unmeasured specialist is allowed only when its checkpoint is explicitly unchanged and reused.", "PREPOST_QUALITY_GATE_FAILED");
  }
  const requiredScenarios = ["ordinary", "ambiguous", "adversarial"];
  if (!specialistUnchangedAndReused) {
    if (specialistDistributional) {
      const rows = specialist?.independentSourcesPerLanguage;
      const expectedLayers = ["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","cultural-pragmatics","idioms","ambiguity"];
      if (specialist.promotionScope !== "private-self-supervised-distributional-pretraining-only" ||
          specialist.goldValidation !== false || specialist.humanReviewed !== false ||
          specialist.correctnessAccuracy !== null || specialist.correctInterpretationAccuracy !== null ||
          !["previous-compatible-checkpoint","bootstrap-one-source-per-language"].includes(specialist.baselineKind) ||
          specialist.independentSourceCount !== RUNTIME30_BASE_LANGUAGE_TAGS.length ||
          specialist.trainingSourceOverlapCount !== 0 || specialist.layerCount !== expectedLayers.length ||
          !Array.isArray(rows) || rows.length !== RUNTIME30_BASE_LANGUAGE_TAGS.length) {
        fail("Distributional specialist evaluation must explicitly remain non-Gold, cover nine layers and use one disjoint independent source per language.", "PREPOST_QUALITY_GATE_FAILED");
      }
      const seenTags = new Set();
      const seenSources = new Set();
      for (const row of rows) {
        if (!row || !RUNTIME30_BASE_LANGUAGE_TAGS.includes(row.languageTag) ||
            seenTags.has(row.languageTag) ||
            typeof row.sourceId !== "string" || row.sourceId.trim().length === 0 ||
            seenSources.has(row.sourceId) ||
            typeof row.inputSha256 !== "string" || !/^[a-f0-9]{64}$/iu.test(row.inputSha256) ||
            !Number.isSafeInteger(row.holdoutCodePoints) || row.holdoutCodePoints < 1 ||
            row.layerCount !== expectedLayers.length || !Array.isArray(row.layers) ||
            row.layers.length !== expectedLayers.length) {
          fail("Distributional holdout provenance must identify one unique, hashed, non-empty independent source per language.", "PREPOST_QUALITY_GATE_FAILED");
        }
        const seenLayers = new Set();
        for (const layer of row.layers) {
          const layerCounts = [
            layer?.observedFeatureCount,
            layer?.beforeMatchedFeatureCount,
            layer?.beforeCrossSourceMatchedFeatureCount,
            layer?.afterMatchedFeatureCount,
            layer?.afterCrossSourceMatchedFeatureCount
          ];
          const layerRatios = [
            layer?.beforeFeatureCoverage,
            layer?.beforeCrossSourceFeatureCoverage,
            layer?.afterFeatureCoverage,
            layer?.afterCrossSourceFeatureCoverage
          ];
          if (!layer || !expectedLayers.includes(layer.layer) || seenLayers.has(layer.layer) ||
              !layerCounts.every(Number.isSafeInteger) ||
              layer.observedFeatureCount < 1 ||
              layer.beforeMatchedFeatureCount < 0 ||
              layer.afterMatchedFeatureCount < 0 ||
              layer.beforeCrossSourceMatchedFeatureCount < 0 ||
              layer.afterCrossSourceMatchedFeatureCount < 0 ||
              layer.beforeMatchedFeatureCount > layer.observedFeatureCount ||
              layer.afterMatchedFeatureCount > layer.observedFeatureCount ||
              layer.beforeCrossSourceMatchedFeatureCount > layer.beforeMatchedFeatureCount ||
              layer.afterCrossSourceMatchedFeatureCount > layer.afterMatchedFeatureCount ||
              !layerRatios.every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
            fail("Distributional specialist layer evidence is incomplete or malformed.", "PREPOST_QUALITY_GATE_FAILED");
          }
          const denominator = layer.observedFeatureCount;
          const consistentRatios = [
            [layer.beforeFeatureCoverage, layer.beforeMatchedFeatureCount / denominator],
            [layer.beforeCrossSourceFeatureCoverage, layer.beforeCrossSourceMatchedFeatureCount / denominator],
            [layer.afterFeatureCoverage, layer.afterMatchedFeatureCount / denominator],
            [layer.afterCrossSourceFeatureCoverage, layer.afterCrossSourceMatchedFeatureCount / denominator]
          ];
          if (consistentRatios.some(([reported, calculated]) => Math.abs(reported - calculated) > 1e-12)) {
            fail("Distributional specialist coverage ratios do not reconcile with hashed-feature counts.", "PREPOST_QUALITY_GATE_FAILED");
          }
          seenLayers.add(layer.layer);
        }
        if (seenLayers.size !== expectedLayers.length ||
            expectedLayers.some(layer => !seenLayers.has(layer))) {
          fail("Every independent specialist source must contain the exact nine-layer evaluation.", "PREPOST_QUALITY_GATE_FAILED");
        }
        const metricRows = [
          ["independentFeatureCoverage", "beforeFeatureCoverage", "afterFeatureCoverage"],
          ["independentCrossSourceFeatureCoverage", "beforeCrossSourceFeatureCoverage", "afterCrossSourceFeatureCoverage"]
        ];
        for (const [metricKey, beforeKey, afterKey] of metricRows) {
          const metricRow = specialist.comparisons?.[metricKey]?.perLanguage?.find(item =>
            (item?.languageTag ?? item?.languageBase) === row.languageTag
          );
          const meanBefore = row.layers.reduce((sum, layer) => sum + layer[beforeKey], 0) / expectedLayers.length;
          const meanAfter = row.layers.reduce((sum, layer) => sum + layer[afterKey], 0) / expectedLayers.length;
          if (!metricRow || !Number.isFinite(metricRow.before) || !Number.isFinite(metricRow.after) ||
              Math.abs(metricRow.before - meanBefore) > 1e-12 ||
              Math.abs(metricRow.after - meanAfter) > 1e-12 ||
              Math.abs(metricRow.delta - (meanAfter - meanBefore)) > 1e-12) {
            fail("Per-language specialist summary metrics do not reconcile with the nine-layer source evidence.", "PREPOST_QUALITY_GATE_FAILED");
          }
        }
        seenTags.add(row.languageTag);
        seenSources.add(row.sourceId);
      }
      if (seenTags.size !== RUNTIME30_BASE_LANGUAGE_TAGS.length ||
          RUNTIME30_BASE_LANGUAGE_TAGS.some(tag => !seenTags.has(tag))) {
        fail("Distributional specialist evaluation must include all 30 base languages exactly once.", "PREPOST_QUALITY_GATE_FAILED");
      }
    } else {
  const specialistSources = specialist?.independentSourcesPerLanguage;
  if (!Number.isSafeInteger(specialist.independentSourceCount) ||
      specialist.independentSourceCount !== RUNTIME30_BASE_LANGUAGE_TAGS.length ||
      specialist.trainingSourceOverlapCount !== 0 ||
      !Array.isArray(specialist.scenarioCoverage) ||
      !requiredScenarios.every(scenario => specialist.scenarioCoverage.includes(scenario)) ||
      !Array.isArray(specialistSources) ||
      specialistSources.length !== RUNTIME30_BASE_LANGUAGE_TAGS.length) {
    fail("Specialist evaluation requires exactly one disjoint independent source per language and all three scenario classes.", "PREPOST_QUALITY_GATE_FAILED");
  }
  const specialistSourceTags = new Set();
  const specialistSourceIds = new Set();
  for (const row of specialistSources) {
    if (!row || typeof row.languageTag !== "string" ||
        !RUNTIME30_BASE_LANGUAGE_TAGS.includes(row.languageTag) ||
        specialistSourceTags.has(row.languageTag) ||
        typeof row.sourceId !== "string" || row.sourceId.trim().length === 0 ||
        specialistSourceIds.has(row.sourceId) ||
        !Array.isArray(row.scenarioCoverage) ||
        !requiredScenarios.every(scenario => row.scenarioCoverage.includes(scenario))) {
      fail("Specialist holdout must identify a unique independent source and ordinary, ambiguous and adversarial cases for each of the 30 languages.", "PREPOST_QUALITY_GATE_FAILED");
    }
    specialistSourceTags.add(row.languageTag);
    specialistSourceIds.add(row.sourceId);
  }
  if (RUNTIME30_BASE_LANGUAGE_TAGS.some(tag => !specialistSourceTags.has(tag))) {
    fail("Specialist holdout source coverage must include every canonical base language exactly once.", "PREPOST_QUALITY_GATE_FAILED");
  }

    }
  }
  const trainingSourcesPerLanguage = training?.trainingSourcesPerLanguage;
  assertRuntime30TrainingSourceCountsPerLanguage(trainingSourcesPerLanguage, RUNTIME30_BASE_LANGUAGE_TAGS);

  const metrics = [
    [statistical.comparisons?.correctTop1, "higher", "statistical.correctTop1"],
    [statistical.comparisons?.correctTop3, "higher", "statistical.correctTop3"],
    [statistical.comparisons?.expectedLanguageScore, "higher", "statistical.expectedLanguageScore"],
    [statistical.comparisons?.expectedLanguageScoreGap, "higher", "statistical.expectedLanguageScoreGap"],
    [neural.comparisons?.meanNegativeLogLikelihood, "lower", "neural.meanNegativeLogLikelihood"],
    [neural.comparisons?.nextCodePointTop1Accuracy, "higher", "neural.nextCodePointTop1Accuracy"],
    ...(!specialistUnchangedAndReused
      ? (specialistDistributional
        ? [
            [specialist.comparisons?.independentFeatureCoverage, "higher", "specialist.independentFeatureCoverage"],
            [specialist.comparisons?.independentCrossSourceFeatureCoverage, "higher", "specialist.independentCrossSourceFeatureCoverage"]
          ]
        : [[specialist.comparisons?.correctInterpretationAccuracy, "higher", "specialist.correctInterpretationAccuracy"]])
      : [])
  ];
  const expectedTags = new Set(RUNTIME30_BASE_LANGUAGE_TAGS);
  const tolerance = 1e-12;

  // Every candidate is still evaluated on all 30 independent language holdouts.
  // Unchanged languages must remain non-regressing, but they are not required
  // to improve in a cycle that introduced no new training data for them.
  for (const [metric, direction, metricKey] of metrics) {
    if (!Number.isFinite(metric?.meanDelta) ||
        !Array.isArray(metric.perLanguage) ||
        metric.perLanguage.length !== RUNTIME30_BASE_LANGUAGE_TAGS.length) {
      fail("Every independent pre/post metric must contain exactly 30 comparable language rows.", "PREPOST_QUALITY_GATE_FAILED");
    }

    const seen = new Set();
    const regressions = [];
    let deltaSum = 0;
    let improved = 0, degraded = 0, unchanged = 0;
    for (const row of metric.perLanguage) {
      const languageTag = row?.languageTag ?? row?.languageBase;
      if (typeof languageTag !== "string" || !expectedTags.has(languageTag) || seen.has(languageTag) ||
          !Number.isFinite(row.before) || !Number.isFinite(row.after) || !Number.isFinite(row.delta)) {
        fail("Independent pre/post metrics must contain one finite, uniquely identified row for every canonical base language.", "PREPOST_QUALITY_GATE_FAILED");
      }
      seen.add(languageTag);
      const calculatedDelta = row.after - row.before;
      if (Math.abs(calculatedDelta - row.delta) > tolerance) {
        fail("Independent pre/post metric delta does not match its before/after values.", "PREPOST_QUALITY_GATE_FAILED");
      }
      deltaSum += row.delta;
      const improvedHere = direction === "higher" ? row.delta > tolerance : row.delta < -tolerance;
      const degradedHere = direction === "higher" ? row.delta < -tolerance : row.delta > tolerance;
      if (degradedHere) {
        degraded++;
        regressions.push(Object.freeze({
          languageTag,
          before: row.before,
          after: row.after,
          delta: row.delta
        }));
      } else if (improvedHere) improved++;
      else unchanged++;
    }

    const reconciliationIssues = [];
    if (seen.size !== expectedTags.size ||
        RUNTIME30_BASE_LANGUAGE_TAGS.some(tag => !seen.has(tag))) {
      reconciliationIssues.push("language-coverage");
    }
    if (Math.abs(metric.meanDelta - deltaSum / RUNTIME30_BASE_LANGUAGE_TAGS.length) > tolerance) {
      reconciliationIssues.push("mean-delta");
    }
    if (metric.improvedLanguages !== improved ||
        metric.degradedLanguages !== degraded ||
        metric.unchangedLanguages !== unchanged) {
      reconciliationIssues.push("trend-counts");
    }
    if (degraded !== 0 || reconciliationIssues.length > 0) {
      fail(
        "Independent pre/post quality gate rejected " + metricKey + ": " +
          JSON.stringify({ regressions, reconciliationIssues }),
        "PREPOST_QUALITY_GATE_FAILED"
      );
    }
  }

  // Recompute the same per-engine acceptance summary used by the trainer.
  // This credits only changed neural/statistical language parameters that
  // improve their own independent metric with the required source diversity.
  // Specialist distributional features remain diagnostic until independent
  // correctness/Gold evaluation exists; they never count as linguistic gains.
  const acceptedLearning = summarizeRuntime30AcceptedLearning({
    neural: training?.neuralParameterDelta,
    statistical: training?.statisticalParameterDelta,
    specialist: training?.specialistParameterDelta
  }, evaluation, trainingSourcesPerLanguage);

  const requireEveryChangedLanguageAccepted = engine => {
    const executed = training?.engineTrainingExecuted?.[engine] === true;
    const delta = training?.[engine + "ParameterDelta"];
    if (!executed) {
      if (delta?.status === "changed" || (Number.isSafeInteger(delta?.changedParameterCount) && delta.changedParameterCount > 0)) {
        fail("Engine " + engine + " changed parameters although the cycle did not report it as executed.", "PREPOST_QUALITY_GATE_FAILED");
      }
      return [];
    }
    if (delta?.status !== "changed") return [];
    const changedRows = delta.perLanguage?.filter(row => row?.changedParameterCount > 0) ?? [];
    const changedTags = changedRows.map(row => row.languageTag);
    if (changedRows.length === 0 || new Set(changedTags).size !== changedRows.length ||
        changedTags.some(tag => !expectedTags.has(tag))) {
      fail("Changed " + engine + " parameters must be attributable to unique canonical language rows.", "PREPOST_QUALITY_GATE_FAILED");
    }
    const acceptedTags = new Set((acceptedLearning?.[engine]?.acceptedLanguages ?? []).map(row => row.languageTag));
    const notAccepted = changedTags.filter(tag => !acceptedTags.has(tag));
    if (notAccepted.length > 0) {
      fail(
        "Changed " + engine + " parameters lack an independent per-language improvement with sufficient source diversity: " + notAccepted.join(", ") + ".",
        "PREPOST_QUALITY_GATE_FAILED"
      );
    }
    return changedTags;
  };

  const acceptedNeuralTags = requireEveryChangedLanguageAccepted("neural");
  const acceptedStatisticalTags = requireEveryChangedLanguageAccepted("statistical");
  const acceptedTags = new Set([...acceptedNeuralTags, ...acceptedStatisticalTags]);
  if (acceptedTags.size === 0 || acceptedLearning.acceptedLanguageCount === 0) {
    fail(
      "No changed neural/statistical language parameters passed independent per-language improvement and source-diversity checks; specialist-only distributional changes are not linguistic acceptance.",
      "PREPOST_QUALITY_GATE_FAILED"
    );
  }

  // The summary emitted by acquisition/training must agree with this independent
  // recomputation. Never let a stale aggregate counter certify a language.
  const reported = training?.learningAcceptanceSummary;
  if (reported) {
    const reportedTags = Array.isArray(reported.acceptedLanguageTags)
      ? [...reported.acceptedLanguageTags].sort()
      : [];
    const calculatedTags = [...acceptedLearning.acceptedLanguageTags].sort();
    if (reported.acceptedLanguageCount !== acceptedLearning.acceptedLanguageCount ||
        reported.targetLanguageCount !== acceptedLearning.targetLanguageCount ||
        reported.acceptedCoveragePercent !== acceptedLearning.acceptedCoveragePercent ||
        JSON.stringify(reportedTags) !== JSON.stringify(calculatedTags)) {
      fail("Reported learning acceptance does not reconcile with per-language parameter deltas and independent metrics.", "PREPOST_QUALITY_GATE_FAILED");
    }
  }
  return true;
}

export function validateRuntime30SpecialistSubwordSummary(summary) {
  if (!summary || typeof summary !== "object" || !Array.isArray(summary.perLanguage) ||
      summary.perLanguage.length !== RUNTIME30_BASE_LANGUAGE_TAGS.length ||
      summary.languagesWithSubwordData !== RUNTIME30_BASE_LANGUAGE_TAGS.length) {
    fail("A rebuilt specialist checkpoint must report subword metrics for all 30 base languages.", "SPECIALIST_SUBWORD_METRICS_INVALID");
  }
  const tags = new Set();
  let observations = 0, stored = 0, retained = 0;
  for (const row of summary.perLanguage) {
    if (!row || typeof row.languageTag !== "string" || !row.languageTag.trim() || tags.has(row.languageTag) ||
        !Number.isSafeInteger(row.observations) || row.observations < 1 ||
        !Number.isSafeInteger(row.storedUniqueFeatures) || row.storedUniqueFeatures < 1 ||
        !Number.isSafeInteger(row.retainedCheckpointFeatures) || row.retainedCheckpointFeatures < 1 ||
        row.retainedCheckpointFeatures > Math.min(512, row.storedUniqueFeatures) ||
        row.storedUniqueFeatures > row.observations || row.storedUniqueFeatures > 20_000) {
      fail("Specialist subword metrics contain a duplicate language or invalid feature counts.", "SPECIALIST_SUBWORD_METRICS_INVALID");
    }
    tags.add(row.languageTag);
    observations += row.observations;
    stored += row.storedUniqueFeatures;
    retained += row.retainedCheckpointFeatures;
  }
  // Per-language summaries are emitted in deterministic ordinal order by the
  // specialist trainer, not in the UI's canonical display order. Validate exact
  // set membership and uniqueness above, but do not make array position semantic.
  if (tags.size !== RUNTIME30_BASE_LANGUAGE_TAGS.length ||
      RUNTIME30_BASE_LANGUAGE_TAGS.some(tag => !tags.has(tag))) {
    fail("Specialist subword metrics must cover the exact 30 canonical RUNTIME-30 base languages.", "SPECIALIST_SUBWORD_METRICS_INVALID");
  }
  if (!Number.isSafeInteger(summary.totalObservations) || !Number.isSafeInteger(summary.totalStoredUniqueFeatures) ||
      !Number.isSafeInteger(summary.totalRetainedCheckpointFeatures) ||
      observations !== summary.totalObservations ||
      stored !== summary.totalStoredUniqueFeatures ||
      retained !== summary.totalRetainedCheckpointFeatures) {
    fail("Specialist subword aggregate counts do not match their 30 per-language rows.", "SPECIALIST_SUBWORD_METRICS_INVALID");
  }
  return true;
}
function isOutsideRepository(candidate) {
  const relative = path.relative(REPOSITORY_ROOT, path.resolve(candidate));
  return relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative);
}
export function deriveRuntime30CheckpointKey(token) {
  if (typeof token !== "string" || token.length < 32) {
    fail(TOKEN_ENV + " must be a high-entropy GitHub token (at least 32 characters) to derive the checkpoint key automatically.", "PRIVATE_STORE_TOKEN_WEAK");
  }
  // GitHub tokens are high-entropy secrets. HKDF derives a stable, domain-separated
  // AES key so the owner does not need to provision a second secret manually.
  return Buffer.from(hkdfSync(
    "sha256",
    Buffer.from(token, "utf8"),
    Buffer.from("Methos48/RUNTIME-30/private-checkpoint/v1", "utf8"),
    Buffer.from("AES-256-GCM checkpoint encryption key", "utf8"),
    32
  ));
}

export function readPrivateStoreConfig(env) {
  const url = env[URL_ENV];
  const token = env[TOKEN_ENV];
  const encodedKey = env[KEY_ENV];
  if (typeof url !== "string" || !url.trim()) fail(URL_ENV + " is required; training will not start without private checkpoint storage.", "PRIVATE_STORE_URL_MISSING");
  if (typeof token !== "string" || token.length < 16) fail(TOKEN_ENV + " is required; training will not start without private checkpoint storage.", "PRIVATE_STORE_TOKEN_MISSING");
  let key;
  let keySource;
  if (typeof encodedKey === "string" && /^[A-Za-z0-9+/]{43}=$/u.test(encodedKey)) {
    const supplied = Buffer.from(encodedKey, "base64");
    if (supplied.length === 32 && supplied.toString("base64") === encodedKey) {
      key = supplied;
      keySource = "configured-encryption-secret";
    }
  }
  if (!key) {
    key = deriveRuntime30CheckpointKey(token);
    keySource = "hkdf-derived-from-private-store-token";
  }
  let endpoint;
  try { endpoint = new URL(url); } catch { fail(URL_ENV + " must be a valid HTTPS URL.", "PRIVATE_STORE_URL_INVALID"); }
  const endpointParts = endpoint.pathname.split("/").filter(Boolean);
  const isContentsApi = endpointParts.length >= 5 && endpointParts[0] === "repos" && endpointParts[3] === "contents";
  const isPublicProjectRepository = endpointParts[1]?.toLowerCase() === "methos48" && endpointParts[2]?.toLowerCase() === "desarrollo";
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.hash || endpoint.hostname !== "api.github.com" || !isContentsApi || isPublicProjectRepository) fail(URL_ENV + " must target the Contents API of a separate GitHub repository so private visibility can be verified.", "PRIVATE_STORE_URL_INVALID");
  const cachePath = typeof env[CACHE_ENV] === "string" && env[CACHE_ENV].trim()
    ? path.resolve(env[CACHE_ENV])
    : null;
  if (cachePath && !isOutsideRepository(cachePath)) {
    fail(CACHE_ENV + " must point outside the Git repository.", "CHECKPOINT_CACHE_PATH_INVALID");
  }
  return Object.freeze({ url: endpoint.toString(), token, encodedKey: key.toString("base64"), key, keySource, cachePath });
}

function assertTrainingArguments(args) {
  if (!Array.isArray(args)) fail("Training arguments must be an array.", "INVALID_ARGUMENT");
  for (const arg of args) {
    if (typeof arg !== "string" || arg.startsWith("--output=") ||
        arg.startsWith("--resume-checkpoint-bundle=") || arg.startsWith("--resume-neural-checkpoint=")) {
      fail("Output and resume paths are managed by the private training cycle.", "INVALID_ARGUMENT");
    }
  }
}

/**
 * Correct the legacy automatic-push sample budget without changing explicit
 * workflow_dispatch choices or direct/local invocations. The 36k push fallback
 * yields only 838 points per work for Bengali's 43 sources, below the 1,000
 * post-holdout diversity floor; 120k yields about 2,093 training points.
 */
export function resolveRuntime30PrivateCycleTrainingArguments(args = [], env = process.env) {
  assertTrainingArguments(args);
  if (env?.GITHUB_EVENT_NAME !== "push") return Object.freeze([...args]);
  const budgetIndexes = args.map((arg, index) => /^--max-code-points=\d+$/u.test(arg) ? index : -1)
    .filter(index => index >= 0);
  if (budgetIndexes.length !== 1) return Object.freeze([...args]);
  const index = budgetIndexes[0];
  const budget = Number(args[index].slice("--max-code-points=".length));
  if (budget !== LEGACY_AUTOMATIC_PUSH_MAX_CODE_POINTS) return Object.freeze([...args]);
  const normalized = [...args];
  normalized[index] = "--max-code-points=" + RUNTIME30_AUTOMATIC_PUSH_MAX_CODE_POINTS;
  return Object.freeze(normalized);
}

export async function runRuntime30PrivateTrainingCycle(args = [], env = process.env, dependencies = {}) {
  const config = readPrivateStoreConfig(env);
  assertTrainingArguments(args);
  const makeTemp = dependencies.mkdtempImpl ?? mkdtemp;
  const removeTemp = dependencies.rmImpl ?? rm;
  const read = dependencies.readFileImpl ?? readFile;
  const write = dependencies.writeFileImpl ?? writeFile;
  const setMode = dependencies.chmodImpl ?? chmod;
  const remotePull = dependencies.pullImpl ?? pullRuntime30Checkpoint;
  const remotePush = dependencies.pushImpl ?? pushRuntime30Checkpoint;
  const remoteAuthorizationStatus = error => {
    const explicit=Number(error?.httpStatus);
    if(Number.isInteger(explicit)&&[401,403,404].includes(explicit))return explicit;
    const match = /HTTP (401|403|404)\b/u.exec(String(error?.message ?? error));
    return match ? Number(match[1]) : null;
  };
  const remoteAuthorizationStage = error =>
    typeof error?.checkpointStage==="string"&&["github-repository-metadata-read","github-contents-read","github-contents-read-before-write","github-contents-write","remote-object-read","remote-object-write"].includes(error.checkpointStage)
      ? error.checkpointStage
      : null;
  const pullLocalCache = async ({ outputPath, fallbackReason = null, fallbackStage = null }) => {
    if (!config.cachePath) throw new Error("No local encrypted checkpoint cache is configured.");
    let metadata;
    try { metadata = await lstat(config.cachePath); }
    catch (error) {
      if (error?.code === "ENOENT") return Object.freeze({ found: false, source: "none", fallbackReason, fallbackStage });
      throw error;
    }
    if (!metadata.isFile() || metadata.isSymbolicLink()) {
      fail("Local checkpoint cache must be a regular non-symlink file.", "CHECKPOINT_CACHE_FILE_INVALID");
    }
    const envelope = await read(config.cachePath, "utf8");
    const plaintext = decryptRuntime30Checkpoint(envelope, config.encodedKey);
    await write(outputPath, plaintext, { encoding: "utf8", flag: "wx", mode: 0o600 });
    await setMode(outputPath, 0o600);
    const bytes = Buffer.from(plaintext, "utf8");
    return Object.freeze({ found: true, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length, source: "encrypted-actions-cache", fallbackReason, fallbackStage });
  };
  const pushLocalCache = async ({ inputPath, fallbackReason = null, fallbackStage = null }) => {
    if (!config.cachePath) throw new Error("No local encrypted checkpoint cache is configured.");
    const plaintext = await read(inputPath, "utf8");
    const encrypted = encryptRuntime30Checkpoint(plaintext, config.encodedKey);
    await mkdir(path.dirname(config.cachePath), { recursive: true, mode: 0o700 });
    const temporary = config.cachePath + ".tmp-" + process.pid;
    try {
      await write(temporary, encrypted, { encoding: "utf8", flag: "wx", mode: 0o600 });
      await setMode(temporary, 0o600);
      await rename(temporary, config.cachePath);
      await setMode(config.cachePath, 0o600);
    } catch (error) {
      await removeTemp(temporary, { force: true }).catch(() => {});
      throw error;
    }
    const bytes = Buffer.from(plaintext, "utf8");
    return Object.freeze({ uploaded: true, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length, destination: "encrypted-actions-cache", fallbackReason, fallbackStage });
  };
  const pull = async args => {
    try { return await remotePull({ ...args, url: config.url, token: config.token, key: config.encodedKey }); }
    catch (error) {
      const status = remoteAuthorizationStatus(error);
      if (!config.cachePath || status === null) throw error;
      return pullLocalCache({
        ...args,
        fallbackReason: "remote-pull-http-" + status,
        fallbackStage: remoteAuthorizationStage(error)
      });
    }
  };
  const push = async args => {
    try { return await remotePush({ ...args, url: config.url, token: config.token, key: config.encodedKey }); }
    catch (error) {
      const status = remoteAuthorizationStatus(error);
      if (!config.cachePath || status === null) throw error;
      return pushLocalCache({
        ...args,
        fallbackReason: "remote-push-http-" + status,
        fallbackStage: remoteAuthorizationStage(error)
      });
    }
  };
  const train = dependencies.trainImpl ?? runEncryptedApprovedTraining;

  const staging = await makeTemp(path.join(os.tmpdir(), "runtime30-private-training-cycle-"));
  await setMode(staging, 0o700);
  const resumePlainPath = path.join(staging, "resume-checkpoint-bundle.json");
  const resumeEnvelopePath = path.join(staging, "resume-checkpoint-bundle.enc.json");
  const outputPath = path.join(staging, "runtime30-profile.json");
  const nextBundlePlainPath = path.join(staging, "next-checkpoint-bundle.json");
  const verifyPath = path.join(staging, "verified-checkpoint-bundle.json");

  try {
    for (const candidate of [resumePlainPath, resumeEnvelopePath, outputPath, nextBundlePlainPath, verifyPath]) {
      if (!isOutsideRepository(candidate)) fail("Private training staging path resolved inside the repository.", "OUTPUT_PATH_INSIDE_REPOSITORY");
    }

    const previous = await pull({
      outputPath: resumePlainPath,
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
    });
    const effectiveTrainingArgs = resolveRuntime30PrivateCycleTrainingArguments(args, env);
    if (effectiveTrainingArgs.some((arg, index) => arg !== args[index])) {
      dependencies.onProgress?.(Object.freeze({
        event: "automatic-push-sample-budget-promoted",
        requestedMaxCodePoints: LEGACY_AUTOMATIC_PUSH_MAX_CODE_POINTS,
        selectedMaxCodePoints: RUNTIME30_AUTOMATIC_PUSH_MAX_CODE_POINTS,
        reason: "preserve the per-work post-holdout minimum for the 43-source Bengali corpus without relaxing source diversity gates",
      }));
    }
    const trainingArgs = [...effectiveTrainingArgs, "--output=" + outputPath];
    if (previous.found) {
      const previousBytes = await read(resumePlainPath);
      const resumeEnvelope = encryptRuntime30PrivateCheckpoint(previousBytes, config.key, "runtime30-checkpoint-bundle");
      await write(resumeEnvelopePath, JSON.stringify(resumeEnvelope) + "\n", { encoding: "utf8", flag: "wx", mode: 0o600 });
      await setMode(resumeEnvelopePath, 0o600);
      trainingArgs.push("--resume-checkpoint-bundle=" + resumeEnvelopePath);
    }

    const trainingEnv = { ...env, [KEY_ENV]: config.encodedKey };
    const training = await train(trainingArgs, trainingEnv, dependencies.trainingDependencies ?? {});
    const requireNewLearning = trainingEnv.RUNTIME30_REQUIRE_NEW_LEARNING === "true" ||
      trainingEnv.RUNTIME30_REQUIRE_NEW_LEARNING === "1";
    assertRuntime30NewLearningApplied(training, requireNewLearning);
    // RUNTIME30-FULL-RETRAIN recovery cycle: the workflow commit marker invalidates all three engine checkpoints.
    const forceFullRetrainRequested = trainingEnv.RUNTIME30_FORCE_FULL_RETRAIN === "true" || trainingEnv.RUNTIME30_FORCE_FULL_RETRAIN === "1" || training?.automaticFullRetrainTriggered === true;
    if (forceFullRetrainRequested) {
      dependencies.onProgress?.(Object.freeze({
        event: "full-retrain-provenance-gate",
        engineTrainingExecuted: Object.freeze({
          statistical: training?.engineTrainingExecuted?.statistical === true,
          neural: training?.engineTrainingExecuted?.neural === true,
          specialist: training?.engineTrainingExecuted?.specialist === true,
        }),
        neuralFullCorpusRebuild: training?.neuralFullCorpusRebuild === true,
        neuralTrainingCheckpointResumed: training?.neuralTrainingCheckpointResumed === true,
        neuralReplayCompatibleBaseline: training?.neuralReplayCompatibleBaseline === true,
        neuralIncrementalUpdateScope: training?.neuralIncrementalUpdateScope ?? "missing",
        neuralTrainingMode: training?.neuralTrainingMode ?? "missing",
        neuralBaselinePreservedForEvaluation: typeof training?.neuralBaselinePreservedForEvaluation === "boolean"
          ? training.neuralBaselinePreservedForEvaluation : "missing",
        neuralBaselineEvaluationKind: training?.neuralBaselineEvaluationKind ?? "missing",
        statisticalBaselineEvaluationKind: training?.statisticalBaselineEvaluationKind ?? "missing",
      }));
    }
    assertRuntime30FullRetrainCompleted(training, forceFullRetrainRequested);
    const requirePrePostNonRegression = trainingEnv.RUNTIME30_REQUIRE_PREPOST_NON_REGRESSION === "true" ||
      trainingEnv.RUNTIME30_REQUIRE_PREPOST_NON_REGRESSION === "1";
    // Emit text-free per-language deltas before the acceptance gate so a rejected
    // candidate is diagnosable without exposing corpus text or persisting it.
    if (training?.prePostHoldoutEvaluation) {
      dependencies.onProgress?.(Object.freeze({
        event: "pre-post-holdout-quality-comparison",
        required: requirePrePostNonRegression,
        statistical: training.prePostHoldoutEvaluation.statistical ?? null,
        neural: training.prePostHoldoutEvaluation.neural ?? null,
        specialist: training.prePostHoldoutEvaluation.specialist ?? null,
      }));
    }
    assertRuntime30PrePostNonRegression(training, requirePrePostNonRegression);
    if (training.specialistCorpusPretrainingTrained === true) {
      validateRuntime30SpecialistSubwordSummary(training.specialistSubwordTrainingSummary);
    }
    dependencies.onProgress?.(Object.freeze({
      event: "training-summary-ready",
      status: training.status ?? "unknown",
      trainingKind: training.trainingKind ?? "unknown",
      languagesTrained: training.languagesTrained ?? 0,
      authorizedSourceCount: training.authorizedSourceCount ?? 0,
      worksAcquiredAndValidated: training.worksAcquiredAndValidated ?? 0,
      worksTrained: training.worksTrained ?? 0,
      worksTrainedThisCycle: training.worksTrainedThisCycle ?? 0,
      independentHoldoutLanguagesEvaluated: training.independentHoldoutLanguagesEvaluated ?? 0,
      independentHoldoutBaselineCompatibleLanguages: training.independentHoldoutBaselineCompatibleLanguages ?? 0,
      independentHoldoutHoldoutAlreadyInBaselineLanguages: training.independentHoldoutHoldoutAlreadyInBaselineLanguages ?? 0,
      independentHoldoutMissingLanguages: training.independentHoldoutMissingLanguages ?? [],
      trainingSourceCount: training.trainingSourceCount ?? 0,
      trainingSourceDiversityCount: training.trainingSourceDiversityCount ?? 0,
      statisticalRecordsAddedThisCycle: training.statisticalRecordsAddedThisCycle ?? 0,
      statisticalParameterDelta: training.statisticalParameterDelta ?? null,
      neuralParameterDelta: training.neuralParameterDelta ?? null,
      specialistParameterDelta: training.specialistParameterDelta ?? null,
      learningAcceptanceSummary: training.learningAcceptanceSummary ?? null,
      neuralTrainingExamplesAddedThisCycle: training.neuralTrainingExamplesAddedThisCycle ?? 0,
      neuralTrainingExamplesRetainedThisCycle: training.neuralTrainingExamplesRetainedThisCycle ?? training.neuralTrainingExamplesAddedThisCycle ?? 0,
      neuralTrainingExamplesRolledBackThisCycle: training.neuralTrainingExamplesRolledBackThisCycle ?? 0,
      neuralTrainingExamplesUnchangedThisCycle: training.neuralTrainingExamplesUnchangedThisCycle ?? 0,
      neuralAdapterRollbackSummary: training.neuralAdapterRollbackSummary ?? null,
      specialistTrainingDocumentsUsedThisCycle: training.specialistTrainingDocumentsUsedThisCycle ?? 0,
      engineTrainingExecuted: training.engineTrainingExecuted ?? {},
      newLearningRequired: requireNewLearning,
      newLearningApplied: training.trainingExecuted === true &&
        Object.entries(training.engineTrainingExecuted ?? {}).filter(([, executed]) => executed === true).length > 0 &&
        Object.entries(training.engineTrainingExecuted ?? {}).filter(([, executed]) => executed === true)
          .some(([engine]) => training[engine + "ParameterDelta"]?.status === "changed" &&
            Number.isSafeInteger(training[engine + "ParameterDelta"]?.changedParameterCount) &&
            training[engine + "ParameterDelta"].changedParameterCount > 0 &&
            Array.isArray(training[engine + "ParameterDelta"]?.perLanguage) &&
            training[engine + "ParameterDelta"].perLanguage.length === RUNTIME30_BASE_LANGUAGE_TAGS.length),
      prePostQualityGateRequired: requirePrePostNonRegression,
      sourcesPerLanguage: training.sourcesPerLanguage ?? {},
      trainingSourcesPerLanguage: training.trainingSourcesPerLanguage ?? {},
      trainingCodePointsByLanguage: training.trainingCodePointsByLanguage ?? {},
      neuralTrainingLanguageCount: training.neuralTrainingLanguageCount ?? 0,
      neuralTrainingLanguagesWithNewData: training.neuralTrainingLanguagesWithNewData ?? [],
      neuralTrainingByLanguage: training.neuralTrainingByLanguage ?? [],
      totalSampledCodePoints: training.totalSampledCodePoints ?? 0,
      recordsUsedForTraining: training.recordsUsedForTraining ?? 0,
      statisticalTrainingMode: training.statisticalTrainingMode ?? "unreported",
      statisticalNewSourceCount: training.statisticalNewSourceCount ?? 0,
      neuralTrainingMode: training.neuralTrainingMode ?? "unreported",
      neuralIncrementalUpdateScope: training.neuralIncrementalUpdateScope ?? "unreported",
      neuralFullCorpusRebuild: training.neuralFullCorpusRebuild === true,
      neuralTrainingCheckpointResumed: training.neuralTrainingCheckpointResumed === true,
      neuralReplayCompatibleBaseline: training.neuralReplayCompatibleBaseline === true,
      neuralBaselinePreservedForEvaluation: training.neuralBaselinePreservedForEvaluation === true,
      neuralBaselineEvaluationKind: training.neuralBaselineEvaluationKind ?? "unavailable",
      statisticalBaselineEvaluationKind: training.statisticalBaselineEvaluationKind ?? "unavailable",
      neuralBaselineSourceCount: training.neuralBaselineSourceCount ?? 0,
      neuralNewSourceCount: training.neuralNewSourceCount ?? 0,
      neuralTrainingExamples: training.neuralTrainingExamples ?? 0,
      neuralTrainingObjectiveByEpoch: training.neuralTrainingObjectiveByEpoch ?? [],
      neuralOutputCandidatesPerExample: training.neuralOutputCandidatesPerExample ?? null,
      neuralNegativeSamplesPerExample: training.neuralNegativeSamplesPerExample ?? null,
      neuralOutputCandidateReductionFactor: training.neuralOutputCandidateReductionFactor ?? null,
      neuralTrainingCodePointsUsed: training.neuralTrainingCodePointsUsed ?? 0,
      neuralTrainingCodePointBudget: training.neuralTrainingCodePointBudget ?? 0,
      neuralHoldoutCodePointBudget: training.neuralHoldoutCodePointBudget ?? 0,
      specialistTrainingMode: training.specialistTrainingMode ?? "unreported",
      specialistCorpusPretrainingTrained: training.specialistCorpusPretrainingTrained === true,
      specialistCorpusCheckpointReused: training.specialistCorpusCheckpointReused === true,
      specialistLanguagesTrained: training.specialistLanguagesTrained ?? 0,
      specialistDocumentsTrained: training.specialistDocumentsTrained ?? 0,
      specialistSubwordTrainingSummary: training.specialistSubwordTrainingSummary ?? null,
      specialistLayerCoverageByLanguage: training.specialistLayerCoverageByLanguage ?? [],
      runtimeEngineBundleLanguagesVerified: training.runtimeEngineBundleLanguagesVerified ?? 0,
      statisticalIndependentHoldoutTop1Accuracy: training.statisticalIndependentHoldoutTop1Accuracy ?? null,
      statisticalIndependentHoldoutTop3Recall: training.statisticalIndependentHoldoutTop3Recall ?? null,
      statisticalIndependentHoldoutLanguagesEvaluated: training.statisticalIndependentHoldoutLanguagesEvaluated ?? 0,
      statisticalIndependentHoldoutPerLanguage: training.statisticalIndependentHoldoutPerLanguage ?? [],
      neuralHoldoutPerLanguage: training.neuralHoldoutPerLanguage ?? [],
      neuralIndependentHoldoutExamples: training.neuralIndependentHoldoutExamples ?? 0,
      neuralIndependentHoldoutLanguagesEvaluated: training.neuralIndependentHoldoutLanguagesEvaluated ?? 0,
      neuralIndependentHoldoutMeanNegativeLogLikelihood: training.neuralIndependentHoldoutMeanNegativeLogLikelihood ?? null,
      neuralIndependentHoldoutPerLanguage: training.neuralIndependentHoldoutPerLanguage ?? [],
      prePostHoldoutEvaluation: training.prePostHoldoutEvaluation ?? null,
      independentGoldValidation: training.independentGoldValidation === true,
      encryptedArtifactCount: Array.isArray(training.encryptedArtifacts) ? training.encryptedArtifacts.length : 0,
    }));
    const encryptedBundlePath = outputPath.replace(/\.json$/u, ".checkpoint-bundle.enc.json");
    const encryptedBundle = JSON.parse(await read(encryptedBundlePath, "utf8"));
    const nextBundleBytes = decryptRuntime30PrivateCheckpoint(
      encryptedBundle, config.key, "runtime30-checkpoint-bundle"
    );
    await write(nextBundlePlainPath, nextBundleBytes, { flag: "wx", mode: 0o600 });
    await setMode(nextBundlePlainPath, 0o600);

    const persisted = await push({
      inputPath: nextBundlePlainPath,
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
    });
    const verified = await pull({
      outputPath: verifyPath,
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
    });
    if (!verified.found || verified.sha256 !== persisted.sha256) {
      fail("Private checkpoint round-trip verification failed; the new training bundle is not accepted as persisted.", "PRIVATE_CHECKPOINT_ROUNDTRIP_FAILED");
    }

    dependencies.onProgress?.(Object.freeze({
      event: "checkpoint-persistence-verified",
      destination: persisted.destination === "encrypted-actions-cache" ? "encrypted-actions-cache" : "private-github-repository",
      fallbackReason: persisted.fallbackReason ?? verified.fallbackReason ?? previous.fallbackReason ?? null,
      fallbackStage: persisted.fallbackStage ?? verified.fallbackStage ?? previous.fallbackStage ?? null,
      roundTripVerified: true,
      encrypted: true,
      bytes: persisted.bytes,
      plaintextCheckpointPersisted: false,
    }));
    const { encryptedArtifacts, ...trainingSummary } = training;
    return Object.freeze({
      ...trainingSummary,
      encryptedArtifactCount: Array.isArray(encryptedArtifacts) ? encryptedArtifacts.length : 0,
      checkpointPersistence: Object.freeze({
        mode: previous.found ? "resumed-and-replaced" : "initial-private-checkpoint",
        encrypted: true,
        encryption: "AES-256-GCM",
        keyDerivation: config.keySource,
        storageFallback: persisted.destination === "encrypted-actions-cache" ? "encrypted-actions-cache" : "private-github-repository",
        storageFallbackReason: persisted.fallbackReason ?? verified.fallbackReason ?? previous.fallbackReason ?? null,
        storageFallbackStage: persisted.fallbackStage ?? verified.fallbackStage ?? previous.fallbackStage ?? null,
        destinationPrivacyVerifiedByStore: persisted.destination !== "encrypted-actions-cache",
        persisted: true,
        roundTripVerified: true,
        sha256: persisted.sha256,
        bytes: persisted.bytes,
        plaintextCheckpointPersisted: false,
        publicArtifactsCreated: false,
      }),
    });
  } finally {
    await removeTemp(staging, { recursive: true, force: true });
  }
}

export async function writeRuntime30PrivateCycleResultFile(result, resultPath, dependencies = {}) {
  if (!result || typeof result !== "object" || Array.isArray(result) ||
      typeof resultPath !== "string" || !resultPath.trim()) {
    fail("Private cycle result persistence requires a summary object and an explicit output path.", "PRIVATE_CYCLE_RESULT_INVALID");
  }
  const absolutePath = path.resolve(resultPath);
  if (!isOutsideRepository(absolutePath)) {
    fail("Private cycle result must remain outside the Git repository.", "OUTPUT_PATH_INSIDE_REPOSITORY");
  }
  const json = JSON.stringify(result, null, 2);
  if (typeof json !== "string") fail("Private cycle result is not serializable JSON.", "PRIVATE_CYCLE_RESULT_INVALID");
  const content = json + "\n";
  const write = dependencies.writeFileImpl ?? writeFile;
  const setMode = dependencies.chmodImpl ?? chmod;
  await write(absolutePath, content, { encoding: "utf8", flag: "wx", mode: 0o600 });
  await setMode(absolutePath, 0o600);
  return Object.freeze({
    path: absolutePath,
    bytes: Buffer.byteLength(content, "utf8"),
    sha256: createHash("sha256").update(content, "utf8").digest("hex"),
  });
}

async function main() {
  const result = await runRuntime30PrivateTrainingCycle(process.argv.slice(2), process.env, {
    onProgress: event => process.stderr.write(JSON.stringify({ type: "runtime30-training-progress", ...event }) + "\n"),
  });
  const resultPath = process.env.RUNTIME30_PRIVATE_CYCLE_RESULT_PATH;
  if (resultPath) {
    const written = await writeRuntime30PrivateCycleResultFile(result, resultPath);
    process.stdout.write(JSON.stringify({ resultFileWritten: true, bytes: written.bytes, sha256: written.sha256 }) + "\n");
  } else {
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({
      code: error?.code ?? "RUNTIME30_PRIVATE_TRAINING_CYCLE_FAILED",
      message: String(error?.message ?? error),
      stack: String(error?.stack ?? "").split("\n").slice(0, 16).join("\n"),
    }) + "\n");
    process.exitCode = 1;
  });
}
