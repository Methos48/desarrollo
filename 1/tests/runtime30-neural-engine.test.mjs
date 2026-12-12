import assert from "node:assert/strict";
import test from "node:test";
import { LANGUAGE_CATALOG } from "../dist/language-catalog.js";
import {
  Runtime30NeuralEngine,
  resolveRuntime30NeuralOutputTokenIndices,
  allocateRuntime30VocabularyQuotas,
  evaluateRuntime30NeuralModel,
  evaluateRuntime30NeuralVocabularyCoverage,
  parseRuntime30NeuralCheckpoint,
  predictRuntime30NextCodePoint,
  serializeRuntime30NeuralCheckpoint,
  trainRuntime30NeuralModel,
} from "../dist/runtime30-neural-engine.js";

const allowlist = new Set(["source-en", "source-es"]);

test("constrains neural output letters by the exact language's catalogued scripts",()=>{
  const vocabulary=[...new Set([..."abc العربية中文かなカナ한", "!", "7", "�"]), "<unk>"];
  const arabic=resolveRuntime30NeuralOutputTokenIndices(vocabulary,"ar").map(index=>vocabulary[index]);
  const japanese=resolveRuntime30NeuralOutputTokenIndices(vocabulary,"ja").map(index=>vocabulary[index]);
  const korean=resolveRuntime30NeuralOutputTokenIndices(vocabulary,"ko").map(index=>vocabulary[index]);
  assert.ok(arabic.includes("ع"));
  assert.ok(!arabic.includes("a"));
  assert.ok(arabic.includes("!"));
  assert.ok(arabic.includes(" "));
  assert.ok(arabic.includes("7"));
  assert.ok(arabic.includes("<unk>"));
  assert.ok(japanese.includes("中"));
  assert.ok(japanese.includes("か"));
  assert.ok(japanese.includes("カ"));
  assert.ok(!japanese.includes("a"));
  assert.ok(korean.includes("한"));
  assert.ok(korean.includes("中"));
  assert.ok(!korean.includes("a"));
  assert.throws(()=>resolveRuntime30NeuralOutputTokenIndices(vocabulary,"xx"),/exact catalogued language tag/);
});

test("training does not treat out-of-script letters as valid output classes",()=>{
  const document={sourceId:"source-ar-script-mask",languageTag:"ar",text:"العربية basic"};
  const trainingOptions={
    authorizedSourceIds:new Set([document.sourceId]),
    manifestSha256:"f".repeat(64),
    seed:30121226,
    embeddingSize:8,
    maxVocabulary:64
  };
  const baseline=trainRuntime30NeuralModel([document],{
    ...trainingOptions,epochs:0,initializationOnly:true
  });
  const latinToken=baseline.vocabulary.indexOf("a");
  assert.ok(latinToken>=0,"fixture must include a Latin character in the global input vocabulary");
  const trained=trainRuntime30NeuralModel([document],{
    ...trainingOptions,epochs:1,initialCheckpoint:baseline,
    incrementalUpdateScope:"all-parameters",
    allowAuthorizedReplayForFullParameterTraining:true
  });
  const offset=latinToken*baseline.embeddingSize;
  assert.deepEqual(
    trained.outputWeights.slice(offset,offset+baseline.embeddingSize),
    baseline.outputWeights.slice(offset,offset+baseline.embeddingSize),
    "a Latin output row must not receive an Arabic negative-class update"
  );
  assert.equal(trained.outputBias[latinToken],baseline.outputBias[latinToken]);
  assert.ok(trained.training.parameterUpdateSummary.changedParameterCount>0);

  const allowedPredictionTokens=new Set(resolveRuntime30NeuralOutputTokenIndices(trained.vocabulary,"ar")
    .map(index=>trained.vocabulary[index]==="<unk>"?"�":trained.vocabulary[index]??"�"));
  const knownForeignContext=predictRuntime30NextCodePoint(trained,"العربية basic",32,"ar");
  const unseenForeignContext=predictRuntime30NextCodePoint(trained,"العربية qqqqq",32,"ar");
  assert.ok(knownForeignContext.every(item=>allowedPredictionTokens.has(item.codePoint)));
  assert.deepEqual(knownForeignContext,unseenForeignContext,
    "out-of-script context letters must use the same unknown-token path as training");

  const holdoutA=[{sourceId:"holdout-ar-known-foreign",languageTag:"ar",text:"العربية basic"}];
  const holdoutB=[{sourceId:"holdout-ar-unseen-foreign",languageTag:"ar",text:"العربية qqqqq"}];
  const beforeA=evaluateRuntime30NeuralModel(trained,holdoutA,{
    authorizedEvaluationSourceIds:new Set(holdoutA.map(item=>item.sourceId)),requireDisjointSources:true
  });
  const beforeB=evaluateRuntime30NeuralModel(trained,holdoutB,{
    authorizedEvaluationSourceIds:new Set(holdoutB.map(item=>item.sourceId)),requireDisjointSources:true
  });
  assert.equal(beforeA.meanNegativeLogLikelihood,beforeB.meanNegativeLogLikelihood,
    "holdout context must apply the same script mask as training and live inference");
  assert.equal(beforeA.nextCodePointTop1Accuracy,beforeB.nextCodePointTop1Accuracy);
});
const docs = [
  { sourceId: "source-en", languageTag: "en", text: "the cat sat on the mat. the cat ran." },
  { sourceId: "source-es", languageTag: "es", text: "el gato duerme. el gato corre." },
];
const options = {
  authorizedSourceIds: allowlist,
  manifestSha256: "a".repeat(64),
  seed: 7,
  epochs: 3,
  embeddingSize: 8,
  maxVocabulary: 64,
};


test("allocates neural vocabulary proportionally to distinct script inventory and redistributes saturated slots", () => {
  const quotas = allocateRuntime30VocabularyQuotas(new Map([
    ["en", 26], ["es", 30], ["zh", 2400], ["ja", 1800], ["ta", 180],
  ]), 120);
  assert.equal([...quotas.values()].reduce((sum, value) => sum + value, 0), 120);
  assert.ok([...quotas].every(([tag, quota]) => quota >= 1 &&
    quota <= new Map([["en", 26], ["es", 30], ["zh", 2400], ["ja", 1800], ["ta", 180]]).get(tag)));
  assert.ok(quotas.get("zh") > quotas.get("en"));
  assert.ok(quotas.get("ja") > quotas.get("es"));
  assert.equal(allocateRuntime30VocabularyQuotas(new Map([["en", 26], ["es", 30]]), 100).get("en"), 26);
  assert.equal(allocateRuntime30VocabularyQuotas(new Map([["en", 26], ["es", 30]]), 100).get("es"), 30);
  assert.throws(() => allocateRuntime30VocabularyQuotas(new Map([["en", 26], ["zh", 2400]]), 1),
    /at least one code point for every non-empty language/);
  assert.throws(() => allocateRuntime30VocabularyQuotas(new Map([["en", -1]]), 8),
    /non-negative integer counts/);
});

test("supports the expanded 8192-codepoint multilingual vocabulary budget and rejects overflow", () => {
  const expanded = trainRuntime30NeuralModel(docs, { ...options, epochs: 1, maxVocabulary: 8192 });
  assert.ok(expanded.vocabulary.length <= 8192);
  assert.throws(() => trainRuntime30NeuralModel(docs, {
    ...options, epochs: 1, maxVocabulary: 8193,
  }), /between 8 and 8192/);
});

test("uses deterministic importance-corrected sampled softmax for large vocabularies and exact full-vocabulary holdouts", () => {
  const sampledDocuments = docs.map(document=>({...document,text:document.text+" qvxyz"}));
  const sampledOptions = {...options, epochs:2, maxVocabulary:128, negativeSamples:16};
  const first = trainRuntime30NeuralModel(sampledDocuments, sampledOptions);
  const repeated = trainRuntime30NeuralModel(sampledDocuments, sampledOptions);
  assert.deepEqual(first, repeated, "seeded negative candidates must reproduce identical checkpoints");
  assert.ok(first.vocabulary.length > 17, "fixture must exercise the sampled objective");
  assert.deepEqual(first.training.objectiveByEpoch, [
    "importance-corrected-sampled-softmax",
    "importance-corrected-sampled-softmax",
  ]);
  assert.equal(first.training.negativeSamplesPerExample, 16);
  assert.equal(first.training.outputCandidatesPerExample, 17);
  assert.ok(first.training.outputCandidatesPerExample < first.vocabulary.length);

  const exact = trainRuntime30NeuralModel(sampledDocuments, {...sampledOptions, negativeSamples:4096});
  assert.deepEqual(exact.training.objectiveByEpoch, ["exact-softmax","exact-softmax"]);
  assert.equal(exact.training.negativeSamplesPerExample, exact.vocabulary.length-1);
  assert.equal(exact.training.outputCandidatesPerExample, exact.vocabulary.length);

  const holdout = [
    {sourceId:"independent-holdout-en",languageTag:"en",text:"the cat sleeps outside"},
    {sourceId:"independent-holdout-es",languageTag:"es",text:"el gato duerme afuera"},
  ];
  const evaluation = evaluateRuntime30NeuralModel(first, holdout, {
    authorizedEvaluationSourceIds:new Set(holdout.map(document=>document.sourceId)),
    requireDisjointSources:true,
  });
  assert.equal(evaluation.holdoutScope,"independent-sources");
  assert.equal(evaluation.languagesEvaluated,2);
  assert.ok(Number.isFinite(evaluation.meanNegativeLogLikelihood),
    "holdout must use exact full-vocabulary softmax, not the sampled training objective");
  assert.throws(()=>trainRuntime30NeuralModel(docs,{...sampledOptions,negativeSamples:0}),
    /negativeSamples must be an integer between 1 and 4096/);
});


test("trains on approved documents and evaluates a disjoint holdout across all 30 base languages", () => {
  const trainingDocuments = LANGUAGE_CATALOG.map((language, index) => ({
    sourceId: "approved-training-" + language.tag,
    languageTag: language.tag,
    text: [
      "RUNTIME-30 training sample " + index,
      "Unicode script and language-specific characters: " + language.tag,
      "A second sentence provides a distinct local context."
    ].join(". "),
  }));
  const holdoutDocuments = LANGUAGE_CATALOG.map((language, index) => ({
    sourceId: "approved-holdout-" + language.tag,
    languageTag: language.tag,
    text: [
      "Independent evaluation passage " + index,
      "A different sentence tests generalization for " + language.tag,
      "This held-out material was not supplied to gradient updates."
    ].join(". "),
  }));
  const checkpoint = trainRuntime30NeuralModel(trainingDocuments, {
    authorizedSourceIds: new Set(trainingDocuments.map(document => document.sourceId)),
    manifestSha256: "c".repeat(64),
    seed: 30120626,
    epochs: 1,
    embeddingSize: 4,
    maxVocabulary: 128,
  });
  assert.equal(checkpoint.languageTags.length, 30);
  assert.deepEqual(checkpoint.languageTags, LANGUAGE_CATALOG.map(language => language.tag).sort());
  assert.equal(checkpoint.sourceIds.length, 30);
  assert.ok(checkpoint.training.examples > 0);
  const report = evaluateRuntime30NeuralModel(checkpoint, holdoutDocuments, {
    authorizedEvaluationSourceIds: new Set(holdoutDocuments.map(document => document.sourceId)),
    requireDisjointSources: true,
  });
  assert.equal(report.languagesEvaluated, 30);
  assert.deepEqual(report.missingLanguages, []);
  assert.equal(report.completeLanguageCoverage, true);
  assert.equal(report.outputConstraint,"catalogued-language-script-letters-plus-shared-nonletters");
  assert.equal(report.perLanguage.length, 30);
  assert.ok(report.perLanguage.every(row => row.examples > 0));
  assert.equal(holdoutDocuments.some(document => checkpoint.sourceIds.includes(document.sourceId)), false);
});

test("builds a verifiable zero-step baseline before full-corpus SGD and compares it on disjoint whole-work holdouts",()=>{
 const trainingDocuments=LANGUAGE_CATALOG.map((language,index)=>({
  sourceId:"zero-step-training-"+language.tag,
  languageTag:language.tag,
  text:"Training-only language sample "+index+" with repeated sequence abcdefghijklmnop. "+language.tag+" context."
 }));
 const holdoutDocuments=LANGUAGE_CATALOG.map((language,index)=>({
  sourceId:"zero-step-holdout-"+language.tag,
  languageTag:language.tag,
  text:"Independent whole-work holdout "+index+" checks a separate sequence qrstuvwxyz. "+language.tag+" evaluation."
 }));
 const trainingOptions={
  authorizedSourceIds:new Set(trainingDocuments.map(document=>document.sourceId)),
  manifestSha256:"d".repeat(64),
  seed:30120626,
  embeddingSize:8,
  maxVocabulary:128
 };
 const baseline=trainRuntime30NeuralModel(trainingDocuments,{
  ...trainingOptions,epochs:0,initializationOnly:true
 });
 assert.equal(baseline.epochs,0);
 assert.equal(baseline.training.examples,0);
 assert.equal(baseline.training.initializedOnly,true);
 assert.deepEqual(baseline.training.lossByEpoch,[]);
 assert.equal(baseline.training.parameterUpdateSummary.changedParameterCount,0);
 assert.equal(baseline.sourceIds.length,30);
 assert.equal(holdoutDocuments.some(document=>baseline.sourceIds.includes(document.sourceId)),false);
 const candidate=trainRuntime30NeuralModel(trainingDocuments,{
  ...trainingOptions,
  epochs:1,
  initialCheckpoint:baseline,
  incrementalUpdateScope:"all-parameters",
  allowAuthorizedReplayForFullParameterTraining:true
 });
 assert.equal(candidate.training.initializedOnly,undefined,
  "the trained checkpoint must not retain the initialization-only marker");
 assert.equal(candidate.epochs,1);
 assert.ok(candidate.training.examples>0,
  "the first SGD pass must count replayed initialization-baseline sources exactly once");
 assert.ok(candidate.training.parameterUpdateSummary.changedParameterCount>0);
 assert.deepEqual(candidate.sourceIds,baseline.sourceIds);
 const evaluationOptions={
  authorizedEvaluationSourceIds:new Set(holdoutDocuments.map(document=>document.sourceId)),
  requireDisjointSources:true
 };
 const before=evaluateRuntime30NeuralModel(baseline,holdoutDocuments,evaluationOptions);
 const after=evaluateRuntime30NeuralModel(candidate,holdoutDocuments,evaluationOptions);
 assert.equal(before.holdoutScope,"independent-sources");
 assert.equal(after.holdoutScope,"independent-sources");
 assert.equal(before.trainingSourceOverlapCount,0);
 assert.equal(after.trainingSourceOverlapCount,0);
 assert.equal(before.languagesEvaluated,30);
 assert.equal(after.languagesEvaluated,30);
 assert.equal(before.completeLanguageCoverage,true);
 assert.equal(after.completeLanguageCoverage,true);
 assert.equal(before.perLanguage.length,30);
 assert.equal(after.perLanguage.length,30);
 assert.ok(before.perLanguage.every(row=>Number.isFinite(row.meanNegativeLogLikelihood)));
 assert.ok(after.perLanguage.every(row=>Number.isFinite(row.meanNegativeLogLikelihood)));
 assert.throws(()=>trainRuntime30NeuralModel(trainingDocuments,{
  ...trainingOptions,epochs:1,initializationOnly:true
 }),/exactly zero epochs/);
 assert.throws(()=>trainRuntime30NeuralModel(trainingDocuments,{
  ...trainingOptions,epochs:0
 }),/epochs must be between 1 and 20/);
});

test("permits explicit exact-source replay only for frozen-shared-tensor language-adapter calibration",()=>{
 const baseline=trainRuntime30NeuralModel(docs,options);
 assert.throws(()=>trainRuntime30NeuralModel(docs,{
  ...options,epochs:1,initialCheckpoint:baseline,incrementalUpdateScope:"language-adapters-only"
 }),/cannot replay a source already recorded/);
 assert.throws(()=>trainRuntime30NeuralModel(docs,{
  ...options,epochs:1,initialCheckpoint:baseline,incrementalUpdateScope:"all-parameters",
  allowAuthorizedReplayForAdapterCalibration:true
 }),/only permitted for adapter-only calibration/);
 const calibrated=trainRuntime30NeuralModel(docs,{
  ...options,epochs:1,initialCheckpoint:baseline,incrementalUpdateScope:"language-adapters-only",
  allowAuthorizedReplayForAdapterCalibration:true
 });
 assert.deepEqual(calibrated.sourceIds,baseline.sourceIds,"replay must not duplicate source provenance");
 assert.equal(calibrated.training.examples,baseline.training.examples,
   "replaying already recorded sources must not inflate the unique-example ledger");
 assert.deepEqual(calibrated.embeddings,baseline.embeddings);
 assert.deepEqual(calibrated.positionEmbeddings,baseline.positionEmbeddings);
 assert.deepEqual(calibrated.outputWeights,baseline.outputWeights);
 assert.deepEqual(calibrated.outputBias,baseline.outputBias);
 assert.equal(calibrated.epochs,baseline.epochs+1);
 const mixed=trainRuntime30NeuralModel([
  ...docs,
  {sourceId:"source-new",languageTag:"en",text:"new approved work"}
 ],{
  ...options,authorizedSourceIds:new Set([...allowlist,"source-new"]),epochs:1,
  initialCheckpoint:baseline,incrementalUpdateScope:"language-adapters-only",
  allowAuthorizedReplayForAdapterCalibration:true
 });
 assert.ok(mixed.sourceIds.includes("source-new"));
 assert.ok(docs.every(document=>mixed.sourceIds.includes(document.sourceId)));
 assert.deepEqual(mixed.embeddings,baseline.embeddings);
 assert.deepEqual(mixed.positionEmbeddings,baseline.positionEmbeddings);
 assert.deepEqual(mixed.outputWeights,baseline.outputWeights);
 assert.deepEqual(mixed.outputBias,baseline.outputBias);
  assert.equal(mixed.training.examples,baseline.training.examples+Array.from("new approved work").length-1,
   "a mixed replay counts only examples from newly introduced source IDs");
});

test("permits exact full-parameter source replay for epoch selection without duplicating the training ledger",()=>{
 const baseline=trainRuntime30NeuralModel(docs,{...options,epochs:1});
 const continued=trainRuntime30NeuralModel(docs,{
  ...options,epochs:1,initialCheckpoint:baseline,
  incrementalUpdateScope:"all-parameters",
  allowAuthorizedReplayForFullParameterTraining:true
 });
 assert.deepEqual(continued.sourceIds,baseline.sourceIds);
 assert.equal(continued.training.examples,baseline.training.examples,
  "replaying one epoch over the exact same source set must not inflate unique examples");
 assert.equal(continued.epochs,baseline.epochs+1);
 assert.equal(continued.training.lossByEpoch.length,baseline.training.lossByEpoch.length+1);
 assert.notDeepEqual(continued.embeddings,baseline.embeddings);
 assert.notDeepEqual(continued.outputWeights,baseline.outputWeights);
 assert.throws(()=>trainRuntime30NeuralModel(docs,{
  ...options,epochs:1,initialCheckpoint:baseline,
  incrementalUpdateScope:"language-adapters-only",
  allowAuthorizedReplayForFullParameterTraining:true
 }),/exact complete source set and manifest/u);
 assert.throws(()=>trainRuntime30NeuralModel([
  ...docs,{sourceId:"source-new",languageTag:"en",text:"a separate approved source"}
 ],{
  ...options,epochs:1,initialCheckpoint:baseline,
  authorizedSourceIds:new Set([...allowlist,"source-new"]),
  incrementalUpdateScope:"all-parameters",
  allowAuthorizedReplayForFullParameterTraining:true
 }),/exact complete source set and manifest/u);
 assert.throws(()=>trainRuntime30NeuralModel(docs,{
  ...options,epochs:1,initialCheckpoint:baseline,
  manifestSha256:"b".repeat(64),
  incrementalUpdateScope:"all-parameters",
  allowAuthorizedReplayForFullParameterTraining:true
 }),/exact complete source set and manifest/u);
});


test("compares checkpoints with different output vocabularies on the exact same shared character inventory",()=>{
  const baseline=trainRuntime30NeuralModel(docs,{...options,epochs:1,maxVocabulary:16});
  const candidate=trainRuntime30NeuralModel(docs,{...options,epochs:1,maxVocabulary:64});
  assert.notEqual(baseline.vocabulary.length,candidate.vocabulary.length,
    "fixture must have different model output vocabularies");
  const candidateTokens=new Set(candidate.vocabulary);
  const shared=baseline.vocabulary.filter(token=>token!=="<unk>"&&candidateTokens.has(token)).sort();
  shared.push("<unk>");
  const holdout=[
    {sourceId:"shared-holdout-en",languageTag:"en",text:"the cat sleeps 🧠"},
    {sourceId:"shared-holdout-es",languageTag:"es",text:"el gato duerme 🧠"},
  ];
  const evaluationSourceIds=new Set(holdout.map(item=>item.sourceId));
  const before=evaluateRuntime30NeuralModel(baseline,holdout,{
    authorizedEvaluationSourceIds:evaluationSourceIds,requireDisjointSources:true,
    comparisonVocabulary:shared
  });
  const after=evaluateRuntime30NeuralModel(candidate,holdout,{
    authorizedEvaluationSourceIds:evaluationSourceIds,requireDisjointSources:true,
    comparisonVocabulary:shared
  });
  assert.equal(before.evaluationTask,"shared-vocabulary-intersection");
  assert.equal(after.evaluationTask,"shared-vocabulary-intersection");
  assert.equal(before.evaluationVocabularySize,shared.length);
  assert.equal(after.evaluationVocabularySize,shared.length);
  assert.equal(before.examples,after.examples,
    "both models must be scored on the same target positions");
  assert.equal(before.excludedTargetExamples,after.excludedTargetExamples);
  assert.ok(before.excludedTargetExamples>0,
    "characters outside the shared inventory must be reported rather than mapped to model-specific unknown classes");
  assert.equal(before.perLanguage.length,after.perLanguage.length);
  assert.ok(before.perLanguage.every((row,index)=>row.examples===after.perLanguage[index]?.examples));
  assert.throws(()=>evaluateRuntime30NeuralModel(baseline,holdout,{
    authorizedEvaluationSourceIds:evaluationSourceIds,requireDisjointSources:true,
    comparisonVocabulary:["not-in-vocabulary","<unk>"]
  }),/checkpoint-supported code-point inventory/);
});

test("trains a deterministic own neural checkpoint and lowers its training loss", () => {
  const first = trainRuntime30NeuralModel(docs, options);
  const second = trainRuntime30NeuralModel(docs, options);
  assert.deepEqual(first, second);
  assert.equal(first.schema, "runtime30-position-gated-char-context-v5");
  assert.equal(first.contextWindowSize, 8);
  assert.equal(first.languageEmbeddings.length, first.languageTags.length * first.embeddingSize);
  assert.equal(first.positionEmbeddings.length, first.contextWindowSize * first.embeddingSize);
  assert.ok(first.positionEmbeddings.every(Number.isFinite));
  assert.ok(first.training.examples > 0);
  assert.ok(first.training.finalLoss < first.training.lossByEpoch[0]);
  assert.deepEqual(first.languageTags, ["en", "es"]);
});


test("continues neural SGD from a compatible checkpoint and accumulates its training ledger",()=>{
  const first=trainRuntime30NeuralModel(docs,options);
  const nextDocuments=docs.map(document=>({...document,sourceId:document.sourceId+"-next"}));
  const continued=trainRuntime30NeuralModel(nextDocuments,{
    ...options,
    authorizedSourceIds:new Set([...allowlist,"source-en-next","source-es-next"]),
    manifestSha256:"b".repeat(64),
    initialCheckpoint:first,
    epochs:1,
  });
  assert.equal(continued.epochs,first.epochs+1);
  assert.equal(continued.training.examples,first.training.examples*2);
  assert.equal(continued.training.lossByEpoch.length,first.training.lossByEpoch.length+1);
  assert.equal(continued.training.objectiveByEpoch?.length,continued.epochs);
  assert.deepEqual(continued.training.objectiveByEpoch,[...first.training.objectiveByEpoch,"exact-softmax"]);
  assert.deepEqual(continued.sourceIds,["source-en","source-en-next","source-es","source-es-next"]);
  assert.equal(continued.manifestSha256,"b".repeat(64));
  assert.notDeepEqual(continued.embeddings,first.embeddings);
});

test("reports the exact checkpoint field when a resumed update passes a decayed rate instead of the stored base rate",()=>{
  const first=trainRuntime30NeuralModel(docs,options);
  assert.throws(()=>trainRuntime30NeuralModel(docs.map(document=>({...document,sourceId:document.sourceId+"-replay"})),{
    ...options,
    authorizedSourceIds:new Set([...allowlist,"source-en-replay","source-es-replay"]),
    initialCheckpoint:first,
    learningRate:first.learningRate/(1+Math.min(first.epochs,12)),
    epochs:1,
  }),error=>{
    assert.equal(error.code,"NEURAL_CHECKPOINT_INCOMPATIBLE");
    assert.match(error.message,/mismatched fields: learning rate/u);
    assert.deepEqual(error.incompatibilityFields,["learning rate"]);
    return true;
  });
});

test("isolates incremental learning to new language adapters and preserves shared multilingual weights",()=>{
  const first=trainRuntime30NeuralModel(docs,options);
  const continued=trainRuntime30NeuralModel([
    {sourceId:"source-en-next",languageTag:"en",text:"the language-specific adapter learns another English sequence."}
  ],{
    ...options,
    authorizedSourceIds:new Set([...allowlist,"source-en-next"]),
    manifestSha256:"d".repeat(64),
    initialCheckpoint:first,
    epochs:1,
    incrementalUpdateScope:"language-adapters-only",
  });
  assert.deepEqual(continued.embeddings,first.embeddings,"token embeddings must remain fixed");
  assert.deepEqual(continued.positionEmbeddings,first.positionEmbeddings,"relative position weights must remain fixed");
  assert.deepEqual(continued.outputWeights,first.outputWeights,"shared output weights must remain fixed");
  assert.deepEqual(continued.outputBias,first.outputBias,"shared output biases must remain fixed");
  const enOffset=first.languageTags.indexOf("en")*first.embeddingSize;
  const esOffset=first.languageTags.indexOf("es")*first.embeddingSize;
  assert.notDeepEqual(
    continued.languageEmbeddings.slice(enOffset,enOffset+first.embeddingSize),
    first.languageEmbeddings.slice(enOffset,enOffset+first.embeddingSize),
    "the adapter for the language with new data must learn"
  );
  assert.deepEqual(
    continued.languageEmbeddings.slice(esOffset,esOffset+first.embeddingSize),
    first.languageEmbeddings.slice(esOffset,esOffset+first.embeddingSize),
    "languages without new source data must be unaffected"
  );
  assert.equal(continued.training.examples,first.training.examples+Array.from("the language-specific adapter learns another English sequence.").length-1);
});

test("scales only the adapter learning rate while preserving frozen multilingual tensors",()=>{
  const first=trainRuntime30NeuralModel(docs,options);
  const nextDocuments=[
    {sourceId:"source-en-next",languageTag:"en",text:"the language-specific adapter learns another English sequence."}
  ];
  const updateOptions={
    ...options,
    authorizedSourceIds:new Set([...allowlist,"source-en-next"]),
    initialCheckpoint:first,
    epochs:1,
    incrementalUpdateScope:"language-adapters-only",
  };
  const fullStep=trainRuntime30NeuralModel(nextDocuments,updateOptions);
  const conservativeStep=trainRuntime30NeuralModel(nextDocuments,{
    ...updateOptions,
    adapterLearningRateScale:0.5,
  });
  assert.equal(conservativeStep.learningRate,first.learningRate,"the stored checkpoint base rate remains compatible");
  assert.equal(conservativeStep.epochs,first.epochs+1);
  assert.deepEqual(conservativeStep.embeddings,first.embeddings);
  assert.deepEqual(conservativeStep.positionEmbeddings,first.positionEmbeddings);
  assert.deepEqual(conservativeStep.outputWeights,first.outputWeights);
  assert.deepEqual(conservativeStep.outputBias,first.outputBias);
  const enOffset=first.languageTags.indexOf("en")*first.embeddingSize;
  const esOffset=first.languageTags.indexOf("es")*first.embeddingSize;
  const baseEnglish=first.languageEmbeddings.slice(enOffset,enOffset+first.embeddingSize);
  const fullEnglish=fullStep.languageEmbeddings.slice(enOffset,enOffset+first.embeddingSize);
  const conservativeEnglish=conservativeStep.languageEmbeddings.slice(enOffset,enOffset+first.embeddingSize);
  assert.notDeepEqual(fullEnglish,baseEnglish,"the normal adapter step must learn");
  assert.notDeepEqual(conservativeEnglish,baseEnglish,"the reduced adapter step must still learn");
  assert.notDeepEqual(conservativeEnglish,fullEnglish,"the explicit scale must change adapter update magnitude");
  assert.deepEqual(
    conservativeStep.languageEmbeddings.slice(esOffset,esOffset+first.embeddingSize),
    first.languageEmbeddings.slice(esOffset,esOffset+first.embeddingSize),
    "the untouched language adapter must remain unchanged"
  );
  assert.throws(()=>trainRuntime30NeuralModel(nextDocuments,{
    ...updateOptions,adapterLearningRateScale:0
  }),/adapterLearningRateScale must be in/);
  assert.throws(()=>trainRuntime30NeuralModel(nextDocuments,{
    ...updateOptions,incrementalUpdateScope:"all-parameters",adapterLearningRateScale:0.5
  }),/can only scale language-adapters-only updates/);
});

test("rejects adapter-only incremental mode without a checkpoint or an unknown update scope",()=>{
  assert.throws(()=>trainRuntime30NeuralModel(docs,{
    ...options,incrementalUpdateScope:"language-adapters-only"
  }),/require an initial checkpoint/);
  const first=trainRuntime30NeuralModel(docs,options);
  assert.throws(()=>trainRuntime30NeuralModel([
    {sourceId:"source-en-next",languageTag:"en",text:"new sequence"}
  ],{
    ...options,
    authorizedSourceIds:new Set([...allowlist,"source-en-next"]),
    initialCheckpoint:first,
    incrementalUpdateScope:"unknown-mode",
  }),/incrementalUpdateScope must be/);
});

test("keeps the learned vocabulary stable and maps new code points to unknown during continuation",()=>{
  const first=trainRuntime30NeuralModel(docs,options);
  const continued=trainRuntime30NeuralModel([
    {sourceId:"source-en-next",languageTag:"en",text:"a completely novel glyph ΩЖ"},
    {sourceId:"source-es-next",languageTag:"es",text:"un glifo completamente nuevo ΩЖ"},
  ],{
    ...options,
    authorizedSourceIds:new Set([...allowlist,"source-en-next","source-es-next"]),
    initialCheckpoint:first,
    epochs:1,
  });
  assert.deepEqual(continued.vocabulary,first.vocabulary);
  assert.deepEqual(continued.languageTags,first.languageTags);
  assert.equal(continued.epochs,first.epochs+1);
  assert.notDeepEqual(continued.embeddings,first.embeddings);
});

test("rejects replaying a source already present in the neural checkpoint ledger",()=>{
  const first=trainRuntime30NeuralModel(docs,options);
  assert.throws(()=>trainRuntime30NeuralModel([docs[0]],{
    ...options,initialCheckpoint:first
  }),/cannot replay a source already recorded/);
});

test("v5 position gates learn token-position interactions and order-sensitive predictions",()=>{
  const orderDocuments=[{sourceId:"order-source",languageTag:"en",text:"abxyabxy"}];
  const checkpoint=trainRuntime30NeuralModel(orderDocuments,{
    authorizedSourceIds:new Set(["order-source"]),
    manifestSha256:"b".repeat(64),
    seed:19,
    epochs:1,
    embeddingSize:2,
    maxVocabulary:8,
    negativeSamples:2
  });
  const positionRows=Array.from({length:checkpoint.contextWindowSize},(_,index)=>
    checkpoint.positionEmbeddings.slice(index*checkpoint.embeddingSize,(index+1)*checkpoint.embeddingSize));
  assert.equal(checkpoint.schema,"runtime30-position-gated-char-context-v5");
  assert.equal(checkpoint.modelVersion,"0.6.0");
  assert.equal(positionRows.length,8);
  assert.ok(positionRows.every(row=>row.length===checkpoint.embeddingSize));
  assert.ok(positionRows.every(row=>row.every(Number.isFinite)));

  // Use a deterministic probe checkpoint so that the only difference between
  // the two requests is which character occupies the distance-1 slot.
  const probe={
    ...checkpoint,
    embeddings:Array(checkpoint.embeddings.length).fill(0),
    languageEmbeddings:Array(checkpoint.languageEmbeddings.length).fill(0),
    positionEmbeddings:Array(checkpoint.positionEmbeddings.length).fill(0),
    outputWeights:Array(checkpoint.outputWeights.length).fill(0),
    outputBias:Array(checkpoint.outputBias.length).fill(0)
  };
  const a=probe.vocabulary.indexOf("a"),b=probe.vocabulary.indexOf("b"),x=probe.vocabulary.indexOf("x");
  assert.ok(a>=0&&b>=0&&x>=0,"probe vocabulary must include a, b and x");
  probe.embeddings[a*2]=1;
  probe.embeddings[b*2]=2;
  probe.positionEmbeddings[1*2]=1;
  probe.outputWeights[x*2]=1;
  const ab=predictRuntime30NextCodePoint(probe,"ab",probe.vocabulary.length,"en");
  const ba=predictRuntime30NextCodePoint(probe,"ba",probe.vocabulary.length,"en");
  assert.notDeepEqual(ab,ba,"swapping characters must change the next-codepoint distribution");
  const evalAb=evaluateRuntime30NeuralModel(probe,[{sourceId:"order-source",languageTag:"en",text:"abx"}]);
  const evalBa=evaluateRuntime30NeuralModel(probe,[{sourceId:"order-source",languageTag:"en",text:"bax"}]);
  assert.notEqual(evalAb.meanNegativeLogLikelihood,evalBa.meanNegativeLogLikelihood,
    "holdout scoring must use the same order-sensitive v5 representation as inference");
  const parameterUpdates=checkpoint.training.parameterUpdateSummary;
  assert.ok(parameterUpdates?.perTensor.find(row=>row.tensor==="embeddings")?.changedParameterCount>0);
  assert.ok(parameterUpdates?.perTensor.find(row=>row.tensor==="positionEmbeddings")?.changedParameterCount>0,
    "SGD must change position gates through the token-position interaction gradient");
});


test("v5 accumulates repeated-character gradients without non-finite token or position parameters",()=>{
  const checkpoint=trainRuntime30NeuralModel(
    [{sourceId:"repeat-source",languageTag:"en",text:"aaaaaaaaaaaaaaaa"}],
    {
      authorizedSourceIds:new Set(["repeat-source"]),
      manifestSha256:"d".repeat(64),
      seed:23,epochs:2,embeddingSize:4,maxVocabulary:8,negativeSamples:2
    }
  );
  const aIndex=checkpoint.vocabulary.indexOf("a");
  assert.ok(aIndex>=0);
  assert.equal(checkpoint.training.examples,15,"training examples count unique next-codepoint positions, not epochs");
  assert.ok(checkpoint.embeddings.every(Number.isFinite));
  assert.ok(checkpoint.positionEmbeddings.every(Number.isFinite));
  assert.ok(checkpoint.training.parameterUpdateSummary?.perTensor
    .find(row=>row.tensor==="embeddings")?.changedParameterCount>0);
  assert.ok(checkpoint.training.parameterUpdateSummary?.perTensor
    .find(row=>row.tensor==="positionEmbeddings")?.changedParameterCount>0);
});

test("v4 additive checkpoints remain readable and retain their original legacy scoring semantics",()=>{
  const trained=trainRuntime30NeuralModel([{sourceId:"legacy-source",languageTag:"en",text:"abxyabxy"}],{
    authorizedSourceIds:new Set(["legacy-source"]),
    manifestSha256:"c".repeat(64),
    seed:21,epochs:1,embeddingSize:2,maxVocabulary:8,negativeSamples:2
  });
  const legacy={
    ...trained,
    schema:"runtime30-position-aware-char-context-v4",
    modelVersion:"0.5.0",
    embeddings:Array(trained.embeddings.length).fill(0),
    languageEmbeddings:Array(trained.languageEmbeddings.length).fill(0),
    positionEmbeddings:Array(trained.positionEmbeddings.length).fill(0),
    outputWeights:Array(trained.outputWeights.length).fill(0),
    outputBias:Array(trained.outputBias.length).fill(0)
  };
  const a=legacy.vocabulary.indexOf("a"),b=legacy.vocabulary.indexOf("b"),x=legacy.vocabulary.indexOf("x");
  assert.ok(a>=0&&b>=0&&x>=0);
  legacy.embeddings[a*2]=1;
  legacy.embeddings[b*2]=2;
  legacy.positionEmbeddings[1*2]=0.75;
  legacy.outputWeights[x*2]=1;
  const restored=parseRuntime30NeuralCheckpoint(serializeRuntime30NeuralCheckpoint(legacy));
  assert.equal(restored.schema,"runtime30-position-aware-char-context-v4");
  const ab=predictRuntime30NextCodePoint(restored,"ab",restored.vocabulary.length,"en");
  const ba=predictRuntime30NextCodePoint(restored,"ba",restored.vocabulary.length,"en");
  assert.deepEqual(ab,ba,"legacy additive scoring must remain reproducible for pre/post baselines");
});


test("v4 checkpoints remain evaluation baselines but cannot be resumed as v5 training weights",()=>{
  const current=trainRuntime30NeuralModel(docs,options);
  const legacy={
    ...current,
    schema:"runtime30-position-aware-char-context-v4",
    modelVersion:"0.5.0"
  };
  const restored=parseRuntime30NeuralCheckpoint(serializeRuntime30NeuralCheckpoint(legacy));
  assert.equal(restored.schema,"runtime30-position-aware-char-context-v4");
  assert.doesNotThrow(()=>evaluateRuntime30NeuralModel(restored,docs));
  assert.throws(()=>trainRuntime30NeuralModel(docs,{
    ...options,
    initialCheckpoint:restored,
    allowAuthorizedReplayForFullParameterTraining:true
  }),error=>error?.code==="NEURAL_CHECKPOINT_INCOMPATIBLE" &&
    error?.incompatibilityFields?.includes("schema"));
});

test("blocks any source outside the exact caller-supplied allowlist", () => {
  assert.throws(
    () => trainRuntime30NeuralModel([{ ...docs[0], sourceId: "unapproved" }], options),
    /not in the approved RUNTIME-30 allowlist/,
  );
});

test("rejects checkpoints containing unknown or non-canonical language tags", () => {
  const checkpoint = trainRuntime30NeuralModel(docs, options);
  const invalid = JSON.parse(serializeRuntime30NeuralCheckpoint(checkpoint));
  invalid.languageTags[0] = "en-ZZ";
  assert.throws(
    () => parseRuntime30NeuralCheckpoint(JSON.stringify(invalid)),
    /checkpoint integrity validation failed/,
  );
});

test("predicts Unicode code points and round-trips a private checkpoint", () => {
  const checkpoint = trainRuntime30NeuralModel(docs, options);
  const predictions = predictRuntime30NextCodePoint(checkpoint, "gat");
  assert.ok(predictions.length > 0);
  assert.ok(predictions.every((item) => Array.from(item.codePoint).length <= 1));
  assert.ok(predictRuntime30NextCodePoint(checkpoint, "gat", 5, "en-US").length > 0);
  assert.throws(() => predictRuntime30NextCodePoint(checkpoint, "gat", 5, "fr"), /no parameters for language/);
  const restored = parseRuntime30NeuralCheckpoint(serializeRuntime30NeuralCheckpoint(checkpoint));
  assert.deepEqual(restored, checkpoint);
});

test("rejects invalid topK at neural engine construction rather than first inference", () => {
  const checkpoint = trainRuntime30NeuralModel(docs, options);
  for (const topK of [0, -1, 1.5, 33, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(
      () => new Runtime30NeuralEngine({ checkpoint, topK }),
      /topK must be an integer between 1 and 32/,
    );
  }
  assert.doesNotThrow(() => new Runtime30NeuralEngine({ checkpoint, topK: 1 }));
  assert.doesNotThrow(() => new Runtime30NeuralEngine({ checkpoint, topK: 32 }));
});

test("exposes neural evidence to the common runtime contract without claiming semantic parsing", async () => {
  const checkpoint = trainRuntime30NeuralModel(docs, options);
  const engine = new Runtime30NeuralEngine({ checkpoint });
  const response = await engine.analyze({
    text: "the cat",
    languageTag: "en",
    requestedLayers: ["orthography", "semantics"],
  });
  assert.equal(response.engine, "neural");
  assert.equal(response.evidence[0]?.layer, "orthography");
  assert.equal(response.evidence[0]?.status, "candidate");
  assert.match(response.diagnostics[0] ?? "", /not yet a semantic or syntactic parser/);
});

test("labels same-source interleaved holdout explicitly and reports training-source overlap",()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const report=evaluateRuntime30NeuralModel(checkpoint,[
    {sourceId:"source-en",languageTag:"en",text:"the cat slept by the door"},
    {sourceId:"source-es",languageTag:"es",text:"el gato duerme junto a la puerta"},
  ]);
  assert.equal(report.holdoutScope,"same-source-internal");
  assert.equal(report.trainingSourceOverlapCount,2);
  assert.equal(report.evaluationSourceCount,2);
  assert.equal(report.languagesEvaluated,2);
  assert.deepEqual(report.missingLanguages, LANGUAGE_CATALOG.map(language => language.tag).filter(tag => !["en","es"].includes(tag)).sort());
  assert.equal(report.completeLanguageCoverage, false);
  assert.ok(report.examples>0);
  assert.ok(Number.isFinite(report.meanNegativeLogLikelihood));
  assert.ok(report.nextCodePointTop1Accuracy>=0&&report.nextCodePointTop1Accuracy<=1);
  assert.throws(()=>evaluateRuntime30NeuralModel(checkpoint,[
    {sourceId:"not-approved",languageTag:"en",text:"una frase"}
  ]),/not in the checkpoint provenance/);
});

test("reused holdout scratch buffers do not leak context or language state between documents",()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const holdoutEn={sourceId:"holdout-en-buffer",languageTag:"en",text:"the quiet cat sleeps beside another quiet cat. ".repeat(12)};
  const holdoutEs={sourceId:"holdout-es-buffer",languageTag:"es",text:"el gato tranquilo duerme junto a otro gato. ".repeat(12)};
  const authorized=new Set([holdoutEn.sourceId,holdoutEs.sourceId]);
  const combined=evaluateRuntime30NeuralModel(checkpoint,[holdoutEn,holdoutEs],{
    authorizedEvaluationSourceIds:authorized,requireDisjointSources:true
  });
  const english=evaluateRuntime30NeuralModel(checkpoint,[holdoutEn],{
    authorizedEvaluationSourceIds:new Set([holdoutEn.sourceId]),requireDisjointSources:true
  });
  const spanish=evaluateRuntime30NeuralModel(checkpoint,[holdoutEs],{
    authorizedEvaluationSourceIds:new Set([holdoutEs.sourceId]),requireDisjointSources:true
  });
  assert.deepEqual(combined.perLanguage.find(row=>row.languageTag==="en"),english.perLanguage[0]);
  assert.deepEqual(combined.perLanguage.find(row=>row.languageTag==="es"),spanish.perLanguage[0]);
  assert.equal(combined.examples,english.examples+spanish.examples);
  assert.equal(combined.holdoutScope,"independent-sources");
  assert.equal(combined.trainingSourceOverlapCount,0);
});

test("evaluates genuinely disjoint approved holdout sources and rejects training leakage",()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const holdout=[
    {sourceId:"holdout-en",languageTag:"en",text:"the quiet cat sleeps"},
    {sourceId:"holdout-es",languageTag:"es",text:"el gato tranquilo duerme"},
  ];
  const authorizedEvaluationSourceIds=new Set(["holdout-en","holdout-es"]);
  const report=evaluateRuntime30NeuralModel(checkpoint,holdout,{
    authorizedEvaluationSourceIds,requireDisjointSources:true
  });
  assert.equal(report.languagesEvaluated,2);
  assert.equal(report.holdoutScope,"independent-sources");
  assert.equal(report.trainingSourceOverlapCount,0);
  assert.equal(report.evaluationSourceCount,2);
  assert.ok(report.examples>0);
  assert.throws(()=>evaluateRuntime30NeuralModel(checkpoint,[
    {...holdout[0],sourceId:"source-en"}
  ],{authorizedEvaluationSourceIds:new Set(["source-en"]),requireDisjointSources:true}),
  /disjoint from checkpoint training sources/);
  assert.throws(()=>evaluateRuntime30NeuralModel(checkpoint,holdout,{
    authorizedEvaluationSourceIds
  }),/requireDisjointSources=true/);
  assert.throws(()=>evaluateRuntime30NeuralModel(checkpoint,holdout,{
    authorizedEvaluationSourceIds:new Set(["holdout-en"]),requireDisjointSources:true
  }),/not in the checkpoint provenance/);
});

test("measures vocabulary coverage on disjoint approved holdout sources and rejects leakage",()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const holdout=[{sourceId:"holdout-en",languageTag:"en",text:"the quiet cat sleeps"}];
  const authorizedEvaluationSourceIds=new Set(["holdout-en"]);
  const report=evaluateRuntime30NeuralVocabularyCoverage(checkpoint,holdout,{
    authorizedEvaluationSourceIds,requireDisjointSources:true
  });
  assert.equal(report.languagesEvaluated,1);
  assert.ok(report.codePoints>0);
  assert.ok(report.codePointCoverage>=0&&report.codePointCoverage<=1);
  assert.throws(()=>evaluateRuntime30NeuralVocabularyCoverage(checkpoint,[
    {...holdout[0],sourceId:"source-en"}
  ],{authorizedEvaluationSourceIds:new Set(["source-en"]),requireDisjointSources:true}),
  /disjoint from checkpoint training sources/);
  assert.throws(()=>evaluateRuntime30NeuralVocabularyCoverage(checkpoint,holdout,{
    authorizedEvaluationSourceIds
  }),/requireDisjointSources=true/);
});

test("conditions shared neural predictions on a eight-codepoint context and language embedding",()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const english=predictRuntime30NextCodePoint(checkpoint,"the c",5,"en");
  const spanish=predictRuntime30NextCodePoint(checkpoint,"the c",5,"es");
  assert.equal(checkpoint.contextWindowSize,8);
  assert.equal(checkpoint.languageTags.length,2);
  assert.ok(english.length>0&&spanish.length>0);
  assert.ok(english.every(item=>Number.isFinite(item.score)));
  assert.ok(spanish.every(item=>Number.isFinite(item.score)));
  assert.notDeepEqual(english,spanish);
});

test("uses the pinned project-owned Unicode NFC implementation for neural training",()=>{
  const sourceOptions={...options,authorizedSourceIds:new Set(["source-en"])};
  const composed=trainRuntime30NeuralModel([
    {sourceId:"source-en",languageTag:"en",text:"café café"},
  ],sourceOptions);
  const decomposed=trainRuntime30NeuralModel([
    {sourceId:"source-en",languageTag:"en",text:"cafe\u0301 cafe\u0301"},
  ],sourceOptions);
  assert.deepEqual(decomposed,composed);
});

test("uses preceding document context for fragment prediction and never consumes future context",async()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const engine=new Runtime30NeuralEngine({checkpoint,topK:5});
  const base=await engine.analyze({text:"the ",languageTag:"en",requestedLayers:["orthography"]});
  const withBefore=await engine.analyze({text:"the ",contextBefore:"a quiet garden beside ",contextAfter:"future words",languageTag:"en",requestedLayers:["orthography"]});
  const withoutFuture=await engine.analyze({text:"the ",contextBefore:"a quiet garden beside ",languageTag:"en",requestedLayers:["orthography"]});
  assert.deepEqual(withBefore.evidence[0]?.payload,withoutFuture.evidence[0]?.payload);
  // Evidence IDs are intentionally unique per request, so compare the stable
  // prediction payload rather than the request-sequence-bearing envelope.
  assert.notEqual(withBefore.evidence[0]?.evidenceId,withoutFuture.evidence[0]?.evidenceId);
  assert.equal(withBefore.evidence[0]?.payload.precedingContextUsed,true);
  assert.equal(base.evidence[0]?.payload.precedingContextUsed,false);
  assert.equal(withBefore.evidence[0]?.payload.contextWindowSize,8);
});


test("rejects malformed private checkpoint metadata, duplicate provenance and corrupt loss traces",()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const corruptions=[
    {...checkpoint,sourceIds:[...checkpoint.sourceIds,checkpoint.sourceIds[0]]},
    {...checkpoint,languageTags:[...checkpoint.languageTags,checkpoint.languageTags[0]]},
    {...checkpoint,vocabulary:checkpoint.vocabulary.slice(0,-1)},
    {...checkpoint,training:{...checkpoint.training,lossByEpoch:[]}},
    {...checkpoint,training:{...checkpoint.training,finalLoss:Number.NaN}},
    {...checkpoint,outputBias:[...checkpoint.outputBias,0]},
  ];
  for(const corrupted of corruptions){
    assert.throws(
      ()=>parseRuntime30NeuralCheckpoint(JSON.stringify(corrupted)),
      /integrity validation failed/,
    );
  }
});

test("rejects checkpoint metadata with an absent training ledger",()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const corrupted={...checkpoint};
  delete corrupted.training;
  assert.throws(
    ()=>parseRuntime30NeuralCheckpoint(JSON.stringify(corrupted)),
    /integrity validation failed/,
  );
});


test("reports exact training-locale use and never hides a regional fallback",async()=>{
  const checkpoint=trainRuntime30NeuralModel([
    {sourceId:"source-en",languageTag:"pt-PT",text:"A rapariga abriu a janela."},
  ],{...options,authorizedSourceIds:new Set(["source-en"])});
  const engine=new Runtime30NeuralEngine({checkpoint});
  const fallback=await engine.analyze({text:"A menina",languageTag:"pt-BR",requestedLayers:["orthography"]});
  assert.equal(fallback.evidence[0]?.payload.requestedLanguageTag,"pt-BR");
  assert.equal(fallback.evidence[0]?.payload.modelLanguageTag,"pt-PT");
  assert.equal(fallback.evidence[0]?.payload.languageResolution,"base-language-fallback");
  assert.match(fallback.diagnostics.join(" "),/base-language fallback/);
  const exact=await engine.analyze({text:"A rapariga",languageTag:"pt-PT",requestedLayers:["orthography"]});
  assert.equal(exact.evidence[0]?.payload.languageResolution,"exact-training-locale");
});

test("abstains when the checkpoint has no exact or same-base language embedding",async()=>{
  const checkpoint=trainRuntime30NeuralModel([
    {sourceId:"source-en",languageTag:"en",text:"the quick brown fox"},
  ],{...options,authorizedSourceIds:new Set(["source-en"])});
  const engine=new Runtime30NeuralEngine({checkpoint});
  const result=await engine.analyze({text:"bonjour",languageTag:"fr",requestedLayers:["orthography"]});
  assert.equal(result.evidence.length,0);
  assert.match(result.diagnostics.join(" "),/abstained/);
});

test("rejects unapproved regional locales before same-base neural fallback", () => {
  const checkpoint=trainRuntime30NeuralModel([
    {sourceId:"source-en",languageTag:"pt-PT",text:"A rapariga abriu a janela."},
  ],{...options,authorizedSourceIds:new Set(["source-en"])});
  assert.throws(
    () => predictRuntime30NextCodePoint(checkpoint,"A menina",5,"pt-AO"),
    /exact canonical RUNTIME-30 language tag/,
  );
  assert.throws(
    () => predictRuntime30NextCodePoint(checkpoint,"A menina",5,"PT-pt"),
    /exact canonical RUNTIME-30 language tag/,
  );
});

test("rejects non-safe-integer seeds before neural initialization", () => {
  for (const seed of [Number.NaN, Number.POSITIVE_INFINITY, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(
      () => trainRuntime30NeuralModel(docs, { ...options, seed }),
      /seed must be a safe integer/,
    );
  }
});

test("rejects unknown and non-canonical language tags before training", () => {
  assert.throws(
    () => trainRuntime30NeuralModel([{ ...docs[0], languageTag: "EN-us" }], options),
    /exact canonical RUNTIME-30 language tags/,
  );
  assert.throws(
    () => trainRuntime30NeuralModel([{ ...docs[0], languageTag: "xx" }], options),
    /exact canonical RUNTIME-30 language tags/,
  );
});

test("rejects blank source identifiers even when present in the supplied allowlist", () => {
  assert.throws(
    () => trainRuntime30NeuralModel([{ ...docs[0], sourceId: " " }], {
      ...options,
      authorizedSourceIds: new Set([" "]),
    }),
    /non-empty source IDs/,
  );
});


test("skips next-codepoint inference when orthography was not requested",async()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const engine=new Runtime30NeuralEngine({checkpoint});
  const result=await engine.analyze({
    text:"the cat",languageTag:"en",requestedLayers:["semantics"]
  });
  assert.equal(result.evidence.length,0);
  assert.match(result.diagnostics.join(" "),/Orthography was not requested/);
});

test("assigns distinct neural evidence IDs to repeated identical requests",async()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const engine=new Runtime30NeuralEngine({checkpoint});
  const request={text:"the cat",languageTag:"en",requestedLayers:["orthography"]};
  const first=await engine.analyze(request);
  const second=await engine.analyze(request);
  assert.notEqual(first.evidence[0]?.evidenceId,second.evidence[0]?.evidenceId);
});


test("reserves neural vocabulary entries for every language instead of letting frequent scripts dominate",()=>{
  const multilingual=[
    {sourceId:"source-en",languageTag:"en",text:"aaaaaaaaaa"},
    {sourceId:"source-es",languageTag:"es",text:"bbbbbbbbbb"},
    {sourceId:"source-zh",languageTag:"zh-Hans",text:"漢漢漢漢漢字字字字字"},
    {sourceId:"source-ar",languageTag:"ar",text:"س".repeat(10)+"لام"},
    {sourceId:"source-ta",languageTag:"ta",text:"த".repeat(10)+"மிழ்"},
  ];
  const checkpoint=trainRuntime30NeuralModel(multilingual,{
    ...options,
    authorizedSourceIds:new Set(multilingual.map(document=>document.sourceId)),
    maxVocabulary:16,
  });
  for(const point of ["a","b","漢","س","த"])assert.ok(checkpoint.vocabulary.includes(point),`missing script code point: ${point}`);
});

test("requires enough neural vocabulary slots to represent every training language",()=>{
  const multilingual=[
    {sourceId:"source-en",languageTag:"en",text:"aaaaaaaa"},
    {sourceId:"source-es",languageTag:"es",text:"bbbbbbbb"},
    {sourceId:"source-zh",languageTag:"zh-Hans",text:"漢字漢字"},
    {sourceId:"source-ar",languageTag:"ar",text:"سلامسلام"},
    {sourceId:"source-ta",languageTag:"ta",text:"தமிழ்தமிழ்"},
    {sourceId:"source-fr",languageTag:"fr",text:"cccccccc"},
    {sourceId:"source-de",languageTag:"de",text:"dddddddd"},
    {sourceId:"source-ru",languageTag:"ru",text:"жжжжжжжж"},
  ];
  assert.throws(()=>trainRuntime30NeuralModel(multilingual,{
    ...options,
    authorizedSourceIds:new Set(multilingual.map(document=>document.sourceId)),
    maxVocabulary:8,
  }),/at least one code point for every training language/);
});


test("retains representative Unicode repertoires across all 30 base-language neural training slots", () => {
  const samples = {
    en: "the quick brown fox",
    zh: "汉字中文语言",
    es: "ñandú canción",
    fr: "éèçœ",
    de: "äöüß",
    ru: "Жизнь язык",
    ja: "日本語かな漢字",
    pt: "ação coração",
    it: "perché città",
    ar: "العربية لغة",
    ko: "한국어 문자",
    nl: "ijsselmeerë",
    hi: "हिन्दी भाषा",
    bn: "বাংলা ভাষা",
    ur: "اردو زبان",
    tr: "İğdır ş ç",
    pl: "Łódź żółć",
    sv: "åäö",
    fa: "فارسی زبان",
    id: "bahasa indonesia",
    vi: "tiếng việt đ",
    el: "ελληνικά γλώσσα",
    he: "עברית שפה",
    uk: "українська мова",
    ro: "șțăîâ",
    cs: "příliš žluťoučký",
    th: "ภาษาไทย",
    da: "rødgrød æøå",
    no: "norsk språk æøå",
    ta: "தமிழ் மொழி",
  };
  assert.deepEqual(Object.keys(samples).sort(), LANGUAGE_CATALOG.map(item => item.tag).sort());
  const trainingDocuments = LANGUAGE_CATALOG.map(language => ({
    sourceId: "unicode-repertoire-" + language.tag,
    languageTag: language.tag,
    text: samples[language.tag],
  }));
  const checkpoint = trainRuntime30NeuralModel(trainingDocuments, {
    authorizedSourceIds: new Set(trainingDocuments.map(document => document.sourceId)),
    manifestSha256: "d".repeat(64),
    seed: 30120726,
    epochs: 1,
    embeddingSize: 4,
    maxVocabulary: 512,
  });
  assert.equal(checkpoint.languageTags.length, 30);
  for (const document of trainingDocuments) {
    for (const point of Array.from(document.text.normalize("NFC"))) {
      assert.ok(checkpoint.vocabulary.includes(point),
        "missing normalized code point for " + document.languageTag + ": " + point);
    }
  }
  assert.ok(checkpoint.training.lossByEpoch.every(Number.isFinite));
});

test("routes all 97 catalogued base and regional tags to an explicit neural base-language model",async()=>{
  const allDocuments=LANGUAGE_CATALOG.map(entry=>({
    sourceId:"source-"+entry.tag,
    languageTag:entry.tag,
    text:"A small original test sentence for "+entry.tag+"."
  }));
  const checkpoint=trainRuntime30NeuralModel(allDocuments,{
    ...options,
    authorizedSourceIds:new Set(allDocuments.map(document=>document.sourceId)),
    maxVocabulary:512,
  });
  const engine=new Runtime30NeuralEngine({checkpoint});
  let checked=0;
  for(const entry of LANGUAGE_CATALOG){
    const tags=[entry.tag,...entry.variants];
    for(const tag of tags){
      const result=await engine.analyze({text:"sample",languageTag:tag,requestedLayers:["orthography"]});
      const evidence=result.evidence[0];
      assert.ok(evidence, "expected explicit model evidence for "+tag);
      assert.equal(evidence.payload.requestedLanguageTag,tag);
      assert.equal(evidence.payload.modelLanguageTag,entry.tag);
      assert.equal(evidence.payload.languageResolution,tag===entry.tag?"exact-training-locale":"base-language-fallback");
      checked++;
    }
  }
  assert.equal(checked,97);
});


test("measures holdout vocabulary coverage separately for each trained language", () => {
  const checkpoint = trainRuntime30NeuralModel(docs, options);
  const report = evaluateRuntime30NeuralVocabularyCoverage(checkpoint, [
    { sourceId: "source-en", languageTag: "en", text: "the cat sleeps" },
    { sourceId: "source-es", languageTag: "es", text: "el gato duerme" },
  ]);
  assert.equal(report.languagesEvaluated, 2);
  assert.equal(report.perLanguage.length, 2);
  assert.equal(report.codePoints, 28);
  assert.equal(report.inVocabularyCodePoints + report.unknownCodePoints, report.codePoints);
  assert.ok(report.codePointCoverage >= 0 && report.codePointCoverage <= 1);
  assert.ok(report.distinctCodePointCoverage >= 0 && report.distinctCodePointCoverage <= 1);
  assert.ok(report.perLanguage.every(row =>
    row.inVocabularyCodePoints + row.unknownCodePoints === row.codePoints &&
    row.coveredDistinctCodePoints + row.unknownDistinctCodePoints === row.distinctCodePoints
  ));
  assert.throws(() => evaluateRuntime30NeuralVocabularyCoverage(checkpoint, [
    { sourceId: "not-approved", languageTag: "en", text: "not allowed" },
  ]), /not in the checkpoint provenance/);
  assert.throws(() => evaluateRuntime30NeuralVocabularyCoverage(checkpoint, [
    { sourceId: "source-en", languageTag: "fr", text: "bonjour" },
  ]), /language is not represented/);
});


test("records exact scalar tensor changes during SGD with per-language adapter attribution",()=>{
  const checkpoint=trainRuntime30NeuralModel(docs,options);
  const summary=checkpoint.training.parameterUpdateSummary;
  assert.ok(summary,"every fresh SGD run must persist exact parameter-change evidence");
  assert.equal(summary.method,"pre-post-sgd-tensor-snapshot");
  assert.equal(summary.perTensor.length,5);
  assert.equal(summary.perLanguage.length,2);
  assert.ok(summary.parameterCount>0);
  assert.ok(summary.changedParameterCount>0,"fixture must exercise actual optimizer updates");
  assert.equal(summary.changedParameterCount,summary.perTensor.reduce((sum,row)=>sum+row.changedParameterCount,0));
  assert.ok(summary.perLanguage.every(row=>row.parameterCount===checkpoint.embeddingSize));
  const parsed=parseRuntime30NeuralCheckpoint(serializeRuntime30NeuralCheckpoint(checkpoint));
  assert.deepEqual(parsed.training.parameterUpdateSummary,summary);
});

test("uses reproducible seeded epoch shuffling without changing sequence boundaries",()=>{
  const first=trainRuntime30NeuralModel(docs,options);
  const repeated=trainRuntime30NeuralModel(docs,options);
  const otherSeed=trainRuntime30NeuralModel(docs,{...options,seed:options.seed+1});
  assert.deepEqual(first,repeated,"same seed must reproduce initialization and epoch shuffles");
  assert.notDeepEqual(first.embeddings,otherSeed.embeddings,
    "a different seed must produce a different seeded training trajectory");
  assert.equal(first.training.examples,otherSeed.training.examples);
  assert.ok(first.training.lossByEpoch.every(Number.isFinite));
});

test("parses legacy v4 checkpoints that do not record the training objective", () => {
  const current = trainRuntime30NeuralModel(docs, options);
  const legacy = {
    ...current,
    modelVersion:"0.4.0",
    training:{
      examples:current.training.examples,
      finalLoss:current.training.finalLoss,
      lossByEpoch:[...current.training.lossByEpoch],
    },
  };
  const parsed=parseRuntime30NeuralCheckpoint(serializeRuntime30NeuralCheckpoint(legacy));
  assert.equal(parsed.modelVersion,"0.4.0");
  assert.equal(parsed.training.objectiveByEpoch,undefined);
  assert.equal(parsed.training.negativeSamplesPerExample,undefined);
  assert.equal(parsed.training.outputCandidatesPerExample,undefined);
});

test("neural prediction polls an AbortSignal and reports ENGINE_ABORTED",()=>{
 const checkpoint=trainRuntime30NeuralModel(docs,options);
 const controller=new AbortController();
 controller.abort();
 assert.throws(
  ()=>predictRuntime30NextCodePoint(checkpoint,"the next",5,"en",controller.signal),
  error=>error?.code==="ENGINE_ABORTED",
 );
});

test("neural training rejects an already-aborted training signal",()=>{
 const controller=new AbortController();
 controller.abort();
 assert.throws(
  ()=>trainRuntime30NeuralModel(docs,{...options,signal:controller.signal}),
  error=>error?.code==="ENGINE_ABORTED",
 );
});

test("snapshots and freezes caller-owned checkpoint arrays before neural inference",async()=>{
 const checkpoint=trainRuntime30NeuralModel(docs,options);
 const engine=new Runtime30NeuralEngine({checkpoint});
 const request={text:"the cat sat near the old garden",languageTag:"en",requestedLayers:["orthography"]};
 const before=await engine.analyze(request);
 const beforeEvidence=before.evidence[0];
 assert.ok(beforeEvidence);
 assert.equal(Object.isFrozen(engine.languageTags),true);
 assert.equal(Object.isFrozen(checkpoint),false,"the engine must not freeze caller-owned objects");

 checkpoint.sourceIds[0]="spoofed-source";
 checkpoint.languageTags[0]="fr";
 checkpoint.vocabulary[0]="spoofed-token";
 checkpoint.languageEmbeddings[0]+=1000;
 checkpoint.positionEmbeddings[0]+=1000;
 checkpoint.embeddings[0]+=1000;
 checkpoint.outputWeights[0]+=1000;
 checkpoint.outputBias[0]+=1000;
 checkpoint.manifestSha256="f".repeat(64);
 checkpoint.training.examples=0;
 checkpoint.training.finalLoss=999;
 checkpoint.training.lossByEpoch[0]=999;

 const after=await engine.analyze(request);
 const afterEvidence=after.evidence[0];
 assert.ok(afterEvidence);
 assert.deepEqual(afterEvidence.payload,beforeEvidence.payload);
 assert.deepEqual(afterEvidence.provenance,beforeEvidence.provenance);
 assert.equal(afterEvidence.languageTag,beforeEvidence.languageTag);
});
