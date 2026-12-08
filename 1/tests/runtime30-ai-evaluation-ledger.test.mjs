import assert from "node:assert/strict";
import test from "node:test";
import { LANGUAGE_CATALOG } from "../dist/language-catalog.js";
import {
  RUNTIME30_AI_EVALUATION_DIMENSIONS,
  RUNTIME30_AI_EVALUATION_SCENARIOS,
  createRuntime30AIEvaluationReport,
} from "../dist/runtime30-ai-evaluation-ledger.js";

const completeTagCases = (languageTag, prefix = languageTag) =>
  RUNTIME30_AI_EVALUATION_DIMENSIONS.flatMap(dimension =>
    RUNTIME30_AI_EVALUATION_SCENARIOS.map(scenario => ({
      caseId: prefix + ":" + dimension + ":" + scenario,
      languageTag,
      dimension,
      scenario,
      sourceClass: "ai-original",
      humanAnnotation: {
        reviewerIds: ["reviewer-a", "reviewer-b"],
        guidelineVersion: "runtime30-gold-guidelines/1.0",
        adjudicationRef: "gold-adjudication:" + prefix,
        doubleAnnotated: true,
        disagreementsResolved: true,
      },
      outcome: "pass",
      implementationStatus: "implemented",
      runtimeExecutionStatus: "executed",
      technicalCiStatus: "passed",
      evidenceRefs: ["evaluation-output:" + prefix, "criterion:" + dimension + ":" + scenario],
      commitSha: "d".repeat(40),
      runtimeVersion: "runtime30-test-1",
    }))
  );

test("catalogs all 30 base languages and their 97 exact tags without inheriting variant acceptance", () => {
  const report = createRuntime30AIEvaluationReport([]);
  assert.equal(report.cataloguedLanguages, 30);
  assert.equal(report.cataloguedTags, 97);
  assert.equal(report.pendingTags, 97);
  assert.equal(report.evaluatedTags, 0);
  assert.equal(report.acceptedInternalTags, 0);
});

test("accepts one exact locale only after all six dimensions and five scenarios pass", () => {
  const report = createRuntime30AIEvaluationReport(completeTagCases("pt-BR"));
  const variant = report.units.find(item => item.languageTag === "pt-BR");
  const base = report.units.find(item => item.languageTag === "pt");
  assert.equal(variant?.aiEvaluationStatus, "accepted-internal");
  assert.equal(variant?.coveredCells, 30);
  assert.equal(variant?.requiredCells, 30);
  assert.equal(base?.aiEvaluationStatus, "pending");
  assert.equal(report.acceptedInternalTags, 1);
  assert.equal(report.evaluatedTags, 1);
  assert.equal(report.coverageByDimension.length, 6);
  assert.equal(report.coverageByScenario.length, 5);
  assert.deepEqual(report.coverageByDimension[0], {
    cell: "morphology", tagsWithCases: 1, tagsWithEligiblePass: 1,
    tagsWithFailures: 0, requiredTags: 97,
  });
  assert.deepEqual(report.coverageByScenario[0], {
    cell: "ordinary", tagsWithCases: 1, tagsWithEligiblePass: 1,
    tagsWithFailures: 0, requiredTags: 97,
  });
});

test("evaluates base languages and regional variants as independent units across the complete 97-tag catalogue", () => {
  const baseTags=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
  assert.deepEqual(LANGUAGE_CATALOG.map(item=>item.tag),baseTags);
  const cases=baseTags.flatMap(tag=>completeTagCases(tag,"base-"+tag));
  const report=createRuntime30AIEvaluationReport(cases);
  assert.equal(report.cataloguedTags,97);
  assert.equal(report.evaluatedTags,30);
  assert.equal(report.acceptedInternalTags,30);
  assert.equal(report.pendingTags,67);
  for(const tag of baseTags){
    assert.equal(report.units.find(unit=>unit.languageTag===tag)?.aiEvaluationStatus,"accepted-internal",tag);
  }
  for(const unit of report.units.filter(unit=>unit.isVariant)){
    assert.equal(unit.aiEvaluationStatus,"pending",unit.languageTag);
    assert.equal(unit.coveredCells,0,unit.languageTag);
  }
});

test("keeps incomplete, failed and inconclusive evaluations distinct", () => {
  const incomplete = completeTagCases("en").slice(0, 2);
  const partial = createRuntime30AIEvaluationReport(incomplete);
  assert.equal(partial.units.find(item => item.languageTag === "en")?.aiEvaluationStatus, "partial");

  const failed = completeTagCases("es");
  failed[0] = { ...failed[0], outcome: "fail" };
  const failedReport = createRuntime30AIEvaluationReport(failed);
  assert.equal(failedReport.units.find(item => item.languageTag === "es")?.aiEvaluationStatus, "failed");

  const inconclusive = completeTagCases("fr");
  inconclusive[0] = { ...inconclusive[0], outcome: "inconclusive" };
  const inconclusiveReport = createRuntime30AIEvaluationReport(inconclusive);
  assert.equal(inconclusiveReport.units.find(item => item.languageTag === "fr")?.aiEvaluationStatus, "partial");
});

test("aggregate coverage excludes cells with failed outcomes or failed technical gates", () => {
  const cases = completeTagCases("es");
  const syntaxOrdinary = cases.findIndex(item => item.dimension === "syntax" && item.scenario === "ordinary");
  assert.ok(syntaxOrdinary >= 0);
  cases[syntaxOrdinary] = { ...cases[syntaxOrdinary], outcome: "fail" };
  const report = createRuntime30AIEvaluationReport(cases);
  const morphology = report.coverageByDimension.find(item => item.cell === "morphology");
  const syntax = report.coverageByDimension.find(item => item.cell === "syntax");
  const ordinary = report.coverageByScenario.find(item => item.cell === "ordinary");
  assert.equal(morphology?.tagsWithEligiblePass, 1);
  assert.equal(syntax?.tagsWithEligiblePass, 0);
  assert.equal(syntax?.tagsWithFailures, 1);
  assert.equal(ordinary?.tagsWithEligiblePass, 0);
  assert.equal(ordinary?.tagsWithFailures, 1);
});

test("aggregate coverage does not let a passing duplicate hide a failed CI gate in the same cell", () => {
  const cases = completeTagCases("fr");
  const original = cases.find(item => item.dimension === "semantics" && item.scenario === "ambiguous");
  assert.ok(original);
  cases.push({
    ...original,
    caseId: original.caseId + ":ci-regression",
    technicalCiStatus: "failed",
  });
  const report = createRuntime30AIEvaluationReport(cases);
  const semantics = report.coverageByDimension.find(item => item.cell === "semantics");
  const ambiguous = report.coverageByScenario.find(item => item.cell === "ambiguous");
  const unit = report.units.find(item => item.languageTag === "fr");
  assert.equal(semantics?.tagsWithEligiblePass, 0);
  assert.equal(semantics?.tagsWithFailures, 1);
  assert.equal(ambiguous?.tagsWithEligiblePass, 0);
  assert.equal(ambiguous?.tagsWithFailures, 1);
  assert.equal(unit?.aiEvaluationStatus, "failed");
});

test("empty ledger reports zero observed and eligible coverage for all 97 tags", () => {
  const report = createRuntime30AIEvaluationReport([]);
  assert.ok(report.coverageByDimension.every(item =>
    item.tagsWithCases === 0 && item.tagsWithEligiblePass === 0 &&
    item.tagsWithFailures === 0 && item.requiredTags === 97
  ));
  assert.ok(report.coverageByScenario.every(item =>
    item.tagsWithCases === 0 && item.tagsWithEligiblePass === 0 &&
    item.tagsWithFailures === 0 && item.requiredTags === 97
  ));
});

test("rejects unregistered variants, duplicate case IDs and missing evidence references", () => {
  const one = completeTagCases("en")[0];
  assert.ok(one);
  assert.throws(() => createRuntime30AIEvaluationReport([{ ...one, languageTag: "en-ZZ" }]), /exact catalogued tag/);
  assert.throws(() => createRuntime30AIEvaluationReport([one, one]), /unique/);
  assert.throws(() => createRuntime30AIEvaluationReport([{ ...one, evidenceRefs: [] }]), /evidence reference/);
});


test("never accepts an evaluation matrix with a failed technical CI gate",()=>{
  const cases=completeTagCases("de");
  cases[0]={...cases[0],technicalCiStatus:"failed"};
  const report=createRuntime30AIEvaluationReport(cases);
  assert.equal(report.units.find(item=>item.languageTag==="de")?.technicalCiStatus,"failed");
  assert.equal(report.units.find(item=>item.languageTag==="de")?.aiEvaluationStatus,"failed");
});


test("synthetic contract fixtures and unannotated real text never establish linguistic acceptance",()=>{
  for(const sourceClass of ["synthetic-contract","real-unannotated"]){
    const cases=completeTagCases("ta").map(item=>({...item,sourceClass}));
    const report=createRuntime30AIEvaluationReport(cases);
    const unit=report.units.find(item=>item.languageTag==="ta");
    assert.equal(unit?.cases,30);
    assert.equal(unit?.passedCases,30);
    assert.equal(unit?.eligiblePassingCases,0);
    assert.equal(unit?.coveredCells,0);
    assert.equal(unit?.aiEvaluationStatus,"partial");
  }
});

test("authorized external cases require structured CC0 or public-domain rights fields before they can count",()=>{
  const authorization={
    kind:"cc0",sourceId:"cc0-id-literary-source",license:"CC0-1.0",
    licenseProofRef:"fixture:license-proof:cc0-1.0",
    sourceProofRef:"fixture:source-proof:cc0",
    contentSha256:"a".repeat(64),
  };
  const cases=completeTagCases("id").map(item=>({...item,sourceClass:"authorized-external",sourceAuthorization:authorization}));
  assert.throws(()=>createRuntime30AIEvaluationReport(cases.map(item=>({...item,sourceAuthorization:undefined}))),
    /require source identity, license proof, source proof and a SHA-256/);
  assert.throws(()=>createRuntime30AIEvaluationReport(cases.map(item=>({...item,sourceAuthorization:{...authorization,license:"CC-BY-4.0"}}))),
    /exact CC0-1.0 license/);
  const publicDomainCases=completeTagCases("fa").map(item=>({...item,sourceClass:"authorized-external",sourceAuthorization:{
    kind:"public-domain",sourceId:"pd-fa-source",license:"PUBLIC-DOMAIN",publicDomainVerified:true,
    rightsJurisdiction:"United States",licenseProofRef:"fixture:license-proof:public-domain",
    sourceProofRef:"fixture:source-proof:public-domain",contentSha256:"b".repeat(64),
  }}));
  assert.equal(createRuntime30AIEvaluationReport(publicDomainCases).units.find(item=>item.languageTag==="fa")?.eligiblePassingCases,30);
  assert.throws(()=>createRuntime30AIEvaluationReport(publicDomainCases.map(item=>({...item,sourceAuthorization:{
    ...item.sourceAuthorization,publicDomainVerified:false,
  }}))),/explicit verification and a rights jurisdiction/);
  assert.throws(()=>createRuntime30AIEvaluationReport(cases.map(item=>({...item,sourceAuthorization:{
    ...authorization,contentSha256:"not-a-digest",
  }}))),/SHA-256 content digest/);
  const report=createRuntime30AIEvaluationReport(cases);
  const unit=report.units.find(item=>item.languageTag==="id");
  assert.equal(unit?.passedCases,30);
  assert.equal(unit?.eligiblePassingCases,30);
  assert.equal(unit?.coveredCells,30);
  assert.equal(unit?.aiEvaluationStatus,"accepted-internal");
  cases[0]={...cases[0],technicalCiStatus:"pending"};
  const pending=createRuntime30AIEvaluationReport(cases).units.find(item=>item.languageTag==="id");
  assert.equal(pending?.eligiblePassingCases,29);
  assert.equal(pending?.coveredCells,29);
  assert.equal(pending?.aiEvaluationStatus,"partial");
});

test("indexes large evaluation batches by exact locale without inflating covered cells", () => {
  const repeated = Array.from({length: 20_000}, (_, index) => ({
    caseId: "en-load-" + index,
    languageTag: "en",
    dimension: "morphology",
    scenario: "ordinary",
    sourceClass: "ai-original",
    outcome: "pass",
    implementationStatus: "implemented",
    runtimeExecutionStatus: "executed",
    technicalCiStatus: "passed",
    evidenceRefs: ["evaluation-output:en-load-" + index],
    commitSha: "e".repeat(40),
    runtimeVersion: "runtime30-load-test-1",
  }));
  const report = createRuntime30AIEvaluationReport(repeated);
  const english = report.units.find(item => item.languageTag === "en");
  assert.equal(report.caseCount, 20_000);
  assert.equal(english?.cases, 20_000);
  assert.equal(english?.eligiblePassingCases, 0);
  assert.equal(english?.coveredCells, 0);
  assert.equal(english?.aiEvaluationStatus, "partial");
  assert.equal(report.pendingTags, 96);
});

test("AI-authored and project-original cases require independent double-review before linguistic acceptance", () => {
  for (const sourceClass of ["ai-original", "project-original"]) {
    const reviewed = completeTagCases("en").map(item => ({ ...item, sourceClass }));
    const accepted = createRuntime30AIEvaluationReport(reviewed).units.find(item => item.languageTag === "en");
    assert.equal(accepted?.eligiblePassingCases, 30);
    assert.equal(accepted?.coveredCells, 30);
    assert.equal(accepted?.aiEvaluationStatus, "accepted-internal");

    const unreviewed = reviewed.map(item => ({ ...item, humanAnnotation: undefined }));
    const pending = createRuntime30AIEvaluationReport(unreviewed).units.find(item => item.languageTag === "en");
    assert.equal(pending?.passedCases, 30);
    assert.equal(pending?.eligiblePassingCases, 0);
    assert.equal(pending?.coveredCells, 0);
    assert.equal(pending?.aiEvaluationStatus, "partial");
  }
  for (const sourceClass of ["synthetic-contract", "real-unannotated"]) {
    const cases = completeTagCases("es").map(item => ({ ...item, sourceClass, humanAnnotation: undefined }));
    const unit = createRuntime30AIEvaluationReport(cases).units.find(item => item.languageTag === "es");
    assert.equal(unit?.eligiblePassingCases, 0);
    assert.equal(unit?.coveredCells, 0);
    assert.equal(unit?.aiEvaluationStatus, "partial");
  }
  const malformed = completeTagCases("de").map(item => ({
    ...item,
    humanAnnotation: { ...item.humanAnnotation, reviewerIds: ["same-reviewer", "same-reviewer"] },
  }));
  assert.throws(() => createRuntime30AIEvaluationReport(malformed), /two distinct pseudonymous reviewers/);
});ort assert from "node:assert/strict";
import test from "node:test";
import { LANGUAGE_CATALOG } from "../dist/language-catalog.js";
import {
  RUNTIME30_AI_EVALUATION_DIMENSIONS,
  RUNTIME30_AI_EVALUATION_SCENARIOS,
  createRuntime30AIEvaluationReport,
} from "../dist/runtime30-ai-evaluation-ledger.js";

const completeTagCases = (languageTag, prefix = languageTag) =>
  RUNTIME30_AI_EVALUATION_DIMENSIONS.flatMap(dimension =>
    RUNTIME30_AI_EVALUATION_SCENARIOS.map(scenario => ({
      caseId: prefix + ":" + dimension + ":" + scenario,
      languageTag,
      dimension,
      scenario,
      sourceClass: "ai-original",
      humanAnnotation: {
        reviewerIds: ["reviewer-a", "reviewer-b"],
        guidelineVersion: "runtime30-gold-guidelines/1.0",
        adjudicationRef: "gold-adjudication:" + prefix,
        doubleAnnotated: true,
        disagreementsResolved: true,
      },
      outcome: "pass",
      implementationStatus: "implemented",
      runtimeExecutionStatus: "executed",
      technicalCiStatus: "passed",
      evidenceRefs: ["evaluation-output:" + prefix, "criterion:" + dimension + ":" + scenario],
      commitSha: "d".repeat(40),
      runtimeVersion: "runtime30-test-1",
    }))
  );

test("catalogs all 30 base languages and their 97 exact tags without inheriting variant acceptance", () => {
  const report = createRuntime30AIEvaluationReport([]);
  assert.equal(report.cataloguedLanguages, 30);
  assert.equal(report.cataloguedTags, 97);
  assert.equal(report.pendingTags, 97);
  assert.equal(report.evaluatedTags, 0);
  assert.equal(report.acceptedInternalTags, 0);
});

test("accepts one exact locale only after all six dimensions and five scenarios pass", () => {
  const report = createRuntime30AIEvaluationReport(completeTagCases("pt-BR"));
  const variant = report.units.find(item => item.languageTag === "pt-BR");
  const base = report.units.find(item => item.languageTag === "pt");
  assert.equal(variant?.aiEvaluationStatus, "accepted-internal");
  assert.equal(variant?.coveredCells, 30);
  assert.equal(variant?.requiredCells, 30);
  assert.equal(base?.aiEvaluationStatus, "pending");
  assert.equal(report.acceptedInternalTags, 1);
  assert.equal(report.evaluatedTags, 1);
  assert.equal(report.coverageByDimension.length, 6);
  assert.equal(report.coverageByScenario.length, 5);
  assert.deepEqual(report.coverageByDimension[0], {
    cell: "morphology", tagsWithCases: 1, tagsWithEligiblePass: 1,
    tagsWithFailures: 0, requiredTags: 97,
  });
  assert.deepEqual(report.coverageByScenario[0], {
    cell: "ordinary", tagsWithCases: 1, tagsWithEligiblePass: 1,
    tagsWithFailures: 0, requiredTags: 97,
  });
});

test("evaluates base languages and regional variants as independent units across the complete 97-tag catalogue", () => {
  const baseTags=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
  assert.deepEqual(LANGUAGE_CATALOG.map(item=>item.tag),baseTags);
  const cases=baseTags.flatMap(tag=>completeTagCases(tag,"base-"+tag));
  const report=createRuntime30AIEvaluationReport(cases);
  assert.equal(report.cataloguedTags,97);
  assert.equal(report.evaluatedTags,30);
  assert.equal(report.acceptedInternalTags,30);
  assert.equal(report.pendingTags,67);
  for(const tag of baseTags){
    assert.equal(report.units.find(unit=>unit.languageTag===tag)?.aiEvaluationStatus,"accepted-internal",tag);
  }
  for(const unit of report.units.filter(unit=>unit.isVariant)){
    assert.equal(unit.aiEvaluationStatus,"pending",unit.languageTag);
    assert.equal(unit.coveredCells,0,unit.languageTag);
  }
});

test("keeps incomplete, failed and inconclusive evaluations distinct", () => {
  const incomplete = completeTagCases("en").slice(0, 2);
  const partial = createRuntime30AIEvaluationReport(incomplete);
  assert.equal(partial.units.find(item => item.languageTag === "en")?.aiEvaluationStatus, "partial");

  const failed = completeTagCases("es");
  failed[0] = { ...failed[0], outcome: "fail" };
  const failedReport = createRuntime30AIEvaluationReport(failed);
  assert.equal(failedReport.units.find(item => item.languageTag === "es")?.aiEvaluationStatus, "failed");

  const inconclusive = completeTagCases("fr");
  inconclusive[0] = { ...inconclusive[0], outcome: "inconclusive" };
  const inconclusiveReport = createRuntime30AIEvaluationReport(inconclusive);
  assert.equal(inconclusiveReport.units.find(item => item.languageTag === "fr")?.aiEvaluationStatus, "partial");
});

test("aggregate coverage excludes cells with failed outcomes or failed technical gates", () => {
  const cases = completeTagCases("es");
  const syntaxOrdinary = cases.findIndex(item => item.dimension === "syntax" && item.scenario === "ordinary");
  assert.ok(syntaxOrdinary >= 0);
  cases[syntaxOrdinary] = { ...cases[syntaxOrdinary], outcome: "fail" };
  const report = createRuntime30AIEvaluationReport(cases);
  const morphology = report.coverageByDimension.find(item => item.cell === "morphology");
  const syntax = report.coverageByDimension.find(item => item.cell === "syntax");
  const ordinary = report.coverageByScenario.find(item => item.cell === "ordinary");
  assert.equal(morphology?.tagsWithEligiblePass, 1);
  assert.equal(syntax?.tagsWithEligiblePass, 0);
  assert.equal(syntax?.tagsWithFailures, 1);
  assert.equal(ordinary?.tagsWithEligiblePass, 0);
  assert.equal(ordinary?.tagsWithFailures, 1);
});

test("aggregate coverage does not let a passing duplicate hide a failed CI gate in the same cell", () => {
  const cases = completeTagCases("fr");
  const original = cases.find(item => item.dimension === "semantics" && item.scenario === "ambiguous");
  assert.ok(original);
  cases.push({
    ...original,
    caseId: original.caseId + ":ci-regression",
    technicalCiStatus: "failed",
  });
  const report = createRuntime30AIEvaluationReport(cases);
  const semantics = report.coverageByDimension.find(item => item.cell === "semantics");
  const ambiguous = report.coverageByScenario.find(item => item.cell === "ambiguous");
  const unit = report.units.find(item => item.languageTag === "fr");
  assert.equal(semantics?.tagsWithEligiblePass, 0);
  assert.equal(semantics?.tagsWithFailures, 1);
  assert.equal(ambiguous?.tagsWithEligiblePass, 0);
  assert.equal(ambiguous?.tagsWithFailures, 1);
  assert.equal(unit?.aiEvaluationStatus, "failed");
});

test("empty ledger reports zero observed and eligible coverage for all 97 tags", () => {
  const report = createRuntime30AIEvaluationReport([]);
  assert.ok(report.coverageByDimension.every(item =>
    item.tagsWithCases === 0 && item.tagsWithEligiblePass === 0 &&
    item.tagsWithFailures === 0 && item.requiredTags === 97
  ));
  assert.ok(report.coverageByScenario.every(item =>
    item.tagsWithCases === 0 && item.tagsWithEligiblePass === 0 &&
    item.tagsWithFailures === 0 && item.requiredTags === 97
  ));
});

test("rejects unregistered variants, duplicate case IDs and missing evidence references", () => {
  const one = completeTagCases("en")[0];
  assert.ok(one);
  assert.throws(() => createRuntime30AIEvaluationReport([{ ...one, languageTag: "en-ZZ" }]), /exact catalogued tag/);
  assert.throws(() => createRuntime30AIEvaluationReport([one, one]), /unique/);
  assert.throws(() => createRuntime30AIEvaluationReport([{ ...one, evidenceRefs: [] }]), /evidence reference/);
});


test("never accepts an evaluation matrix with a failed technical CI gate",()=>{
  const cases=completeTagCases("de");
  cases[0]={...cases[0],technicalCiStatus:"failed"};
  const report=createRuntime30AIEvaluationReport(cases);
  assert.equal(report.units.find(item=>item.languageTag==="de")?.technicalCiStatus,"failed");
  assert.equal(report.units.find(item=>item.languageTag==="de")?.aiEvaluationStatus,"failed");
});


test("synthetic contract fixtures and unannotated real text never establish linguistic acceptance",()=>{
  for(const sourceClass of ["synthetic-contract","real-unannotated"]){
    const cases=completeTagCases("ta").map(item=>({...item,sourceClass}));
    const report=createRuntime30AIEvaluationReport(cases);
    const unit=report.units.find(item=>item.languageTag==="ta");
    assert.equal(unit?.cases,30);
    assert.equal(unit?.passedCases,30);
    assert.equal(unit?.eligiblePassingCases,0);
    assert.equal(unit?.coveredCells,0);
    assert.equal(unit?.aiEvaluationStatus,"partial");
  }
});

test("authorized external cases require structured CC0 or public-domain rights fields before they can count",()=>{
  const authorization={
    kind:"cc0",sourceId:"cc0-id-literary-source",license:"CC0-1.0",
    licenseProofRef:"fixture:license-proof:cc0-1.0",
    sourceProofRef:"fixture:source-proof:cc0",
    contentSha256:"a".repeat(64),
  };
  const cases=completeTagCases("id").map(item=>({...item,sourceClass:"authorized-external",sourceAuthorization:authorization}));
  assert.throws(()=>createRuntime30AIEvaluationReport(cases.map(item=>({...item,sourceAuthorization:undefined}))),
    /require source identity, license proof, source proof and a SHA-256/);
  assert.throws(()=>createRuntime30AIEvaluationReport(cases.map(item=>({...item,sourceAuthorization:{...authorization,license:"CC-BY-4.0"}}))),
    /exact CC0-1.0 license/);
  const publicDomainCases=completeTagCases("fa").map(item=>({...item,sourceClass:"authorized-external",sourceAuthorization:{
    kind:"public-domain",sourceId:"pd-fa-source",license:"PUBLIC-DOMAIN",publicDomainVerified:true,
    rightsJurisdiction:"United States",licenseProofRef:"fixture:license-proof:public-domain",
    sourceProofRef:"fixture:source-proof:public-domain",contentSha256:"b".repeat(64),
  }}));
  assert.equal(createRuntime30AIEvaluationReport(publicDomainCases).units.find(item=>item.languageTag==="fa")?.eligiblePassingCases,30);
  assert.throws(()=>createRuntime30AIEvaluationReport(publicDomainCases.map(item=>({...item,sourceAuthorization:{
    ...item.sourceAuthorization,publicDomainVerified:false,
  }}))),/explicit verification and a rights jurisdiction/);
  assert.throws(()=>createRuntime30AIEvaluationReport(cases.map(item=>({...item,sourceAuthorization:{
    ...authorization,contentSha256:"not-a-digest",
  }}))),/SHA-256 content digest/);
  const report=createRuntime30AIEvaluationReport(cases);
  const unit=report.units.find(item=>item.languageTag==="id");
  assert.equal(unit?.passedCases,30);
  assert.equal(unit?.eligiblePassingCases,30);
  assert.equal(unit?.coveredCells,30);
  assert.equal(unit?.aiEvaluationStatus,"accepted-internal");
  cases[0]={...cases[0],technicalCiStatus:"pending"};
  const pending=createRuntime30AIEvaluationReport(cases).units.find(item=>item.languageTag==="id");
  assert.equal(pending?.eligiblePassingCases,29);
  assert.equal(pending?.coveredCells,29);
  assert.equal(pending?.aiEvaluationStatus,"partial");
});

test("indexes large evaluation batches by exact locale without inflating covered cells", () => {
  const repeated = Array.from({length: 20_000}, (_, index) => ({
    caseId: "en-load-" + index,
    languageTag: "en",
    dimension: "morphology",
    scenario: "ordinary",
    sourceClass: "ai-original",
    outcome: "pass",
    implementationStatus: "implemented",
    runtimeExecutionStatus: "executed",
    technicalCiStatus: "passed",
    evidenceRefs: ["evaluation-output:en-load-" + index],
    commitSha: "e".repeat(40),
    runtimeVersion: "runtime30-load-test-1",
  }));
  const report = createRuntime30AIEvaluationReport(repeated);
  const english = report.units.find(item => item.languageTag === "en");
  assert.equal(report.caseCount, 20_000);
  assert.equal(english?.cases, 20_000);
  assert.equal(english?.eligiblePassingCases, 0);
  assert.equal(english?.coveredCells, 0);
  assert.equal(english?.aiEvaluationStatus, "partial");
  assert.equal(report.pendingTags, 96);
});

test("AI-authored and project-original evaluation can be accepted internally without external human reviewers", () => {
  for (const sourceClass of ["ai-original", "project-original"]) {
    const cases = completeTagCases("en").map(item => ({ ...item, sourceClass, humanAnnotation: undefined }));
    const unit = createRuntime30AIEvaluationReport(cases).units.find(item => item.languageTag === "en");
    assert.equal(unit?.passedCases, 30);
    assert.equal(unit?.eligiblePassingCases, 30);
    assert.equal(unit?.coveredCells, 30);
    assert.equal(unit?.aiEvaluationStatus, "accepted-internal");
  }
  for (const sourceClass of ["synthetic-contract", "real-unannotated"]) {
    const cases = completeTagCases("es").map(item => ({ ...item, sourceClass, humanAnnotation: undefined }));
    const unit = createRuntime30AIEvaluationReport(cases).units.find(item => item.languageTag === "es");
    assert.equal(unit?.eligiblePassingCases, 0);
    assert.equal(unit?.coveredCells, 0);
    assert.equal(unit?.aiEvaluationStatus, "partial");
  }
  const malformed = completeTagCases("de").map(item => ({
    ...item,
    humanAnnotation: { ...item.humanAnnotation, reviewerIds: ["same-reviewer", "same-reviewer"] },
  }));
  assert.throws(() => createRuntime30AIEvaluationReport(malformed), /two distinct pseudonymous reviewers/);
});
