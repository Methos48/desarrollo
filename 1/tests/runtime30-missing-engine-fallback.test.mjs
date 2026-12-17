import test from "node:test";
import assert from "node:assert/strict";
import { analyzeWithRuntime30Engines, createRuntime30EngineRequest } from "../dist/runtime30-multi-engine-orchestrator.js";

test("reports a missing neural engine as degraded while preserving statistical and specialist fallback", async () => {
  const request = createRuntime30EngineRequest({
    text: "The lantern remained lit.",
    languageTag: "en",
    requestedLayers: ["orthography", "syntax"],
  });
  const evidence = (engine, layer) => ({
    evidenceId: engine + ":" + layer,
    engine,
    engineVersion: "test-1",
    languageTag: "en",
    layer,
    status: "candidate",
    payload: { source: engine },
    scoreMeaning: "test-only candidate score",
    sourceKind: engine === "statistical" ? "authorized-statistical-profile" : "project-owned",
    provenance: [engine + "-fixture"],
  });
  let statisticalCalls = 0;
  let specialistCalls = 0;
  const bundle = {
    statistical: {
      kind: "statistical",
      analyze: async () => {
        statisticalCalls++;
        return {
          engine: "statistical",
          engineVersion: "test-1",
          evidence: [evidence("statistical", "orthography")],
          diagnostics: [],
        };
      },
    },
    linguisticSpecialist: {
      kind: "linguistic-specialist",
      analyze: async () => {
        specialistCalls++;
        return {
          engine: "linguistic-specialist",
          engineVersion: "test-1",
          evidence: [evidence("linguistic-specialist", "syntax")],
          diagnostics: [],
        };
      },
    },
  };

  const result = await analyzeWithRuntime30Engines(bundle, request);

  assert.equal(statisticalCalls, 1);
  assert.equal(specialistCalls, 1);
  assert.equal(result.status, "partial");
  assert.deepEqual(result.executedEngines, ["statistical", "linguistic-specialist"]);
  assert.deepEqual(result.unavailableEngines, ["neural"]);
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].code, "ENGINE_NOT_CONFIGURED");
  assert.equal(result.evidence.length, 2);
  assert.equal(result.reconciliation.evidence.length, 2);
});
