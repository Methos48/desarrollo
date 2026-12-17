import test from "node:test";
import assert from "node:assert/strict";
import {
  trainRuntime30NeuralModelInWorker,
  trainRuntime30SpecialistCorpusProfilesInWorker,
} from "../dist/index.js";

test("neural worker returns a project-owned checkpoint", async () => {
  const checkpoint = await trainRuntime30NeuralModelInWorker([
    { sourceId: "source-en-1", languageTag: "en", text: "hello world hello" },
    { sourceId: "source-en-2", languageTag: "en", text: "world of language" },
  ], {
    authorizedSourceIds: new Set(["source-en-1", "source-en-2"]),
    manifestSha256: "a".repeat(64),
    seed: 17,
    epochs: 1,
    embeddingSize: 4,
    maxVocabulary: 32,
  });
  assert.deepEqual(checkpoint.languageTags, ["en"]);
  assert.ok(checkpoint.training.examples > 0);
});

test("specialist worker returns all nine distributional layers", async () => {
  const result = await trainRuntime30SpecialistCorpusProfilesInWorker([
    { sourceId: "source-en", languageTag: "en", text: "The quiet library opened at dawn. The reader entered." },
    { sourceId: "source-es", languageTag: "es", text: "La biblioteca abrió al amanecer. El lector entró." },
  ]);
  assert.equal(result.languagesTrained, 2);
  assert.equal(result.layersTrained.length, 9);
  assert.equal(result.privacy.rawTextStored, false);
});

test("aborting neural worker training terminates its CPU-bound worker", async () => {
  const controller = new AbortController();
  const training = trainRuntime30NeuralModelInWorker([
    { sourceId: "source-en-large", languageTag: "en", text: "abcdefghij ".repeat(120_000) },
  ], {
    authorizedSourceIds: new Set(["source-en-large"]),
    manifestSha256: "b".repeat(64),
    seed: 19,
    epochs: 2,
    embeddingSize: 16,
    maxVocabulary: 128,
    signal: controller.signal,
  });
  setImmediate(() => controller.abort());
  await assert.rejects(training, { code: "ENGINE_ABORTED" });
});


test("aborting specialist worker training terminates its CPU-bound worker", async () => {
  const controller = new AbortController();
  const training = trainRuntime30SpecialistCorpusProfilesInWorker([
    {
      sourceId: "source-en-specialist-large",
      languageTag: "en",
      text: "The narrative specialist processes repeated contextual patterns. ".repeat(80_000),
    },
  ], controller.signal);
  setTimeout(() => controller.abort(), 5);
  await assert.rejects(training, { code: "ENGINE_ABORTED" });
});

test("a pre-aborted specialist signal prevents worker training from starting", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    trainRuntime30SpecialistCorpusProfilesInWorker([
      { sourceId: "source-en-pre-aborted", languageTag: "en", text: "A short narrative." },
    ], controller.signal),
    { code: "ENGINE_ABORTED" },
  );
});
