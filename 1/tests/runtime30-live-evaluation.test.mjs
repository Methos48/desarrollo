import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {
  runRuntime30LiveEvaluation,
  compareRuntime30SpecialistHoldoutReports,
  toRuntime30AIEvaluationCases,
} from "../dist/runtime30-live-evaluation.js";
import { createRuntime30AIEvaluationReport } from "../dist/runtime30-ai-evaluation-ledger.js";

function evidence(engine, layer, status, evidenceId, payload) {
  return {
    evidenceId,
    engine,
    engineVersion: "test-engine-1",
    languageTag: "en",
    layer,
    status,
    payload,
    scoreMeaning: "fixture-only test evidence; not a calibrated probability",
    sourceKind: "project-owned",
    provenance: ["runtime30-live-evaluation-test"],
  };
}

function response(engine, items = []) {
  return { engine, engineVersion: "test-engine-1", evidence: items, diagnostics: [] };
}

function bundle(overrides = {}) {
  return {
    statistical: {
      kind: "statistical",
      analyze: async () => response("statistical", [
        evidence("statistical", "semantics", "supported", "meaning-1", {meaning: "key-access", sense: "figurative"}),
      ]),
      ...overrides.statistical,
    },
    neural: {
      kind: "neural",
      modelId: "fixture-neural",
      modelVersion: "fixture-1",
      analyze: async () => response("neural"),
      ...overrides.neural,
    },
    linguisticSpecialist: {
      kind: "linguistic-specialist",
      analyze: async () => response("linguistic-specialist"),
      ...overrides.linguisticSpecialist,
    },
  };
}

function evaluationCase(overrides = {}) {
  return {
    caseId: "en-semantic-ordinary",
    languageTag: "en",
    dimension: "semantics",
    scenario: "ordinary",
    sourceClass: "ai-original",
    text: "The old key opened the hidden door.",
    requestedLayers: ["semantics"],
    expected: {
      interpretationStatus: "resolved",
      requiredEvidence: [{
        engine: "statistical",
        layer: "semantics",
        status: "supported",
        payloadContains: {meaning: "key-access"},
      }],
      forbiddenEvidence: [{engine: "neural", layer: "semantics", status: "supported"}],
      minimumEvidenceCount: 1,
    },
    ...overrides,
  };
}


function specialistMatrixReport(passCaseIds = new Set(), omitCaseId = null, sourceOverrides = {}) {
  const rows = [];
  const tags = ["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur",
    "tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
  for (const languageTag of tags) {
    for (const scenario of ["ordinary","ambiguous","adversarial"]) {
      const caseId = languageTag + "-" + scenario;
      if (caseId === omitCaseId) continue;
      rows.push({
        caseId, languageTag, scenario, dimension:"semantics", sourceClass:"ai-original",
        sourceId:sourceOverrides[languageTag] ?? ("holdout-" + languageTag),
        inputSha256:createHash("sha256").update("input:" + languageTag + ":" + scenario).digest("hex"),
        outputSha256:createHash("sha256").update("output:" + languageTag + ":" + scenario + ":" + (passCaseIds.has(caseId) ? "pass" : "fail")).digest("hex"),
        expectationSha256:createHash("sha256").update("oracle:" + languageTag + ":" + scenario).digest("hex"),
        outcome:passCaseIds.has(caseId) ? "pass" : "fail",
        executionStatus:"complete",
        executedEngines:["statistical","neural","linguistic-specialist"],
      });
    }
  }
  const emptySummary = {cases:rows.length,completed:rows.length,passed:0,failed:rows.length,inconclusive:0,coverage:1,accuracy:0,abstentionRate:0};
  return {
    schema:"runtime30-live-evaluation/1.1.0",
    summary:emptySummary,
    perLanguage:[],
    perDimension:[],
    perScenario:[],
    perSourceClass:[],
    perCase:rows,
  };
}

test("specialist pre/post comparison uses a fixed 30-language, three-scenario disjoint matrix", () => {
  const before = specialistMatrixReport();
  const improved = new Set(["en-ordinary","en-ambiguous","en-adversarial"]);
  const after = specialistMatrixReport(improved);
  const result = compareRuntime30SpecialistHoldoutReports(before, after, ["train-en"]);
  assert.equal(result.independentSourceCount, 30);
  assert.equal(result.languagesCompared, 30);
  assert.equal(result.independentSourcesPerLanguage.length, 30);
  assert.equal(result.comparisons.correctInterpretationAccuracy.perLanguage[0].delta, 1);
  assert.equal(result.comparisons.correctInterpretationAccuracy.improvedLanguages, 1);
  assert.equal(result.comparisons.correctInterpretationAccuracy.degradedLanguages, 0);
  assert.deepEqual(result.scenarioCoverage, ["ordinary","ambiguous","adversarial"]);
});

test("specialist pre/post comparison requires exactly one case per language and scenario", () => {
  const before = specialistMatrixReport();
  const after = specialistMatrixReport();
  before.perCase.push({...before.perCase[0], caseId:"en-ordinary-duplicate"});
  after.perCase.push({...after.perCase[0], caseId:"en-ordinary-duplicate"});
  assert.throws(
    () => compareRuntime30SpecialistHoldoutReports(before, after, ["train-en"]),
    /exactly one case for every language and scenario/,
  );
});

test("specialist pre/post comparison rejects changed scoring expectations for an unchanged input", () => {
  const before = specialistMatrixReport();
  const after = specialistMatrixReport();
  after.perCase[0].expectationSha256 = createHash("sha256").update("different-oracle").digest("hex");
  assert.throws(
    () => compareRuntime30SpecialistHoldoutReports(before, after, ["train-en"]),
    /identical, complete, scored/,
  );
});

test("specialist pre/post comparison rejects malformed input and output digests", () => {
  for (const field of ["inputSha256", "outputSha256"]) {
    const before = specialistMatrixReport();
    const after = specialistMatrixReport();
    before.perCase[0][field] = "not-a-sha256";
    after.perCase[0][field] = "not-a-sha256";
    assert.throws(
      () => compareRuntime30SpecialistHoldoutReports(before, after, ["train-en"]),
      /identical, complete, scored/,
      field + " must be a valid SHA-256 digest in both reports",
    );
  }
});

test("specialist pre/post comparison rejects a changed dimension for an unchanged case", () => {
  const before = specialistMatrixReport();
  const after = specialistMatrixReport();
  after.perCase[0].dimension = "morphology";
  assert.throws(
    () => compareRuntime30SpecialistHoldoutReports(before, after, ["train-en"]),
    /identical, complete, scored/,
  );
});

test("specialist pre/post comparison rejects leakage, changed cases, and incomplete scenario coverage", () => {
  const baseline = specialistMatrixReport();
  assert.throws(() => compareRuntime30SpecialistHoldoutReports(
    baseline, baseline, ["holdout-en"]), /overlaps the training source set/);
  assert.throws(() => compareRuntime30SpecialistHoldoutReports(
    baseline, specialistMatrixReport(new Set(), "en-ambiguous"), ["train-en"]),
    /same non-empty unique case set/);
  const changed = specialistMatrixReport();
  changed.perCase[0].inputSha256 = "f".repeat(64);
  assert.throws(() => compareRuntime30SpecialistHoldoutReports(
    baseline, changed, ["train-en"]), /identical, complete, scored/);
  const noAdversarial = specialistMatrixReport(new Set(), "ta-adversarial");
  assert.throws(() => compareRuntime30SpecialistHoldoutReports(
    noAdversarial, noAdversarial, ["train-en"]), /exactly one case for every language and scenario/);
});

test("executes all configured engines and scores actual evidence against explicit expectations", async () => {
  const report = await runRuntime30LiveEvaluation(bundle(), [evaluationCase()]);
  const row = report.perCase[0];
  assert.equal(report.schema, "runtime30-live-evaluation/1.1.0");
  assert.equal(report.summary.cases, 1);
  assert.equal(report.summary.completed, 1);
  assert.equal(report.summary.passed, 1);
  assert.equal(row?.outcome, "pass");
  assert.equal(row?.interpretationStatus, "resolved");
  assert.equal(row?.matchedRequiredEvidence, 1);
  assert.equal(row?.forbiddenEvidenceMatches, 0);
  assert.match(row?.inputSha256 ?? "", /^[a-f0-9]{64}$/u);
  assert.match(row?.outputSha256 ?? "", /^[a-f0-9]{64}$/u);
  assert.equal(report.perLanguage.length, 30);
  assert.equal(JSON.stringify(report).includes("The old key opened the hidden door."), false);
});

test("a status-only oracle cannot count a completed case as a linguistic pass", async () => {
  const report = await runRuntime30LiveEvaluation(bundle(), [
    evaluationCase({
      caseId: "en-semantic-status-only",
      expected: {interpretationStatus: "resolved"},
    }),
  ]);
  assert.equal(report.perCase[0]?.executionStatus, "complete");
  assert.equal(report.perCase[0]?.outcome, "inconclusive");
  assert.equal(report.perCase[0]?.failureCodes.includes("EVALUATION_ORACLE_HAS_NO_EVIDENCE_REQUIREMENT"), true);
  assert.equal(report.summary.passed, 0);
  assert.equal(report.summary.failed, 0);
  assert.equal(report.summary.inconclusive, 1);
  assert.equal(report.summary.accuracy, 0);
});

test("a complete runtime run fails when interpretation or evidence differs from the expected result", async () => {
  const report = await runRuntime30LiveEvaluation(bundle(), [
    evaluationCase({
      caseId: "en-semantic-wrong-oracle",
      expected: {
        interpretationStatus: "ambiguous",
        requiredEvidence: [{engine: "statistical", layer: "semantics", status: "supported"}],
      },
    }),
  ]);
  assert.equal(report.perCase[0]?.executionStatus, "complete");
  assert.equal(report.perCase[0]?.outcome, "fail");
  assert.equal(report.summary.failed, 1);
  assert.equal(report.summary.accuracy, 0);
});

test("a failed engine makes the case inconclusive rather than a pass", async () => {
  const failing = bundle({
    neural: {
      analyze: async () => { throw new Error("fixture failure"); },
    },
  });
  const report = await runRuntime30LiveEvaluation(failing, [
    evaluationCase({
      caseId: "en-neural-failure",
      expected: {interpretationStatus: "insufficient-evidence"},
    }),
  ]);
  assert.equal(report.perCase[0]?.executionStatus, "partial");
  assert.equal(report.perCase[0]?.outcome, "inconclusive");
  assert.equal(report.perCase[0]?.failureCodes.includes("ENGINE_EXECUTION_FAILED"), true);
  assert.equal(report.summary.passed, 0);
  assert.equal(report.summary.inconclusive, 1);
});

test("ledger handoff uses live input/output digests and keeps CI pending by default", async () => {
  const report = await runRuntime30LiveEvaluation(bundle(), [evaluationCase()]);
  const cases = toRuntime30AIEvaluationCases(report, {
    commitSha: "a".repeat(40),
    runtimeVersion: "runtime30-live-evaluation-test-1",
  });
  assert.equal(cases.length, 1);
  assert.equal(cases[0]?.technicalCiStatus, "pending");
  assert.ok(cases[0]?.evidenceRefs.some(ref => ref.startsWith("runtime30-live-output-sha256:")));
  const ledger = createRuntime30AIEvaluationReport(cases);
  const unit = ledger.units.find(item => item.languageTag === "en");
  assert.equal(unit?.passedCases, 1);
  assert.equal(unit?.eligiblePassingCases, 0);
  assert.equal(unit?.aiEvaluationStatus, "partial");
});

test("independent external evaluation sources must have verified rights and be disjoint from training", async () => {
  const authorization = {
    kind: "cc0",
    sourceId: "external-holdout-en-01",
    license: "CC0-1.0",
    licenseProofRef: "proof:cc0",
    sourceProofRef: "proof:source",
    contentSha256: "b".repeat(64),
  };
  const item = evaluationCase({
    caseId: "en-independent-external",
    sourceClass: "authorized-external",
    sourceId: "external-holdout-en-01",
    sourceAuthorization: authorization,
  });
  await assert.rejects(
    () => runRuntime30LiveEvaluation(bundle(), [item]),
    /requires the exact training source ID set/,
  );
  await assert.rejects(
    () => runRuntime30LiveEvaluation(bundle(), [item], {trainingSourceIds: ["external-holdout-en-01"]}),
    /overlaps the training source allowlist/,
  );
  const accepted = await runRuntime30LiveEvaluation(bundle(), [item], {trainingSourceIds: ["different-training-source"]});
  assert.equal(accepted.perCase[0]?.outcome, "pass");
});

test("any case tied to a source requires the exact training source ID set", async () => {
  const item = evaluationCase({
    caseId: "en-real-unannotated-holdout",
    sourceClass: "real-unannotated",
    sourceId: "holdout-work-en-01",
    expected: {interpretationStatus: "resolved"},
  });
  await assert.rejects(
    () => runRuntime30LiveEvaluation(bundle(), [item]),
    /requires the exact training source ID set/,
  );
  const accepted = await runRuntime30LiveEvaluation(bundle(), [evaluationCase(), item], {
    trainingSourceIds: ["different-training-source"],
  });
  const unannotatedRow = accepted.perCase.find(row => row.caseId === "en-real-unannotated-holdout");
  assert.equal(unannotatedRow?.executionStatus, "complete");
  assert.equal(unannotatedRow?.outcome, "inconclusive");
  assert.equal(accepted.summary.cases, 2);
  assert.equal(accepted.summary.completed, 2);
  assert.equal(accepted.summary.passed, 1);
  assert.equal(accepted.summary.inconclusive, 1);
  assert.equal(accepted.summary.accuracy, 1, "unannotated complete executions are excluded from the accuracy denominator");
  const sourceClassSummary = accepted.perSourceClass.find(row => row.sourceClass === "real-unannotated");
  assert.equal(sourceClassSummary?.passed, 0);
  assert.equal(sourceClassSummary?.inconclusive, 1);
  assert.equal(sourceClassSummary?.coverage, 1);
  assert.equal(accepted.perSourceClass.find(row => row.sourceClass === "ai-original")?.accuracy, 1);
  await assert.rejects(
    () => runRuntime30LiveEvaluation(bundle(), [{
      ...item,
      caseId: "mislabelled-annotated-as-unannotated",
      humanAnnotation: {
        reviewerIds: ["reviewer-a", "reviewer-b"],
        guidelineVersion: "runtime30-gold-v1",
        adjudicationRef: "review:123",
        doubleAnnotated: true,
        disagreementsResolved: true,
      },
    }], {trainingSourceIds: ["different-training-source"]}),
    /must not carry a human annotation/,
  );
});

test("rejects evaluation dimensions that are not exercised by the requested engine layers", async () => {
  const mismatchedCases = [
    evaluationCase({caseId:"mismatch-morphology", dimension:"morphology", requestedLayers:["syntax"]}),
    evaluationCase({caseId:"mismatch-syntax", dimension:"syntax", requestedLayers:["semantics"]}),
    evaluationCase({caseId:"mismatch-semantics", dimension:"semantics", requestedLayers:["orthography"]}),
    evaluationCase({caseId:"mismatch-pragmatics", dimension:"pragmatics", requestedLayers:["syntax"]}),
    evaluationCase({caseId:"integration-single-layer", dimension:"integration", requestedLayers:["syntax"]}),
  ];
  for (const item of mismatchedCases) {
    await assert.rejects(
      () => runRuntime30LiveEvaluation(bundle(), [item]),
      /requested layers must exercise the declared dimension/u,
    );
  }
});

test("accepts the registered layer families and genuine cross-layer integration cases", async () => {
  const validCases = [
    evaluationCase({caseId:"valid-morphology", dimension:"morphology", requestedLayers:["morphology"]}),
    evaluationCase({caseId:"valid-syntax", dimension:"syntax", requestedLayers:["grammatical-relations"]}),
    evaluationCase({caseId:"valid-semantics", dimension:"semantics", requestedLayers:["semantic-relations"]}),
    evaluationCase({caseId:"valid-pragmatics", dimension:"pragmatics", requestedLayers:["idioms"]}),
    evaluationCase({caseId:"valid-integration", dimension:"integration", requestedLayers:["syntax","semantics"]}),
    evaluationCase({caseId:"valid-robustness", dimension:"robustness", requestedLayers:["orthography"]}),
  ];
  const report = await runRuntime30LiveEvaluation(bundle(), validCases);
  assert.equal(report.summary.cases, validCases.length);
});

test("rejects duplicate case IDs and malformed evidence expectations", async () => {
  await assert.rejects(
    () => runRuntime30LiveEvaluation(bundle(), [evaluationCase(), evaluationCase()]),
    /unique/,
  );
  await assert.rejects(
    () => runRuntime30LiveEvaluation(bundle(), [
      evaluationCase({caseId: "invalid-matcher", expected: {
        interpretationStatus: "resolved",
        requiredEvidence: [{layer: "not-a-layer"}],
      }}),
    ]),
    /matchers are malformed/,
  );
});
