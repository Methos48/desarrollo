import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveRuntime30VariantNeuralCodePointBudget,
  summarizeRuntime30VariantNeuralDocuments
} from "../scripts/train-approved-literature-runtime30.mjs";

test("regional neural budget scales with exact-locale source count", () => {
  assert.equal(resolveRuntime30VariantNeuralCodePointBudget(4_000, 1), 15_000);
  assert.equal(resolveRuntime30VariantNeuralCodePointBudget(4_000, 18), 72_000);
  assert.equal(resolveRuntime30VariantNeuralCodePointBudget(4_000, 30), 120_000);
  assert.equal(resolveRuntime30VariantNeuralCodePointBudget(120_000, 18), 120_000);
});

test("regional neural budget is zero when no exact-locale source was acquired", () => {
  assert.equal(resolveRuntime30VariantNeuralCodePointBudget(4_000, 0), 0);
});

test("regional neural budget rejects invalid sample limits and source counts", () => {
  for (const [maxCodePoints, sourceCount] of [
    [3_999, 1],
    [120_001, 1],
    [4_000, -1],
    [4_000, 1.5],
    [Number.NaN, 1],
    [4_000, Number.MAX_SAFE_INTEGER + 1],
  ]) {
    assert.throws(
      () => resolveRuntime30VariantNeuralCodePointBudget(maxCodePoints, sourceCount),
      { code: "INVALID_ARGUMENT" }
    );
  }
});

test("regional neural coverage is reported independently for each exact locale", () => {
  const summary = summarizeRuntime30VariantNeuralDocuments([
    { sourceId: "source-en-gb@v1", languageTag: "en-GB", text: "Hello 🌍" },
    { sourceId: "source-en-gb@v1", languageTag: "en-GB", text: "Good day" },
    { sourceId: "source-en-gb-2@v1", languageTag: "en-GB", text: "Cheers" },
    { sourceId: "source-en-us@v1", languageTag: "en-US", text: "Howdy" },
  ]);
  assert.deepEqual(summary, [
    { languageTag: "en-GB", sourceCount: 2, documentCount: 3, codePointsUsed: 21 },
    { languageTag: "en-US", sourceCount: 1, documentCount: 1, codePointsUsed: 5 },
  ]);
  assert.equal(JSON.stringify(summary).includes("source-en-gb"), false);
});

test("regional neural coverage rejects base, unregistered and malformed locale documents", () => {
  assert.deepEqual(summarizeRuntime30VariantNeuralDocuments([]), []);
  for (const document of [
    { sourceId: "source", languageTag: "en", text: "Hello" },
    { sourceId: "source", languageTag: "en-XX", text: "Hello" },
    { sourceId: "source", languageTag: "en-GB", text: "" },
    { sourceId: "", languageTag: "en-GB", text: "Hello" },
    null,
  ]) {
    assert.throws(
      () => summarizeRuntime30VariantNeuralDocuments([document]),
      { code: "INVALID_ARGUMENT" }
    );
  }
});
