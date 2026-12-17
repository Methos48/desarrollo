#!/usr/bin/env node
/**
 * Production entrypoint: train in a private temporary directory, then persist
 * only authenticated AES-256-GCM envelopes. Plain checkpoints never enter Git.
 * RUNTIME30-RETRAIN-NEURAL: explicit approved-corpus neural rebuild requested for this main update.
 */
import { chmod, lstat, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  decryptRuntime30PrivateCheckpoint,
  encryptRuntime30PrivateCheckpoint,
} from "../dist/runtime30-private-checkpoint-crypto.js";
import {
  parseApprovedTrainingOptions,
  resolveRuntime30ForceFullRetrain,
  resolveRuntime30ForceNeuralRetrain,
  trainApprovedLiteratureRuntime30,
  writePrivateFilesTransaction,
  approvedTrainingUsage,
} from "./train-approved-literature-runtime30.mjs";

const KEY_ENV = "RUNTIME30_CHECKPOINT_ENCRYPTION_KEY";
const AREA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPOSITORY_ROOT = path.resolve(AREA, "..");
function isOutsideRepository(candidate) {
  const relative = path.relative(REPOSITORY_ROOT, path.resolve(candidate));
  return relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative);
}
function fail(message, code = "RUNTIME30_ENCRYPTED_TRAINING_FAILED") {
  throw Object.assign(new Error(message), { code });
}
function readEncryptionKey(env) {
  const encoded = env[KEY_ENV];
  if (typeof encoded !== "string" || !/^[A-Za-z0-9+/]{43}=$/u.test(encoded)) {
    fail(KEY_ENV + " must be set to a base64-encoded random 32-byte key; no plaintext checkpoint fallback is allowed.", "ENCRYPTION_KEY_MISSING");
  }
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) {
    fail(KEY_ENV + " must decode to exactly 32 bytes.", "ENCRYPTION_KEY_INVALID");
  }
  return key;
}
function encryptedPathFor(plainPath, stagedBase, finalBase) {
  const relative = path.relative(path.dirname(stagedBase), plainPath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) fail("Training artifact escaped its private staging directory.", "OUTPUT_PATH_INVALID");
  const stagedName = path.basename(stagedBase, ".json");
  const artifactName = path.basename(plainPath);
  if (!artifactName.startsWith(stagedName)) fail("Unexpected training artifact filename.", "OUTPUT_PATH_INVALID");
  const suffix = artifactName.slice(stagedName.length).replace(/\.json$/u, ".enc.json");
  return path.join(path.dirname(finalBase), path.basename(finalBase, ".json") + suffix);
}
async function decryptResumeArtifact(inputPath, outputPath, key, artifactId) {
  const metadata = await lstat(inputPath);
  if (!metadata.isFile() || metadata.isSymbolicLink()) fail("Encrypted resume input must be a regular non-symlink file.", "INVALID_RESUME_FILE");
  const envelope = JSON.parse(await readFile(inputPath, "utf8"));
  const plaintext = decryptRuntime30PrivateCheckpoint(envelope, key, artifactId);
  await writeFile(outputPath, plaintext, { flag: "wx", mode: 0o600 });
  await chmod(outputPath, 0o600);
  return outputPath;
}
export async function encryptRuntime30TrainingArtifacts(artifacts, key, overwrite = false, dependencies = {}) {
  if (!Array.isArray(artifacts) || artifacts.length === 0) fail("No training artifacts were supplied for encryption.", "NO_TRAINING_ARTIFACTS");
  const entries = [];
  const metadata = [];
  for (const artifact of artifacts) {
    if (!artifact || !isOutsideRepository(artifact.inputPath) || !isOutsideRepository(artifact.outputPath)) {
      fail("Plaintext and encrypted artifacts must remain outside the Git repository.", "OUTPUT_PATH_INSIDE_REPOSITORY");
    }
    const bytes = await (dependencies.readFileImpl ?? readFile)(artifact.inputPath);
    const envelope = encryptRuntime30PrivateCheckpoint(bytes, key, artifact.artifactId);
    const serialized = JSON.stringify(envelope) + "\n";
    entries.push({ target: artifact.outputPath, content: serialized });
    metadata.push(Object.freeze({
      artifactId: artifact.artifactId,
      outputPath: artifact.outputPath,
      plaintextBytes: envelope.plaintextBytes,
      plaintextSha256: envelope.plaintextSha256,
      encrypted: true,
    }));
  }
  await writePrivateFilesTransaction(entries, overwrite, dependencies);
  return Object.freeze(metadata);
}
export async function runEncryptedApprovedTraining(args, env = process.env, dependencies = {}) {
  const parsed = parseApprovedTrainingOptions(args);
  if (parsed.help) return Object.freeze({ help: approvedTrainingUsage() });
  const key = readEncryptionKey(env);
  const outputPath = parsed.outputPath;
  const staging = await (dependencies.mkdtempImpl ?? mkdtemp)(path.join(os.tmpdir(), "runtime30-encrypted-training-"));
  const privateWork = path.join(staging, "work");
  const resumeDirectory = path.join(staging, "resume");
  const fs = await import("node:fs/promises");
  try {
    await (dependencies.mkdirImpl ?? fs.mkdir)(privateWork, { recursive: true, mode: 0o700 });
    await (dependencies.mkdirImpl ?? fs.mkdir)(resumeDirectory, { recursive: true, mode: 0o700 });
    const stagedProfile = path.join(privateWork, "runtime30-profile.json");
    const trainingOptions = {
      ...parsed,
      outputPath: stagedProfile,
      reportPath: stagedProfile.replace(/\.json$/u, ".report.json"),
      resumeCheckpointBundlePath: null,
      resumeNeuralCheckpointPath: null,
      // Carry explicit workflow/environment retrain requests to the actual model trainer;
      // do not rely on process.env after the private cycle has constructed its training env.
      forceFullRetrain: resolveRuntime30ForceFullRetrain(env.RUNTIME30_FORCE_FULL_RETRAIN),
      forceNeuralRetrain: resolveRuntime30ForceFullRetrain(env.RUNTIME30_FORCE_FULL_RETRAIN) ||
        resolveRuntime30ForceNeuralRetrain(env.RUNTIME30_FORCE_NEURAL_RETRAIN),
    };
    if (parsed.resumeCheckpointBundlePath) {
      trainingOptions.resumeCheckpointBundlePath = await decryptResumeArtifact(
        parsed.resumeCheckpointBundlePath,
        path.join(resumeDirectory, "resume-checkpoint-bundle.json"),
        key,
        "runtime30-checkpoint-bundle"
      );
    }
    if (parsed.resumeNeuralCheckpointPath) {
      trainingOptions.resumeNeuralCheckpointPath = await decryptResumeArtifact(
        parsed.resumeNeuralCheckpointPath,
        path.join(resumeDirectory, "resume-neural-checkpoint.json"),
        key,
        "runtime30-neural-checkpoint"
      );
    }
    const progress = dependencies.trainingDependencies?.onProgress ?? (event => {
      process.stderr.write(JSON.stringify({ type: "runtime30-training-progress", ...event }) + "\n");
    });
    const result = await (dependencies.trainImpl ?? trainApprovedLiteratureRuntime30)(
      trainingOptions,
      { ...(dependencies.trainingDependencies ?? {}), onProgress: progress }
    );
    const candidates = [
      ["profile", result.outputPath, "runtime30-statistical-profile", false],
      ["report", result.reportPath, "runtime30-training-report", false],
      ["neural", result.neuralCheckpointPath, "runtime30-neural-checkpoint", false],
      ["specialist", result.specialistCheckpointPath, "runtime30-specialist-checkpoint", false],
      ["bundle", result.checkpointBundlePath, "runtime30-checkpoint-bundle", false],
      ["variant-neural", result.variantNeuralCheckpointPath, "runtime30-variant-neural-checkpoint", true],
      ["variant-specialist", result.variantSpecialistCheckpointPath, "runtime30-variant-specialist-checkpoint", true],
    ].filter(item => typeof item[1] === "string");
    const artifacts = [];
    for (const [kind, inputPath, artifactId, optional] of candidates) {
      try {
        const metadata = await lstat(inputPath);
        if (!metadata.isFile() || metadata.isSymbolicLink()) {
          fail("Training artifact must be a regular non-symlink file: " + kind, "TRAINING_ARTIFACT_INVALID");
        }
      } catch (error) {
        if (optional && error?.code === "ENOENT") continue;
        throw error;
      }
      artifacts.push({
        inputPath,
        outputPath: encryptedPathFor(inputPath, stagedProfile, outputPath),
        artifactId,
        kind,
      });
    }
    const encryptedArtifacts = await encryptRuntime30TrainingArtifacts(
      artifacts, key, parsed.overwrite, dependencies.fileDependencies ?? {}
    );
    return Object.freeze({
      status: result.status,
      acquisitionExecuted: result.acquisitionExecuted,
      trainingPipelineExecuted: result.trainingPipelineExecuted,
      trainingExecuted: result.trainingExecuted,
      allEngineCheckpointsReused: result.allEngineCheckpointsReused,
      engineTrainingExecuted: result.engineTrainingExecuted,
      // Preserve the original numeric ledgers: the private-cycle gate uses
      // them to prove that every executed engine changed parameters.
      statisticalParameterDelta: result.statisticalParameterDelta,
      neuralParameterDelta: result.neuralParameterDelta,
      specialistParameterDelta: result.specialistParameterDelta,
      learningAcceptanceSummary: result.learningAcceptanceSummary ?? null,
      neuralBaselineEvaluationKind: result.neuralBaselineEvaluationKind ?? "unavailable",
      statisticalBaselineEvaluationKind: result.statisticalBaselineEvaluationKind ?? "unavailable",
      trainingKind: result.trainingKind,
      languagesTrained: result.languagesTrained,
      authorizedSourceCount: result.authorizedSourceCount,
      worksAcquiredAndValidated: result.worksAcquiredAndValidated,
      trainingSourceCount: result.trainingSourceCount,
      trainingSourceDiversityCount: result.trainingSourceDiversityCount,
      worksTrained: result.worksTrained,
      worksTrainedThisCycle: result.worksTrainedThisCycle,
      sourcesPerLanguage: result.sourcesPerLanguage,
      trainingSourcesPerLanguage: result.trainingSourcesPerLanguage,
      trainingCodePointsByLanguage: result.trainingCodePointsByLanguage,
      neuralTrainingLanguageCount: result.neuralTrainingLanguageCount,
      neuralTrainingLanguagesWithNewData: result.neuralTrainingLanguagesWithNewData,
      neuralTrainingByLanguage: result.neuralTrainingByLanguage,
      totalSampledCodePoints: result.totalSampledCodePoints,
      recordsUsedForTraining: result.recordsUsedForTraining,
      statisticalRecordsAddedThisCycle: result.statisticalRecordsAddedThisCycle,
      neuralTrainingExamplesAddedThisCycle: result.neuralTrainingExamplesAddedThisCycle,
      neuralTrainingExamplesProcessedThisCycle: result.neuralTrainingExamplesProcessedThisCycle,
      neuralTrainingExamplesNewSourceThisCycle: result.neuralTrainingExamplesNewSourceThisCycle,
      neuralTrainingExamplesReplayedThisCycle: result.neuralTrainingExamplesReplayedThisCycle,
      neuralTrainingExamplesRetainedThisCycle: result.neuralTrainingExamplesRetainedThisCycle,
      neuralTrainingExamplesRolledBackThisCycle: result.neuralTrainingExamplesRolledBackThisCycle,
      neuralTrainingExamplesUnchangedThisCycle: result.neuralTrainingExamplesUnchangedThisCycle,
      neuralAdapterRollbackSummary: result.neuralAdapterRollbackSummary,
      specialistTrainingDocumentsUsedThisCycle: result.specialistTrainingDocumentsUsedThisCycle,
      statisticalTrainingMode: result.statisticalTrainingMode,
      statisticalNewSourceCount: result.statisticalNewSourceCount,
      neuralTrainingMode: result.neuralTrainingMode,
      neuralEmbeddingSize: result.neuralEmbeddingSize,
      variantNeuralEmbeddingSize: result.variantNeuralTrainingSummary?.embeddingSize ?? null,
      neuralFullCorpusRebuild: result.neuralFullCorpusRebuild,
      neuralTrainingCheckpointResumed: result.neuralTrainingCheckpointResumed,
      neuralReplayCompatibleBaseline: result.neuralReplayCompatibleBaseline,
      neuralIncrementalUpdateScope: result.neuralIncrementalUpdateScope,
      neuralBaselinePreservedForEvaluation: result.neuralBaselinePreservedForEvaluation,
      neuralNewSourceCount: result.neuralNewSourceCount,
      neuralTrainingExamples: result.neuralTrainingExamples,
      neuralTrainingObjectiveByEpoch: result.neuralTrainingObjectiveByEpoch ?? [],
      neuralOutputCandidatesPerExample: result.neuralOutputCandidatesPerExample ?? null,
      neuralNegativeSamplesPerExample: result.neuralNegativeSamplesPerExample ?? null,
      neuralOutputCandidateReductionFactor: result.neuralOutputCandidateReductionFactor ?? null,
      neuralTrainingCodePointsUsed: result.neuralTrainingCodePointsUsed,
      neuralTrainingCodePointBudget: result.neuralTrainingCodePointBudget,
      neuralHoldoutCodePointBudget: result.neuralHoldoutCodePointBudget,
      specialistTrainingMode: result.specialistTrainingMode,
      specialistCorpusPretrainingTrained: result.specialistCorpusPretrainingTrained,
      specialistCorpusCheckpointReused: result.specialistCorpusCheckpointReused,
      specialistLanguagesTrained: result.specialistLanguagesTrained,
      specialistDocumentsTrained: result.specialistDocumentsTrained,
      specialistSubwordTrainingSummary: result.specialistSubwordTrainingSummary,
      specialistLayerCoverageByLanguage: result.specialistLayerCoverageByLanguage,
      runtimeEngineBundleLanguagesVerified: result.runtimeEngineBundleLanguagesVerified,
      statisticalIndependentHoldoutTop1Accuracy: result.statisticalIndependentHoldoutTop1Accuracy,
      statisticalIndependentHoldoutTop3Recall: result.statisticalIndependentHoldoutTop3Recall,
      independentHoldoutLanguagesEvaluated: result.independentHoldoutLanguagesEvaluated,
      independentHoldoutBaselineCompatibleLanguages: result.independentHoldoutBaselineCompatibleLanguages,
      independentHoldoutHoldoutAlreadyInBaselineLanguages: result.independentHoldoutHoldoutAlreadyInBaselineLanguages,
      independentHoldoutMissingLanguages: result.independentHoldoutMissingLanguages,
      statisticalIndependentHoldoutLanguagesEvaluated: result.statisticalIndependentHoldoutLanguagesEvaluated,
      statisticalIndependentHoldoutPerLanguage: result.statisticalIndependentHoldoutPerLanguage,
      neuralHoldoutPerLanguage: result.neuralHoldoutPerLanguage,
      neuralIndependentHoldoutExamples: result.neuralIndependentHoldoutExamples,
      neuralIndependentHoldoutLanguagesEvaluated: result.neuralIndependentHoldoutLanguagesEvaluated,
      neuralIndependentHoldoutMeanNegativeLogLikelihood: result.neuralIndependentHoldoutMeanNegativeLogLikelihood,
      neuralIndependentHoldoutPerLanguage: result.neuralIndependentHoldoutPerLanguage,
      prePostHoldoutEvaluation: result.prePostHoldoutEvaluation,
      independentGoldValidation: result.independentGoldValidation ?? false,
      variantTrainingMatrixSummary: result.variantTrainingMatrixSummary,
      encryptedArtifacts,
      plaintextCheckpointPersisted: false,
      encryption: "AES-256-GCM",
      keyPersisted: false,
      report: "encrypted",
    });
  } finally {
    await (dependencies.rmImpl ?? rm)(staging, { recursive: true, force: true });
  }
}
async function main() {
  const result = await runEncryptedApprovedTraining(process.argv.slice(2));
  if (result.help) process.stdout.write(result.help + "\n");
  else process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({
      code: error?.code ?? "runtime30-encrypted-training-error",
      message: String(error?.message ?? error),
      stack: String(error?.stack ?? "").split("\n").slice(0, 16).join("\n"),
    }) + "\n");
    process.exitCode = 1;
  });
}
