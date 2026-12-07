import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveRuntime30VariantNeuralCodePointBudget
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
