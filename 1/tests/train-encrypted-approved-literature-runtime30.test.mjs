import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  decryptRuntime30PrivateCheckpoint,
} from "../dist/runtime30-private-checkpoint-crypto.js";
import {
  encryptRuntime30TrainingArtifacts,
  runEncryptedApprovedTraining,
} from "../scripts/train-encrypted-approved-literature-runtime30.mjs";
import { assertRuntime30FullRetrainCompleted } from "../scripts/run-runtime30-private-training-cycle.mjs";

const root = await mkdtemp(path.join(os.tmpdir(), "runtime30-encrypted-training-test-"));
const key = Buffer.alloc(32, 23);

test("writes only authenticated encrypted training artifacts and never persists the key", async () => {
  const input = path.join(root, "neural-checkpoint.json");
  const output = path.join(root, "neural-checkpoint.enc.json");
  const plaintext = JSON.stringify({ model: "runtime30", weights: [0.1, -0.2], private: true });
  await writeFile(input, plaintext, { mode: 0o600 });
  const [result] = await encryptRuntime30TrainingArtifacts([
    { inputPath: input, outputPath: output, artifactId: "runtime30-neural-checkpoint" },
  ], key, false);
  const serialized = await readFile(output, "utf8");
  assert.equal(serialized.includes("weights"), false);
  assert.equal(serialized.includes(key.toString("base64")), false);
  assert.equal(result.encrypted, true);
  assert.equal(result.plaintextSha256.length, 64);
  const restored = decryptRuntime30PrivateCheckpoint(
    JSON.parse(serialized), key, "runtime30-neural-checkpoint"
  );
  assert.equal(Buffer.from(restored).toString("utf8"), plaintext);
});

test("refuses to write plaintext or encrypted artifacts inside the repository", async () => {
  const input = path.join(root, "private.json");
  await writeFile(input, "{}");
  await assert.rejects(() => encryptRuntime30TrainingArtifacts([
    { inputPath: input, outputPath: path.resolve("1", "must-not-write.enc.json"), artifactId: "runtime30-test" },
  ], key), { code: "OUTPUT_PATH_INSIDE_REPOSITORY" });
});

test("production entrypoint refuses to train when the encryption key is absent or malformed", async () => {
  await assert.rejects(
    () => runEncryptedApprovedTraining(["--output=" + path.join(root, "profile.json")], {}),
    { code: "ENCRYPTION_KEY_MISSING" }
  );
  await assert.rejects(
    () => runEncryptedApprovedTraining(["--output=" + path.join(root, "profile.json")], {
      RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: Buffer.alloc(16).toString("base64"),
    }),
    { code: "ENCRYPTION_KEY_MISSING" }
  );
});

test("runs the full training artifact handoff and persists every engine checkpoint encrypted", async () => {
  const outputPath = path.join(root, "full-runtime30.json");
  const artifactSuffixes = [
    ".report.json",
    ".neural-checkpoint.json",
    ".specialist-corpus-checkpoint.json",
    ".checkpoint-bundle.json",
    ".variant-neural-checkpoint.json",
    ".variant-specialist-checkpoint.json",
  ];
  const trainingEvents = [];
  // The private-cycle guard consumes these exact ledgers after encryption.
  // This regression protects all three engine deltas from being dropped by
  // the transport wrapper between the trainer and the acceptance gate.
  const parameterDeltas = {
    statistical: Object.freeze({ engine:"statistical", status:"changed", parameterCount:300, changedParameterCount:300, perLanguage:[{ languageTag:"en", changedParameterCount:10 }] }),
    neural: Object.freeze({ engine:"neural", status:"changed", parameterCount:500, changedParameterCount:450, perLanguage:[{ languageTag:"en", parameterCount:16, changedParameterCount:16 }] }),
    specialist: Object.freeze({ engine:"specialist", status:"changed", parameterCount:700, changedParameterCount:700, perLanguage:[{ languageTag:"en", changedParameterCount:20 }] })
  };
  const result = await runEncryptedApprovedTraining(
    ["--output=" + outputPath, "--max-code-points=4000"],
    { RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: key.toString("base64"), RUNTIME30_FORCE_FULL_RETRAIN: "true" },
    {
      trainImpl: async (options, trainingDependencies) => {
        assert.equal(options.forceFullRetrain, true, "full retrain flag must reach the actual trainer");
        assert.equal(options.forceNeuralRetrain, true, "full retrain must also force a neural rebuild");
        trainingDependencies.onProgress({ event: "fixture-neural-training-completed", languageCount: 30 });
        const base = options.outputPath.slice(0, -".json".length);
        const paths = [options.outputPath, ...artifactSuffixes.map(suffix => base + suffix)];
        for (let index = 0; index < paths.length; index++) {
          await writeFile(paths[index], JSON.stringify({ artifact: index, secretPayload: "must stay encrypted" }));
        }
        return {
          status: "trained",
          acquisitionExecuted: true,
          trainingPipelineExecuted: true,
          trainingExecuted: true,
          allEngineCheckpointsReused: false,
          engineTrainingExecuted: { statistical: true, neural: true, specialist: true },
          statisticalParameterDelta: parameterDeltas.statistical,
          neuralParameterDelta: parameterDeltas.neural,
          specialistParameterDelta: parameterDeltas.specialist,
          learningAcceptanceSummary: { acceptedLanguageCount: 30, targetLanguageCount: 30, acceptedCoveragePercent: 100, acceptedLanguageTags: ["en"] },
          neuralBaselineEvaluationKind: "same-cycle-untrained-initialization",
          statisticalBaselineEvaluationKind: "same-cycle-half-training-text",
          trainingKind: "fixture",
          languagesTrained: 30,
          authorizedSourceCount: 151,
          worksAcquiredAndValidated: 151,
          worksTrained: 149,
          worksTrainedThisCycle: 149,
          sourcesPerLanguage: { en: 12, es: 10, tr: 2 },
          trainingSourcesPerLanguage: { en: 11, es: 9, tr: 1 },
          trainingCodePointsByLanguage: { en: 300000, es: 250000, tr: 50000 },
          neuralTrainingLanguageCount: 2,
          neuralTrainingLanguagesWithNewData: ["en", "es"],
          neuralTrainingByLanguage: [
            { languageTag: "en", sourceCount: 2, documentCount: 4, codePoints: 50000, expectedScriptRatio: 1 },
            { languageTag: "es", sourceCount: 2, documentCount: 4, codePoints: 30000, expectedScriptRatio: 1 },
          ],
          totalSampledCodePoints: 600000,
          recordsUsedForTraining: 12000,
          statisticalRecordsAddedThisCycle: 12000,
          neuralTrainingExamplesAddedThisCycle: 40000,
          neuralTrainingExamplesProcessedThisCycle: 40000,
          neuralTrainingExamplesNewSourceThisCycle: 40000,
          neuralTrainingExamplesReplayedThisCycle: 0,
          neuralTrainingExamplesRetainedThisCycle: 40000,
          neuralTrainingExamplesRolledBackThisCycle: 0,
          neuralTrainingExamplesUnchangedThisCycle: 0,
          neuralAdapterRollbackSummary: { status: "full-parameter-rebuild", retainedExamples: 40000, rolledBackExamples: 0, unchangedExamples: 0 },
          specialistTrainingDocumentsUsedThisCycle: 1100,
          statisticalTrainingMode: "incremental-delta-merged",
          statisticalNewSourceCount: 4,
          neuralTrainingMode: "full-corpus-rebuild-from-approved-sources",
          neuralFullCorpusRebuild: true,
          neuralTrainingCheckpointResumed: false,
          neuralReplayCompatibleBaseline: false,
          neuralIncrementalUpdateScope: "all-parameters",
          neuralBaselinePreservedForEvaluation: true,
          neuralNewSourceCount: 4,
          neuralTrainingExamples: 40000,
          neuralTrainingCodePointsUsed: 80000,
          specialistTrainingMode: "full-corpus-rebuild-after-source-expansion",
          specialistCorpusPretrainingTrained: true,
          specialistCorpusCheckpointReused: false,
          specialistLanguagesTrained: 30,
          specialistDocumentsTrained: 1200,
          specialistLayerCoverageByLanguage: [{ languageBase: "en", failureCount: 0, executedEngines: ["linguistic-specialist"] }],
          runtimeEngineBundleLanguagesVerified: 30,
          statisticalIndependentHoldoutTop1Accuracy: 0.7,
          statisticalIndependentHoldoutTop3Recall: 0.9,
          statisticalIndependentHoldoutLanguagesEvaluated: 30,
          statisticalIndependentHoldoutPerLanguage: [{ languageBase: "en", rankOfExpectedLanguage: 1 }],
          neuralHoldoutPerLanguage: [{ languageTag: "en", examples: 100, meanNegativeLogLikelihood: 1.2 }],
          neuralIndependentHoldoutExamples: 2000,
          neuralIndependentHoldoutLanguagesEvaluated: 30,
          neuralIndependentHoldoutMeanNegativeLogLikelihood: 1.1,
          neuralIndependentHoldoutPerLanguage: [{ languageTag: "en", examples: 100, meanNegativeLogLikelihood: 1.1 }],
          independentGoldValidation: false,
          variantTrainingMatrixSummary: { total: 97 },
          outputPath: paths[0],
          reportPath: paths[1],
          neuralCheckpointPath: paths[2],
          specialistCheckpointPath: paths[3],
          checkpointBundlePath: paths[4],
          variantNeuralCheckpointPath: paths[5],
          variantSpecialistCheckpointPath: paths[6],
        };
      },
      trainingDependencies: {
        onProgress: event => trainingEvents.push(event),
      },
    }
  );
  assert.deepEqual(trainingEvents, [{ event: "fixture-neural-training-completed", languageCount: 30 }]);
  assert.equal(result.encryptedArtifacts.length, 7);
  assert.equal(result.acquisitionExecuted, true);
  assert.equal(result.trainingPipelineExecuted, true);
  assert.equal(result.trainingExecuted, true);
  assert.equal(result.allEngineCheckpointsReused, false);
  assert.deepEqual(result.engineTrainingExecuted, { statistical: true, neural: true, specialist: true });
  assert.deepEqual(result.statisticalParameterDelta, parameterDeltas.statistical);
  assert.deepEqual(result.neuralParameterDelta, parameterDeltas.neural);
  assert.deepEqual(result.specialistParameterDelta, parameterDeltas.specialist);
  assert.equal(result.learningAcceptanceSummary?.acceptedLanguageCount, 30,
    "the encrypted wrapper must pass the per-language acceptance ledger to the private-cycle report");
  assert.equal(result.neuralBaselineEvaluationKind, "same-cycle-untrained-initialization");
  assert.equal(result.statisticalBaselineEvaluationKind, "same-cycle-half-training-text");
  assert.equal(result.authorizedSourceCount, 151);
  assert.equal(result.worksAcquiredAndValidated, 151);
  assert.equal(result.worksTrained, 149);
  assert.equal(result.worksTrainedThisCycle, 149);
  assert.deepEqual(result.sourcesPerLanguage, { en: 12, es: 10, tr: 2 });
  assert.deepEqual(result.trainingSourcesPerLanguage, { en: 11, es: 9, tr: 1 });
  assert.deepEqual(result.trainingCodePointsByLanguage, { en: 300000, es: 250000, tr: 50000 });
  assert.equal(result.neuralTrainingLanguageCount, 2);
  assert.deepEqual(result.neuralTrainingLanguagesWithNewData, ["en", "es"]);
  assert.equal(result.neuralTrainingByLanguage.length, 2);
  assert.deepEqual(result.specialistLayerCoverageByLanguage[0].executedEngines, ["linguistic-specialist"]);
  assert.equal(result.statisticalIndependentHoldoutTop1Accuracy, 0.7);
  assert.equal(result.statisticalIndependentHoldoutLanguagesEvaluated, 30);
  assert.equal(result.neuralIndependentHoldoutLanguagesEvaluated, 30);
  assert.equal(result.neuralIndependentHoldoutPerLanguage[0].languageTag, "en");
  assert.equal(result.totalSampledCodePoints, 600000);
  assert.equal(result.recordsUsedForTraining, 12000);
  assert.equal(result.statisticalRecordsAddedThisCycle, 12000);
  assert.equal(result.neuralTrainingExamplesAddedThisCycle, 40000);
  assert.equal(result.neuralTrainingExamplesProcessedThisCycle, 40000);
  assert.equal(result.neuralTrainingExamplesNewSourceThisCycle, 40000);
  assert.equal(result.neuralTrainingExamplesReplayedThisCycle, 0);
  assert.equal(result.neuralTrainingExamplesRetainedThisCycle, 40000);
  assert.equal(result.neuralTrainingExamplesRolledBackThisCycle, 0);
  assert.equal(result.neuralTrainingExamplesUnchangedThisCycle, 0);
  assert.deepEqual(result.neuralAdapterRollbackSummary, { status: "full-parameter-rebuild", retainedExamples: 40000, rolledBackExamples: 0, unchangedExamples: 0 });
  assert.equal(result.specialistTrainingDocumentsUsedThisCycle, 1100);
  assert.equal(result.statisticalTrainingMode, "incremental-delta-merged");
  assert.equal(result.statisticalNewSourceCount, 4);
  assert.equal(result.neuralTrainingMode, "full-corpus-rebuild-from-approved-sources");
  assert.equal(result.neuralFullCorpusRebuild, true);
  assert.equal(result.neuralTrainingCheckpointResumed, false);
  assert.equal(result.neuralReplayCompatibleBaseline, false);
  assert.equal(result.neuralIncrementalUpdateScope, "all-parameters");
  assert.equal(result.neuralBaselinePreservedForEvaluation, true);
  assert.equal(assertRuntime30FullRetrainCompleted(result, true), true);
  assert.equal(result.neuralNewSourceCount, 4);
  assert.equal(result.neuralTrainingExamples, 40000);
  assert.equal(result.neuralTrainingCodePointsUsed, 80000);
  assert.equal(result.specialistTrainingMode, "full-corpus-rebuild-after-source-expansion");
  assert.equal(result.specialistCorpusPretrainingTrained, true);
  assert.equal(result.specialistCorpusCheckpointReused, false);
  assert.equal(result.specialistLanguagesTrained, 30);
  assert.equal(result.specialistDocumentsTrained, 1200);
  assert.equal(result.runtimeEngineBundleLanguagesVerified, 30);
  assert.equal(result.independentGoldValidation, false);
  assert.equal(result.plaintextCheckpointPersisted, false);
  assert.equal(result.encryption, "AES-256-GCM");
  for (const item of result.encryptedArtifacts) {
    const serialized = await readFile(item.outputPath, "utf8");
    assert.equal(serialized.includes("secretPayload"), false);
    const envelope = JSON.parse(serialized);
    const restored = decryptRuntime30PrivateCheckpoint(envelope, key, item.artifactId);
    assert.equal(JSON.parse(Buffer.from(restored).toString("utf8")).secretPayload, "must stay encrypted");
  }
  await assert.rejects(() => readFile(outputPath, "utf8"), { code: "ENOENT" });
});

test("allows absent optional exact-variant checkpoints while requiring base engine artifacts", async () => {
  const outputPath = path.join(root, "base-only.json");
  const result = await runEncryptedApprovedTraining(
    ["--output=" + outputPath, "--max-code-points=4000"],
    {
      RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: key.toString("base64"),
      RUNTIME30_FORCE_NEURAL_RETRAIN: "true",
    },
    {
      trainImpl: async options => {
        assert.equal(options.forceNeuralRetrain,true,"neural retrain flag must reach the actual trainer");
        const base = options.outputPath.slice(0, -".json".length);
        const paths = {
          outputPath: options.outputPath,
          reportPath: options.reportPath,
          neuralCheckpointPath: base + ".neural-checkpoint.json",
          specialistCheckpointPath: base + ".specialist-corpus-checkpoint.json",
          checkpointBundlePath: base + ".checkpoint-bundle.json",
          variantNeuralCheckpointPath: base + ".variant-neural-checkpoint.json",
          variantSpecialistCheckpointPath: base + ".variant-specialist-checkpoint.json",
        };
        for (const file of [
          paths.outputPath, paths.reportPath, paths.neuralCheckpointPath,
          paths.specialistCheckpointPath, paths.checkpointBundlePath,
        ]) await writeFile(file, JSON.stringify({ baseArtifact: true }));
        return { ...paths, status: "trained", trainingKind: "fixture", languagesTrained: 30 };
      },
    }
  );
  assert.equal(result.encryptedArtifacts.length, 5);
  assert.equal(result.encryptedArtifacts.some(item => item.artifactId.includes("variant")), false);
});

test("rejects modified ciphertext and wrong checkpoint artifact identity", async () => {
  const input = path.join(root, "tamper-source.json");
  const output = path.join(root, "tamper-source.enc.json");
  await writeFile(input, JSON.stringify({ privateWeights: [1, 2, 3] }));
  await encryptRuntime30TrainingArtifacts([
    { inputPath: input, outputPath: output, artifactId: "runtime30-neural-checkpoint" },
  ], key);
  const envelope = JSON.parse(await readFile(output, "utf8"));
  const ciphertext = Buffer.from(envelope.ciphertextBase64, "base64");
  ciphertext[0] ^= 1;
  envelope.ciphertextBase64 = ciphertext.toString("base64");
  assert.throws(
    () => decryptRuntime30PrivateCheckpoint(envelope, key, "runtime30-neural-checkpoint")
  );
  const original = JSON.parse(await readFile(output, "utf8"));
  assert.throws(
    () => decryptRuntime30PrivateCheckpoint(original, key, "runtime30-checkpoint-bundle"),
    /metadata is invalid/
  );
});

test("cleans private staging when setup fails before training begins", async () => {
  let stagingPath;
  let cleanupPath;
  await assert.rejects(
    () => runEncryptedApprovedTraining(
      ["--output=" + path.join(root, "setup-failure.json")],
      { RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: key.toString("base64") },
      {
        mkdtempImpl: async prefix => {
          stagingPath = await mkdtemp(prefix);
          return stagingPath;
        },
        mkdirImpl: async () => { throw Object.assign(new Error("simulated setup failure"), { code: "EIO" }); },
        rmImpl: async (target, options) => {
          cleanupPath = target;
          await rm(target, options);
        },
      }
    ),
    { code: "EIO" }
  );
  assert.equal(cleanupPath, stagingPath);
});

test("removes private test artifacts", async () => {
  await rm(root, { recursive: true, force: true });
});
