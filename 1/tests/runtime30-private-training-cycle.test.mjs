import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  encryptRuntime30PrivateCheckpoint,
  decryptRuntime30PrivateCheckpoint,
} from "../dist/runtime30-private-checkpoint-crypto.js";
import { deriveRuntime30CheckpointKey, readPrivateStoreConfig, runRuntime30PrivateTrainingCycle, writeRuntime30PrivateCycleResultFile, validateRuntime30SpecialistSubwordSummary, assertRuntime30FullRetrainCompleted, assertRuntime30NewLearningApplied, assertRuntime30PrePostNonRegression, RUNTIME30_BASE_LANGUAGE_TAGS, resolveRuntime30PrivateCycleTrainingArguments, RUNTIME30_AUTOMATIC_PUSH_MAX_CODE_POINTS } from "../scripts/run-runtime30-private-training-cycle.mjs";
import { encryptRuntime30Checkpoint, decryptRuntime30Checkpoint } from "../scripts/runtime30-private-checkpoint-store.mjs";
import { trainRuntime30SpecialistCorpusProfiles } from "../dist/index.js";
import {
  evaluateRuntime30SpecialistDistributionalHoldout,
  selectRuntime30SpecialistSingleSourceBaselineDocuments
} from "../scripts/runtime30-specialist-distributional-evaluation.mjs";
import {
  countRuntime30TrainingSourcesPerLanguage,
  assertRuntime30TrainingSourceCountsPerLanguage,
  RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE,
  RUNTIME30_MINIMUM_TRAINING_CODE_POINTS_PER_SOURCE
} from "../scripts/runtime30-training-source-diversity.mjs";

const parameterDelta = changedParameterCount => ({
  status: changedParameterCount > 0 ? "changed" : "unchanged",
  parameterCount: Math.max(30,changedParameterCount),
  changedParameterCount,
  perLanguage: RUNTIME30_BASE_LANGUAGE_TAGS.map((languageTag,index)=>({
    languageTag,changedParameterCount:index===0?changedParameterCount:0
  }))
});
const key = Buffer.alloc(32, 7).toString("base64");
const env = {
  RUNTIME30_CHECKPOINT_STORE_URL: "https://api.github.com/repos/Methos48/runtime30-private-checkpoints/contents/runtime30/checkpoint-bundle.json",
  RUNTIME30_CHECKPOINT_STORE_TOKEN: "test-private-token-" + "value-".repeat(5),
  RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: key,
};
const sha256 = value => createHash("sha256").update(value).digest("hex");


test("automatic push training promotes the obsolete 36k fallback to the Bengali-safe 120k budget",()=>{
 const args=["--max-code-points=36000"];
 const promoted=resolveRuntime30PrivateCycleTrainingArguments(args,{GITHUB_EVENT_NAME:"push"});
 assert.deepEqual(promoted,["--max-code-points=120000"]);
 assert.equal(RUNTIME30_AUTOMATIC_PUSH_MAX_CODE_POINTS,120000);
 assert.deepEqual(args,["--max-code-points=36000"],"normalization must not mutate caller-owned arguments");
});

test("manual dispatch and direct invocations retain their explicitly selected sample budgets",()=>{
 for(const env of [
  {GITHUB_EVENT_NAME:"workflow_dispatch"},
  {},
  {GITHUB_EVENT_NAME:"schedule"}
 ]){
  assert.deepEqual(resolveRuntime30PrivateCycleTrainingArguments(["--max-code-points=36000"],env),["--max-code-points=36000"]);
 }
 assert.deepEqual(
  resolveRuntime30PrivateCycleTrainingArguments(["--max-code-points=20000"],{GITHUB_EVENT_NAME:"push"}),
  ["--max-code-points=20000"]
 );
 assert.deepEqual(
  resolveRuntime30PrivateCycleTrainingArguments(["--max-code-points=120000"],{GITHUB_EVENT_NAME:"push"}),
  ["--max-code-points=120000"]
 );
});

test("automatic push budget promotion never rewrites malformed or duplicate budget arguments",()=>{
 assert.deepEqual(resolveRuntime30PrivateCycleTrainingArguments(["--max-code-points=36000","--max-code-points=20000"],{GITHUB_EVENT_NAME:"push"}),["--max-code-points=36000","--max-code-points=20000"]);
 assert.deepEqual(resolveRuntime30PrivateCycleTrainingArguments(["--max-code-points=thirty-six-thousand"],{GITHUB_EVENT_NAME:"push"}),["--max-code-points=thirty-six-thousand"]);
});

test("training-source diversity counts distinct source IDs per base language",()=>{
  const tags=["en","tr"];
  const rows=[
    {languageBase:"en",sourceId:"en-book-a",trainingCodePoints:3000},
    {languageBase:"en",sourceId:"en-book-a",sourceVersionId:"en-book-a@version-2",trainingCodePoints:4000},
    {languageBase:"en",sourceId:"en-book-b",trainingCodePoints:2500},
    {languageBase:"tr",sourceId:"tr-book-a",trainingCodePoints:4000},
    {languageBase:"tr",sourceId:"tr-book-b",trainingCodePoints:3000}
  ];
  const counts=countRuntime30TrainingSourcesPerLanguage(rows,tags);
  assert.deepEqual(counts,{en:2,tr:2});
  assert.equal(assertRuntime30TrainingSourceCountsPerLanguage(counts,tags),true);
  assert.equal(RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE,2);
  assert.equal(RUNTIME30_MINIMUM_TRAINING_CODE_POINTS_PER_SOURCE,1000);
});

test("training-source diversity does not count duplicated samples or source versions as independent works",()=>{
  const tags=["en","tr"];
  const rows=[
    {languageBase:"en",sourceId:"en-book-a",trainingCodePoints:3000},
    {languageBase:"en",sourceId:"en-book-a",sourceVersionId:"en-book-a@version-2",trainingCodePoints:4000},
    {languageBase:"tr",sourceId:"tr-book-a",trainingCodePoints:1500}
  ];
  const counts=countRuntime30TrainingSourcesPerLanguage(rows,tags);
  assert.deepEqual(counts,{en:1,tr:1});
  assert.throws(()=>assertRuntime30TrainingSourceCountsPerLanguage(counts,tags),
    {code:"TRAINING_SOURCE_DIVERSITY_INSUFFICIENT"});
});


test("tiny or empty source fragments cannot satisfy independent-work diversity",()=>{
  const tags=["en","tr"];
  const rows=[
    {languageBase:"en",sourceId:"en-micro-a",trainingCodePoints:16},
    {languageBase:"en",sourceId:"en-micro-b",trainingCodePoints:999},
    {languageBase:"en",sourceId:"en-real-a",trainingCodePoints:1000},
    {languageBase:"en",sourceId:"en-real-b",trainingCodePoints:1200},
    {languageBase:"tr",sourceId:"tr-real-a",trainingCodePoints:1800},
    {languageBase:"tr",sourceId:"tr-micro",trainingCodePoints:999}
  ];
  const counts=countRuntime30TrainingSourcesPerLanguage(rows,tags);
  assert.deepEqual(counts,{en:2,tr:1});
  assert.throws(()=>assertRuntime30TrainingSourceCountsPerLanguage(counts,tags),
    {code:"TRAINING_SOURCE_DIVERSITY_INSUFFICIENT"});
});

test("source-diversity audit rejects missing or invalid per-source code-point evidence",()=>{
  const tags=["en"];
  for(const trainingCodePoints of [undefined,-1,1.5,NaN]){
    const row={languageBase:"en",sourceId:"en-source"};
    if(trainingCodePoints!==undefined)row.trainingCodePoints=trainingCodePoints;
    assert.throws(()=>countRuntime30TrainingSourcesPerLanguage([row],tags),
      {code:"TRAINING_SOURCE_DIVERSITY_INVALID"});
  }
});

test("training-source diversity rejects missing, unexpected, or cross-language source identities",()=>{
  const tags=["en","tr"];
  assert.throws(()=>countRuntime30TrainingSourcesPerLanguage([
    {languageBase:"en",sourceId:"en-a",trainingCodePoints:2000},
    {languageBase:"xx",sourceId:"unexpected",trainingCodePoints:2000}
  ],tags),{code:"TRAINING_SOURCE_DIVERSITY_INVALID"});
  assert.throws(()=>countRuntime30TrainingSourcesPerLanguage([
    {languageBase:"en",sourceId:"shared-source",trainingCodePoints:2000},
    {languageBase:"tr",sourceId:"shared-source",trainingCodePoints:2000}
  ],tags),{code:"TRAINING_SOURCE_DIVERSITY_INVALID"});
  assert.throws(()=>assertRuntime30TrainingSourceCountsPerLanguage({en:2},tags),
    {code:"TRAINING_SOURCE_DIVERSITY_INSUFFICIENT"});
  assert.throws(()=>assertRuntime30TrainingSourceCountsPerLanguage({en:2,tr:2,xx:2},tags),
    {code:"TRAINING_SOURCE_DIVERSITY_INSUFFICIENT"});
});

test("writes the structured private-cycle summary to an exclusive, mode-0600 file outside the repository",async()=>{
  const directory=await mkdtemp(path.join(os.tmpdir(),"runtime30-cycle-result-test-"));
  const resultPath=path.join(directory,"runtime30-training-result.json");
  const summary={status:"trained",trainingExecuted:true,languagesTrained:30,independentGoldValidation:false};
  try{
    const metadata=await writeRuntime30PrivateCycleResultFile(summary,resultPath);
    const content=await readFile(resultPath,"utf8");
    assert.deepEqual(JSON.parse(content),summary);
    assert.equal(metadata.bytes,Buffer.byteLength(content,"utf8"));
    assert.equal(metadata.sha256,sha256(content));
    const mode=(await import("node:fs/promises")).stat;
    const fileStat=await mode(resultPath);
    assert.equal(fileStat.mode&0o777,0o600);
    await assert.rejects(()=>writeRuntime30PrivateCycleResultFile(summary,resultPath),{code:"EEXIST"});
    await assert.rejects(()=>writeRuntime30PrivateCycleResultFile(summary,new URL("../README.md",import.meta.url).pathname),
      {code:"OUTPUT_PATH_INSIDE_REPOSITORY"});
  }finally{
    await rm(directory,{recursive:true,force:true});
  }
});
test("a requested full retrain must rebuild every neural parameter and execute all three engines",()=>{
  const fullRebuild={
    engineTrainingExecuted:{statistical:true,neural:true,specialist:true},
    neuralFullCorpusRebuild:true,
    neuralTrainingCheckpointResumed:false,
    neuralReplayCompatibleBaseline:false,
    neuralIncrementalUpdateScope:"all-parameters",
    neuralTrainingMode:"full-corpus-rebuild-from-approved-sources",
    neuralBaselinePreservedForEvaluation:true
  };
  assert.equal(assertRuntime30FullRetrainCompleted(fullRebuild,true),true);
  assert.throws(()=>assertRuntime30FullRetrainCompleted({
    ...fullRebuild,
    engineTrainingExecuted:{statistical:true,neural:false,specialist:true}
  },true),{code:"FULL_RETRAIN_INCOMPLETE"});
  const specialistReused={
    ...fullRebuild,
    engineTrainingExecuted:{statistical:true,neural:true,specialist:false},
    specialistTrainingMode:"reused-unchanged-checkpoint",
    specialistCorpusPretrainingTrained:false,
    specialistCorpusCheckpointReused:true,
    specialistParameterDelta:parameterDelta(0)
  };
  assert.throws(()=>assertRuntime30FullRetrainCompleted(specialistReused,true),
    {code:"FULL_RETRAIN_INCOMPLETE"},
    "a requested full rebuild must never accept a reused specialist checkpoint");
  assert.throws(()=>assertRuntime30FullRetrainCompleted({
    ...fullRebuild,
    neuralTrainingCheckpointResumed:true
  },true),{code:"FULL_RETRAIN_INCOMPLETE"});
  assert.throws(()=>assertRuntime30FullRetrainCompleted({
    ...fullRebuild,
    neuralReplayCompatibleBaseline:true,
    neuralIncrementalUpdateScope:"language-adapters-only",
    neuralTrainingMode:"baseline-preserving-adapter-replay"
  },true),{code:"FULL_RETRAIN_INCOMPLETE"},
  "adapter-only replay is not a full neural retrain");
  assert.equal(assertRuntime30FullRetrainCompleted({engineTrainingExecuted:{}},false),true);
});

test("a no-op cycle identifies when all engines reused unchanged checkpoints",()=>{
  assert.throws(()=>assertRuntime30NewLearningApplied({
    trainingExecuted:false,
    engineTrainingExecuted:{statistical:false,neural:false,specialist:false},
    statisticalTrainingMode:"reused-unchanged-checkpoint",
    neuralTrainingMode:"reused-unchanged-checkpoint",
    specialistTrainingMode:"reused-unchanged-checkpoint"
  },true),error=>{
    assert.equal(error.code,"NO_NEW_LEARNING_APPLIED");
    assert.match(error.message,/no new approved source versions entered their training partitions/);
    return true;
  });
});
test("a required training cycle accepts only exact parameter deltas, never processed examples",()=>{
  const valid={
    trainingExecuted:true,
    worksTrainedThisCycle:0,
    engineTrainingExecuted:{statistical:true,neural:true,specialist:true},
    statisticalRecordsAddedThisCycle:0,
    neuralTrainingExamplesAddedThisCycle:0,
    neuralTrainingExamplesRetainedThisCycle:1200,
    specialistTrainingDocumentsUsedThisCycle:0,
    statisticalParameterDelta:parameterDelta(3),
    neuralParameterDelta:parameterDelta(12),
    specialistParameterDelta:parameterDelta(9)
  };
  assert.equal(assertRuntime30NewLearningApplied(valid,true),true);
  const retainedExamplesWithoutParameterChanges={
    ...valid,
    engineTrainingExecuted:{statistical:false,neural:true,specialist:false},
    neuralParameterDelta:parameterDelta(0)
  };
  assert.throws(()=>assertRuntime30NewLearningApplied(retainedExamplesWithoutParameterChanges,true),
    {code:"NO_NEW_LEARNING_APPLIED"});
  assert.throws(()=>assertRuntime30NewLearningApplied({
    ...valid,
    engineTrainingExecuted:{statistical:true,neural:false,specialist:false},
    statisticalParameterDelta:parameterDelta(0)
  },true),{code:"NO_NEW_LEARNING_APPLIED"});
  assert.throws(()=>assertRuntime30NewLearningApplied({
    ...valid,
    engineTrainingExecuted:{statistical:false,neural:false,specialist:false}
  },true),{code:"NO_NEW_LEARNING_APPLIED"});
  assert.equal(assertRuntime30NewLearningApplied({trainingExecuted:false},false),true);
});

test("a required training cycle rejects checkpoint-only no-op runs and validates per-engine update counts",()=>{
  const valid={
    trainingExecuted:true,
    worksTrainedThisCycle:30,
    engineTrainingExecuted:{statistical:true,neural:true,specialist:true},
    statisticalRecordsAddedThisCycle:120,
    neuralTrainingExamplesAddedThisCycle:2400,
    neuralTrainingExamplesRetainedThisCycle:2100,
    neuralTrainingExamplesRolledBackThisCycle:300,
    specialistTrainingDocumentsUsedThisCycle:30,
    statisticalParameterDelta:parameterDelta(4),
    neuralParameterDelta:parameterDelta(6),
    specialistParameterDelta:parameterDelta(3)
  };
  assert.equal(assertRuntime30NewLearningApplied(valid,true),true);
  const statisticalNoOpWithNeuralAndSpecialistChanges={
    ...valid,
    engineTrainingExecuted:{statistical:true,neural:true,specialist:true},
    statisticalParameterDelta:parameterDelta(0),
    neuralParameterDelta:parameterDelta(12),
    specialistParameterDelta:parameterDelta(9)
  };
  assert.equal(assertRuntime30NewLearningApplied(statisticalNoOpWithNeuralAndSpecialistChanges,true),true,
    "a deterministic statistical no-op must not discard verifiable neural and specialist parameter updates");
  const adapterReplay={
    trainingExecuted:true,
    worksTrainedThisCycle:30,
    engineTrainingExecuted:{statistical:false,neural:true,specialist:false},
    statisticalRecordsAddedThisCycle:0,
    neuralTrainingExamplesAddedThisCycle:0,
    neuralTrainingExamplesRetainedThisCycle:1200,
    specialistTrainingDocumentsUsedThisCycle:0,
    neuralParameterDelta:parameterDelta(8)
  };
  assert.equal(assertRuntime30NewLearningApplied(adapterReplay,true),true,
    "an adapter-only replay is accepted only when the final checkpoint contains real scalar changes");
  assert.equal(assertRuntime30NewLearningApplied({trainingExecuted:false},false),true);
  const malformedDelta={
    ...valid,
    neuralParameterDelta:{
      ...parameterDelta(0),
      perLanguage:parameterDelta(0).perLanguage.slice(1)
    }
  };
  assert.throws(()=>assertRuntime30NewLearningApplied(malformedDelta,true),
    {code:"ENGINE_PARAMETER_DELTA_MISSING"},
    "an executed engine with an incomplete 30-language ledger is rejected even when other engines change");
  assert.throws(()=>assertRuntime30NewLearningApplied({
    ...valid,trainingExecuted:false,worksTrainedThisCycle:0,
    engineTrainingExecuted:{statistical:false,neural:false,specialist:false},
    statisticalRecordsAddedThisCycle:0,neuralTrainingExamplesAddedThisCycle:0,
    specialistTrainingDocumentsUsedThisCycle:0
  },true),{code:"NO_NEW_LEARNING_APPLIED"});
  assert.throws(()=>assertRuntime30NewLearningApplied({
    ...valid,engineTrainingExecuted:{statistical:true,neural:false,specialist:false},
    statisticalRecordsAddedThisCycle:0,statisticalParameterDelta:parameterDelta(0),
    neuralTrainingExamplesAddedThisCycle:0,specialistTrainingDocumentsUsedThisCycle:0
  },true),{code:"NO_NEW_LEARNING_APPLIED"});
  assert.throws(()=>assertRuntime30NewLearningApplied({
    ...valid,engineTrainingExecuted:{statistical:true,neural:false,specialist:false},
    statisticalRecordsAddedThisCycle:120,statisticalParameterDelta:undefined
  },true),{code:"ENGINE_PARAMETER_DELTA_MISSING"});
  assert.equal(assertRuntime30NewLearningApplied({
    ...valid,worksTrainedThisCycle:0
  },true),true,"source-work counters do not determine whether model parameters changed");
});

test("incremental acceptance requires independent gains for every changed language and no regressions across all 30",()=>{
  const tags=RUNTIME30_BASE_LANGUAGE_TAGS;
  const makeMetric=(rows,direction)=>{
    const improved=rows.filter(row=>direction==="higher"?row.delta>0:row.delta<0).length;
    const degraded=rows.filter(row=>direction==="higher"?row.delta<0:row.delta>0).length;
    return {
      languagesCompared:30,
      meanDelta:rows.reduce((sum,row)=>sum+row.delta,0)/30,
      improvedLanguages:improved,
      degradedLanguages:degraded,
      unchangedLanguages:30-improved-degraded,
      perLanguage:rows
    };
  };
  const makeParameterDelta=changedTags=>{
    const changed=new Set(changedTags);
    return {
      status:changed.size>0?"changed":"unchanged",
      parameterCount:30,
      changedParameterCount:changed.size,
      perLanguage:tags.map(languageTag=>({
        languageTag,parameterCount:1,changedParameterCount:changed.has(languageTag)?1:0,
        totalAbsoluteDelta:changed.has(languageTag)?1:0,l2Delta:changed.has(languageTag)?1:0
      }))
    };
  };
  const makeTraining=({allUnchanged=false,regressLanguage=null,duplicateTag=false,trainingSourceOverrides={}}={})=>{
    const trainingSourcesPerLanguage=Object.fromEntries(tags.map(languageTag=>[languageTag,2]));
    Object.assign(trainingSourcesPerLanguage,trainingSourceOverrides);
    const statisticalChangedTags=tags.filter((_,index)=>index%2===0);
    const neuralChangedTags=tags.filter((_,index)=>index%2===1);
    const statTop1=tags.map((languageTag,index)=>{
      const delta=allUnchanged?0:(index%2===0?0.01:0);
      return {languageTag,before:0.5,after:0.5+delta,delta,trend:delta>0?"improved":"unchanged"};
    });
    const statTop3=tags.map(languageTag=>({languageTag,before:0.7,after:0.7,delta:0,trend:"unchanged"}));
    const statExpectedScore=tags.map((languageTag,index)=>{
      const delta=allUnchanged?0:(index%2===0?0.02:0);
      return {languageTag,before:-4,after:-4+delta,delta,trend:delta>0?"improved":"unchanged"};
    });
    const statExpectedGap=tags.map((languageTag,index)=>{
      const delta=allUnchanged?0:(index%2===0?0.01:0);
      return {languageTag,before:-0.5,after:-0.5+delta,delta,trend:delta>0?"improved":"unchanged"};
    });
    const neuralNll=tags.map((languageTag,index)=>{
      const delta=allUnchanged?0:(index%2===1?-0.02:0);
      return {languageTag,before:2.0,after:2.0+delta,delta,trend:delta<0?"improved":"unchanged"};
    });
    const neuralTop1=tags.map(languageTag=>({languageTag,before:0.2,after:0.2,delta:0,trend:"unchanged"}));
    if(regressLanguage){
      const index=tags.indexOf(regressLanguage);
      statTop1[index]={languageTag:regressLanguage,before:0.5,after:0.49,delta:-0.01,trend:"degraded"};
    }
    if(duplicateTag)statTop1[1]={...statTop1[1],languageTag:statTop1[0].languageTag};
    const statMetrics={
      correctTop1:makeMetric(statTop1,"higher"),
      correctTop3:makeMetric(statTop3,"higher"),
      expectedLanguageScore:makeMetric(statExpectedScore,"higher"),
      expectedLanguageScoreGap:makeMetric(statExpectedGap,"higher")
    };
    const neuralMetrics={
      meanNegativeLogLikelihood:makeMetric(neuralNll,"lower"),
      nextCodePointTop1Accuracy:makeMetric(neuralTop1,"higher")
    };
    const specialistAccuracy=tags.map((languageTag,index)=>{
      const delta=allUnchanged?0:(index%2===0?0.01:0);
      return {languageTag,before:0.6,after:0.6+delta,delta,trend:delta>0?"improved":"unchanged"};
    });
    return {
      trainingExecuted:true,
      engineTrainingExecuted:{statistical:true,neural:true,specialist:true},
      statisticalParameterDelta:makeParameterDelta(statisticalChangedTags),
      neuralParameterDelta:makeParameterDelta(neuralChangedTags),
      specialistParameterDelta:makeParameterDelta(statisticalChangedTags),
      trainingSourcesPerLanguage,
      prePostHoldoutEvaluation:{
        statistical:{
          status:"comparable",languagesCompared:30,completeLanguageCoverage:true,
          scope:"same current complete-work holdout; orthographic ranking of 30 language profiles only",
          comparisons:statMetrics
        },
        neural:{
          status:"comparable",languagesCompared:30,completeLanguageCoverage:true,
          scope:"same independent works and exact shared output-vocabulary intersection; next-codepoint prediction only",
          comparisons:neuralMetrics
        },
        specialist:{
          status:"comparable",languagesCompared:30,completeLanguageCoverage:true,
          independentSourceCount:30,trainingSourceOverlapCount:0,
          scenarioCoverage:["ordinary","ambiguous","adversarial"],
          independentSourcesPerLanguage:tags.map(languageTag=>({
            languageTag,sourceId:"holdout-"+languageTag,
            scenarioCoverage:["ordinary","ambiguous","adversarial"]
          })),
          comparisons:{correctInterpretationAccuracy:makeMetric(specialistAccuracy,"higher")}
        }
      }
    };
  };

  assert.equal(assertRuntime30PrePostNonRegression(makeTraining(),true),true);
  assert.equal(assertRuntime30PrePostNonRegression({...makeTraining(),trainingExecuted:false},true),true,
    "unchanged checkpoint reuse is not fresh learning");
  assert.throws(()=>assertRuntime30PrePostNonRegression(
    makeTraining({trainingSourceOverrides:{tr:1}}),true
  ),{code:"TRAINING_SOURCE_DIVERSITY_INSUFFICIENT"},
  "one training work plus a separate holdout is not sufficient source diversity");
  const missingSourceCount=makeTraining();
  delete missingSourceCount.trainingSourcesPerLanguage.tr;
  assert.throws(()=>assertRuntime30PrePostNonRegression(missingSourceCount,true),
    {code:"TRAINING_SOURCE_DIVERSITY_INSUFFICIENT"});
  assert.throws(()=>assertRuntime30PrePostNonRegression(makeTraining({allUnchanged:true}),true),
    {code:"PREPOST_QUALITY_GATE_FAILED"});
  assert.throws(()=>assertRuntime30PrePostNonRegression(makeTraining({regressLanguage:"en"}),true),
    error=>{
      assert.equal(error.code,"PREPOST_QUALITY_GATE_FAILED");
      assert.match(error.message,/statistical\.correctTop1/);
      assert.match(error.message,/"languageTag":"en"/);
      assert.match(error.message,/"delta":-0.01/);
      return true;
    },"a rejected final holdout must name the exact engine metric and regressed language");
  const targetProfileRegression=makeTraining();
  const targetGapRows=targetProfileRegression.prePostHoldoutEvaluation.statistical.comparisons.expectedLanguageScoreGap.perLanguage;
  const untouchedLanguageGap=targetGapRows.find(row=>row.languageTag==="zh");
  untouchedLanguageGap.after-=0.01;
  untouchedLanguageGap.delta=untouchedLanguageGap.after-untouchedLanguageGap.before;
  untouchedLanguageGap.trend="degraded";
  targetProfileRegression.prePostHoldoutEvaluation.statistical.comparisons.expectedLanguageScoreGap=makeMetric(targetGapRows,"higher");
  assert.throws(()=>assertRuntime30PrePostNonRegression(targetProfileRegression,true),
    error=>{
      assert.equal(error.code,"PREPOST_QUALITY_GATE_FAILED");
      assert.match(error.message,/statistical\.expectedLanguageScoreGap/);
      assert.match(error.message,/"languageTag":"zh"/);
      assert.match(error.message,/"delta":-0.01/);
      return true;
    },"an independent holdout rejection must identify the affected language and target-fit metric");
  assert.throws(()=>assertRuntime30PrePostNonRegression(makeTraining({duplicateTag:true}),true),
    {code:"PREPOST_QUALITY_GATE_FAILED"});
  const incomplete=makeTraining();
  assert.throws(()=>assertRuntime30PrePostNonRegression({...incomplete,prePostHoldoutEvaluation:{
    ...incomplete.prePostHoldoutEvaluation,
    statistical:{...incomplete.prePostHoldoutEvaluation.statistical,languagesCompared:28,completeLanguageCoverage:false}
  }},true),{code:"PREPOST_QUALITY_GATE_FAILED"});

  const partial=makeTraining({allUnchanged:true});
  partial.engineTrainingExecuted={statistical:true,neural:false,specialist:false};
  partial.statisticalParameterDelta=makeParameterDelta(["ja"]);
  partial.neuralParameterDelta=makeParameterDelta([]);
  partial.specialistParameterDelta=makeParameterDelta([]);
  partial.specialistTrainingMode="reused-unchanged-checkpoint";
  partial.prePostHoldoutEvaluation.specialist={
    status:"not-measured",
    reason:"Unchanged specialist checkpoint; no specialist learning is claimed."
  };
  const jaTop1=partial.prePostHoldoutEvaluation.statistical.comparisons.correctTop1.perLanguage;
  const jaRow=jaTop1.find(row=>row.languageTag==="ja");
  jaRow.after+=0.02;
  jaRow.delta=jaRow.after-jaRow.before;
  jaRow.trend="improved";
  partial.prePostHoldoutEvaluation.statistical.comparisons.correctTop1=makeMetric(jaTop1,"higher");
  for(const metricName of ["expectedLanguageScore","expectedLanguageScoreGap"]){
    const rows=partial.prePostHoldoutEvaluation.statistical.comparisons[metricName].perLanguage;
    const row=rows.find(item=>item.languageTag==="ja");
    row.after+=metricName==="expectedLanguageScore"?0.02:0.01;
    row.delta=row.after-row.before;
    row.trend="improved";
    partial.prePostHoldoutEvaluation.statistical.comparisons[metricName]=makeMetric(rows,"higher");
  }
  assert.equal(assertRuntime30PrePostNonRegression(partial,true),true,
    "one genuinely improved language may be accepted while the other 29 remain unchanged, provided all 30 are independently measured and none regresses");

  const wrongLanguageGain=structuredClone(partial);
  const wrongRows=wrongLanguageGain.prePostHoldoutEvaluation.statistical.comparisons.correctTop1.perLanguage;
  const changedJa=wrongRows.find(row=>row.languageTag==="ja");
  changedJa.after=changedJa.before;
  changedJa.delta=0;
  changedJa.trend="unchanged";
  const unrelatedEnglish=wrongRows.find(row=>row.languageTag==="en");
  unrelatedEnglish.after+=0.02;
  unrelatedEnglish.delta=unrelatedEnglish.after-unrelatedEnglish.before;
  unrelatedEnglish.trend="improved";
  wrongLanguageGain.prePostHoldoutEvaluation.statistical.comparisons.correctTop1=makeMetric(wrongRows,"higher");
  for(const metricName of ["expectedLanguageScore","expectedLanguageScoreGap"]){
    const rows=wrongLanguageGain.prePostHoldoutEvaluation.statistical.comparisons[metricName].perLanguage;
    const changedRow=rows.find(row=>row.languageTag==="ja");
    changedRow.after=changedRow.before;changedRow.delta=0;changedRow.trend="unchanged";
    const unrelatedRow=rows.find(row=>row.languageTag==="en");
    unrelatedRow.after+=0.02;unrelatedRow.delta=unrelatedRow.after-unrelatedRow.before;unrelatedRow.trend="improved";
    wrongLanguageGain.prePostHoldoutEvaluation.statistical.comparisons[metricName]=makeMetric(rows,"higher");
  }
  assert.throws(()=>assertRuntime30PrePostNonRegression(wrongLanguageGain,true),
    {code:"PREPOST_QUALITY_GATE_FAILED"},
    "an improvement in an untouched language cannot mask a changed language without independent gain");

  const changedNeuralWithoutGain=structuredClone(partial);
  changedNeuralWithoutGain.engineTrainingExecuted={statistical:false,neural:true,specialist:false};
  changedNeuralWithoutGain.statisticalParameterDelta=makeParameterDelta([]);
  changedNeuralWithoutGain.neuralParameterDelta=makeParameterDelta(["ja"]);
  assert.throws(()=>assertRuntime30PrePostNonRegression(changedNeuralWithoutGain,true),
    {code:"PREPOST_QUALITY_GATE_FAILED"},
    "every changed neural language adapter must independently improve NLL or Top-1");

  const specialistReusedWithoutGold=makeTraining();
  specialistReusedWithoutGold.engineTrainingExecuted.specialist=false;
  specialistReusedWithoutGold.specialistTrainingMode="reused-unchanged-checkpoint";
  specialistReusedWithoutGold.specialistParameterDelta=parameterDelta(0);
  specialistReusedWithoutGold.prePostHoldoutEvaluation.specialist={
    status:"not-measured",
    reason:"The existing specialist checkpoint is unchanged and reused; no specialist learning is claimed."
  };
  assert.equal(assertRuntime30PrePostNonRegression(specialistReusedWithoutGold,true),true,
    "neural/statistical gains may be accepted without a specialist Gold matrix only when the specialist checkpoint is explicitly unchanged and reused");

  const reusedSpecialistWithInsufficientDiversity={
    ...specialistReusedWithoutGold,
    trainingSourcesPerLanguage:{...specialistReusedWithoutGold.trainingSourcesPerLanguage,tr:1}
  };
  assert.throws(()=>assertRuntime30PrePostNonRegression(reusedSpecialistWithInsufficientDiversity,true),
    {code:"TRAINING_SOURCE_DIVERSITY_INSUFFICIENT"},
    "specialist reuse must not bypass the two-distinct-training-source minimum");

  const specialistChangedWithoutGold=makeTraining();
  specialistChangedWithoutGold.engineTrainingExecuted.specialist=false;
  specialistChangedWithoutGold.specialistTrainingMode="reused-unchanged-checkpoint";
  specialistChangedWithoutGold.specialistParameterDelta=parameterDelta(1);
  specialistChangedWithoutGold.prePostHoldoutEvaluation.specialist={status:"not-measured"};
  assert.throws(()=>assertRuntime30PrePostNonRegression(specialistChangedWithoutGold,true),
    {code:"PREPOST_QUALITY_GATE_FAILED"},
    "a changed specialist checkpoint cannot bypass its independent evaluation by claiming it was reused");

  const specialistLeakage=makeTraining();
  specialistLeakage.prePostHoldoutEvaluation.specialist.trainingSourceOverlapCount=1;
  assert.throws(()=>assertRuntime30PrePostNonRegression(specialistLeakage,true),
    {code:"PREPOST_QUALITY_GATE_FAILED"},"specialist evaluation must be source-disjoint from training");
  const specialistMissingSourceRows=makeTraining();
  delete specialistMissingSourceRows.prePostHoldoutEvaluation.specialist.independentSourcesPerLanguage;
  assert.throws(()=>assertRuntime30PrePostNonRegression(specialistMissingSourceRows,true),
    {code:"PREPOST_QUALITY_GATE_FAILED"},"aggregate source counts cannot replace per-language source provenance");
  const specialistDuplicateSource=makeTraining();
  specialistDuplicateSource.prePostHoldoutEvaluation.specialist.independentSourcesPerLanguage[1].sourceId="holdout-en";
  assert.throws(()=>assertRuntime30PrePostNonRegression(specialistDuplicateSource,true),
    {code:"PREPOST_QUALITY_GATE_FAILED"},"one source cannot be counted as independent evidence for two languages");
  const specialistMissingScenario=makeTraining();
  specialistMissingScenario.prePostHoldoutEvaluation.specialist.independentSourcesPerLanguage[0].scenarioCoverage=["ordinary","ambiguous"];
  assert.throws(()=>assertRuntime30PrePostNonRegression(specialistMissingScenario,true),
    {code:"PREPOST_QUALITY_GATE_FAILED"},"each language must cover all scenario classes");
  const specialistRegression=makeTraining();
  const specialistRows=specialistRegression.prePostHoldoutEvaluation.specialist.comparisons.correctInterpretationAccuracy.perLanguage;
  specialistRows[0]={...specialistRows[0],after:specialistRows[0].before-0.01,delta:-0.01,trend:"degraded"};
  specialistRegression.prePostHoldoutEvaluation.specialist.comparisons.correctInterpretationAccuracy=makeMetric(specialistRows,"higher");
  assert.throws(()=>assertRuntime30PrePostNonRegression(specialistRegression,true),
    {code:"PREPOST_QUALITY_GATE_FAILED"},"specialist regressions must block checkpoint promotion");
});

test("requires complete, consistent subword evidence for all 30 base-language profiles",()=>{
  const baseLanguages=RUNTIME30_BASE_LANGUAGE_TAGS;
  const perLanguage=[...baseLanguages].reverse().map(languageTag=>({
    languageTag,observations:10,storedUniqueFeatures:3,retainedCheckpointFeatures:2
  }));
  const summary={
    languagesWithSubwordData:30,totalObservations:300,totalStoredUniqueFeatures:90,
    totalRetainedCheckpointFeatures:60,perLanguage
  };
  assert.equal(validateRuntime30SpecialistSubwordSummary(summary),true);
  assert.equal(validateRuntime30SpecialistSubwordSummary({
    ...summary,
    perLanguage:[...summary.perLanguage].reverse()
  }),true,"exact language coverage must not depend on deterministic summary sort order");
  assert.throws(()=>validateRuntime30SpecialistSubwordSummary({...summary,perLanguage:perLanguage.slice(1)}),
    {code:"SPECIALIST_SUBWORD_METRICS_INVALID"});
  assert.equal(validateRuntime30SpecialistSubwordSummary({
    ...summary,
    perLanguage:[perLanguage[1],perLanguage[0],...perLanguage.slice(2)]
  }),true,"swapping valid language rows must not invalidate the set");
  assert.throws(()=>validateRuntime30SpecialistSubwordSummary({...summary,totalObservations:299}),
    {code:"SPECIALIST_SUBWORD_METRICS_INVALID"});
  assert.throws(()=>validateRuntime30SpecialistSubwordSummary({...summary,perLanguage:[
    ...perLanguage.slice(0,29),{...perLanguage[29],languageTag:"xx"}
  ]}),{code:"SPECIALIST_SUBWORD_METRICS_INVALID"});
  assert.throws(()=>validateRuntime30SpecialistSubwordSummary({...summary,perLanguage:[
    ...perLanguage.slice(0,29),{...perLanguage[29],languageTag:perLanguage[0].languageTag}
  ]}),{code:"SPECIALIST_SUBWORD_METRICS_INVALID"});
  assert.throws(()=>validateRuntime30SpecialistSubwordSummary({...summary,perLanguage:[
    ...perLanguage.slice(0,29),{...perLanguage[29],retainedCheckpointFeatures:257}
  ]}),{code:"SPECIALIST_SUBWORD_METRICS_INVALID"});
});

test("private training needs only the private store URL and token; encryption key is derived automatically", async () => {
  assert.throws(() => readPrivateStoreConfig({}), { code: "PRIVATE_STORE_URL_MISSING" });
  assert.throws(
    () => readPrivateStoreConfig({ ...env, RUNTIME30_CHECKPOINT_STORE_TOKEN: "" }),
    { code: "PRIVATE_STORE_TOKEN_MISSING" },
  );
  const withoutManualKey = readPrivateStoreConfig({ ...env, RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: "" });
  const withMalformedManualKey = readPrivateStoreConfig({ ...env, RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: "invalid" });
  assert.equal(withoutManualKey.key.length, 32);
  assert.equal(withoutManualKey.encodedKey, withMalformedManualKey.encodedKey);
  assert.equal(withoutManualKey.keySource, "hkdf-derived-from-private-store-token");
  assert.deepEqual(deriveRuntime30CheckpointKey(env.RUNTIME30_CHECKPOINT_STORE_TOKEN), withoutManualKey.key);
  assert.throws(() => deriveRuntime30CheckpointKey("short"), { code: "PRIVATE_STORE_TOKEN_WEAK" });
});

test("private training performs an encrypted checkpoint push and verifies the pull round trip", async () => {
  let stored = null;
  let pullCount = 0;
  let pushCount = 0;
  let trainingArgs = [];
  const progressEvents = [];
  const result = await runRuntime30PrivateTrainingCycle(["--max-code-points=4000"], { ...env, RUNTIME30_REQUIRE_NEW_LEARNING: "true" }, {
    onProgress: event => progressEvents.push(event),
    pullImpl: async ({ outputPath }) => {
      pullCount++;
      if (stored === null) return Object.freeze({ found: false });
      const plaintext = decryptRuntime30Checkpoint(stored, key);
      await writeFile(outputPath, plaintext, { encoding: "utf8", flag: "wx", mode: 0o600 });
      return Object.freeze({ found: true, sha256: sha256(plaintext), bytes: Buffer.byteLength(plaintext, "utf8") });
    },
    trainImpl: async (args) => {
      trainingArgs = [...args];
      const output = args.find(value => value.startsWith("--output="))?.slice("--output=".length);
      assert.ok(output);
      const bundle = JSON.stringify({ schema: "runtime30-test-bundle/1", value: "private-checkpoint" });
      const envelope = encryptRuntime30PrivateCheckpoint(
        new TextEncoder().encode(bundle),
        Buffer.from(key, "base64"),
        "runtime30-checkpoint-bundle",
      );
      await writeFile(output.replace(/\.json$/u, ".checkpoint-bundle.enc.json"), JSON.stringify(envelope), { flag: "wx", mode: 0o600 });
      return {
        status: "trained-and-runtime-verified",
        trainingExecuted: true,
        engineTrainingExecuted: { statistical: true, neural: true, specialist: true },
        statisticalParameterDelta: parameterDelta(0),
        neuralParameterDelta: parameterDelta(12),
        specialistParameterDelta: parameterDelta(0),
        trainingKind: "fixture",
        languagesTrained: 30,
        authorizedSourceCount: 151,
        worksTrained: 149,
        worksTrainedThisCycle: 149,
        trainingSourceCount: 149,
        sourcesPerLanguage: { en: 12, es: 10, tr: 2 },
        trainingSourcesPerLanguage: { en: 11, es: 9, tr: 1 },
        trainingCodePointsByLanguage: { en: 300000, es: 250000, tr: 50000 },
        neuralTrainingLanguageCount: 1,
        neuralTrainingLanguagesWithNewData: ["en"],
        neuralTrainingByLanguage: [{ languageTag: "en", sourceCount: 1, documentCount: 3, codePoints: 80000 }],
        totalSampledCodePoints: 600000,
        recordsUsedForTraining: 12000,
        statisticalTrainingMode: "incremental-delta-merged",
        statisticalNewSourceCount: 4,
        neuralTrainingMode: "incremental-checkpoint-resume",
        neuralNewSourceCount: 4,
        neuralTrainingExamples: 40000,
        neuralTrainingCodePointsUsed: 80000,
        specialistTrainingMode: "full-corpus-rebuild-after-source-expansion",
        specialistCorpusPretrainingTrained: true,
        specialistCorpusCheckpointReused: false,
        specialistLanguagesTrained: 30,
        specialistDocumentsTrained: 1200,
        specialistSubwordTrainingSummary: {
          languagesWithSubwordData: 30,
          totalObservations: 30000,
          totalStoredUniqueFeatures: 9000,
          totalRetainedCheckpointFeatures: 6000,
          perLanguage: RUNTIME30_BASE_LANGUAGE_TAGS.map(languageTag=>({languageTag,observations:1000,storedUniqueFeatures:300,retainedCheckpointFeatures:200}))
        },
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
        encryptedArtifacts: [{ outputPath: "temporary-path" }],
      };
    },
    pushImpl: async ({ inputPath }) => {
      pushCount++;
      const plaintext = await readFile(inputPath, "utf8");
      stored = encryptRuntime30Checkpoint(plaintext, key);
      return Object.freeze({ uploaded: true, sha256: sha256(plaintext), bytes: Buffer.byteLength(plaintext, "utf8") });
    },
  });

  assert.equal(result.status, "trained-and-runtime-verified");
  assert.equal(result.languagesTrained, 30);
  assert.equal(result.encryptedArtifactCount, 1);
  assert.equal(Object.hasOwn(result, "encryptedArtifacts"), false);
  const trainingEvent = progressEvents.find(event => event.event === "training-summary-ready");
  assert.equal(trainingEvent?.authorizedSourceCount, 151);
  assert.equal(trainingEvent?.newLearningApplied, true, "the progress summary must match the acceptance gate when at least one executed engine changed parameters");
  assert.equal(trainingEvent?.worksTrained, 149);
  assert.equal(trainingEvent?.trainingSourceCount,149);
  assert.deepEqual(trainingEvent?.sourcesPerLanguage, { en: 12, es: 10, tr: 2 });
  assert.deepEqual(trainingEvent?.trainingSourcesPerLanguage, { en: 11, es: 9, tr: 1 });
  assert.deepEqual(trainingEvent?.trainingCodePointsByLanguage, { en: 300000, es: 250000, tr: 50000 });
  assert.equal(trainingEvent?.neuralTrainingLanguageCount, 1);
  assert.deepEqual(trainingEvent?.neuralTrainingLanguagesWithNewData, ["en"]);
  assert.equal(trainingEvent?.neuralTrainingByLanguage[0].codePoints, 80000);
  assert.equal(trainingEvent?.statisticalIndependentHoldoutLanguagesEvaluated, 30);
  assert.equal(trainingEvent?.neuralIndependentHoldoutLanguagesEvaluated, 30);
  assert.equal(trainingEvent?.totalSampledCodePoints, 600000);
  assert.equal(trainingEvent?.neuralTrainingMode, "incremental-checkpoint-resume");
  assert.equal(trainingEvent?.neuralNewSourceCount, 4);
  assert.equal(trainingEvent?.specialistCorpusPretrainingTrained, true);
  assert.equal(trainingEvent?.specialistSubwordTrainingSummary?.languagesWithSubwordData,30);
  assert.equal(trainingEvent?.specialistSubwordTrainingSummary?.totalObservations,30000);
  const persistenceEvent = progressEvents.find(event => event.event === "checkpoint-persistence-verified");
  assert.equal(persistenceEvent?.destination, "private-github-repository");
  assert.equal(persistenceEvent?.roundTripVerified, true);
  assert.equal(pullCount, 2);
  assert.equal(pushCount, 1);
  assert.equal(trainingArgs.some(value => value.startsWith("--resume-checkpoint-bundle=")), false);
  const storedPlaintext = decryptRuntime30Checkpoint(stored, key);
  assert.deepEqual(result.checkpointPersistence, {
    mode: "initial-private-checkpoint",
    encrypted: true,
    encryption: "AES-256-GCM",
    keyDerivation: "configured-encryption-secret",
    storageFallback: "private-github-repository",
    storageFallbackReason: null,
    storageFallbackStage: null,
    destinationPrivacyVerifiedByStore: true,
    persisted: true,
    roundTripVerified: true,
    sha256: sha256(storedPlaintext),
    bytes: Buffer.byteLength(storedPlaintext, "utf8"),
    plaintextCheckpointPersisted: false,
    publicArtifactsCreated: false,
  });
  const envelope = JSON.parse(stored);
  assert.equal(envelope.schema, "runtime30-encrypted-checkpoint-envelope/2");
});

test("private training resumes only from an authenticated encrypted checkpoint bundle", async () => {
  const previousBundle = JSON.stringify({ schema: "runtime30-test-bundle/1", generation: 1 });
  let stored = encryptRuntime30Checkpoint(previousBundle, key);
  let resumedPlaintext = null;
  const result = await runRuntime30PrivateTrainingCycle(["--max-code-points=4000"], env, {
    pullImpl: async ({ outputPath }) => {
      const plaintext = decryptRuntime30Checkpoint(stored, key);
      await writeFile(outputPath, plaintext, { encoding: "utf8", flag: "wx", mode: 0o600 });
      return Object.freeze({ found: true, sha256: sha256(plaintext), bytes: Buffer.byteLength(plaintext, "utf8") });
    },
    trainImpl: async (args) => {
      const resumeArg = args.find(value => value.startsWith("--resume-checkpoint-bundle="));
      assert.ok(resumeArg);
      const resumePath = resumeArg.slice("--resume-checkpoint-bundle=".length);
      const resumeEnvelope = JSON.parse(await readFile(resumePath, "utf8"));
      resumedPlaintext = Buffer.from(decryptRuntime30PrivateCheckpoint(
        resumeEnvelope, Buffer.from(key, "base64"), "runtime30-checkpoint-bundle",
      )).toString("utf8");
      const output = args.find(value => value.startsWith("--output="))?.slice("--output=".length);
      assert.ok(output);
      const nextBundle = JSON.stringify({ schema: "runtime30-test-bundle/1", generation: 2 });
      const envelope = encryptRuntime30PrivateCheckpoint(
        new TextEncoder().encode(nextBundle), Buffer.from(key, "base64"), "runtime30-checkpoint-bundle",
      );
      await writeFile(output.replace(/\.json$/u, ".checkpoint-bundle.enc.json"), JSON.stringify(envelope) + "\n", { flag: "wx", mode: 0o600 });
      return { status: "trained-and-runtime-verified", languagesTrained: 30, encryptedArtifacts: [] };
    },
    pushImpl: async ({ inputPath }) => {
      const plaintext = await readFile(inputPath, "utf8");
      stored = encryptRuntime30Checkpoint(plaintext, key);
      return Object.freeze({ uploaded: true, sha256: sha256(plaintext), bytes: Buffer.byteLength(plaintext, "utf8") });
    },
  });
  assert.equal(resumedPlaintext, previousBundle);
  assert.equal(result.checkpointPersistence.mode, "resumed-and-replaced");
  assert.equal(result.checkpointPersistence.roundTripVerified, true);
});


test("falls back to encrypted Actions cache on private-store authorization failure and resumes it next run", async () => {
  const staging = await mkdtemp(path.join(os.tmpdir(), "runtime30-actions-cache-test-"));
  const cachePath = path.join(staging, "checkpoint-bundle.enc.json");
  const cacheEnv = { ...env, RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: "", RUNTIME30_CHECKPOINT_CACHE_PATH: cachePath };
  const config = readPrivateStoreConfig(cacheEnv);
  let generation = 0;
  const train = async args => {
    if (generation > 0) {
      assert.ok(args.some(value => value.startsWith("--resume-checkpoint-bundle=")));
    }
    const output = args.find(value => value.startsWith("--output="))?.slice("--output=".length);
    assert.ok(output);
    const bundle = JSON.stringify({ schema: "runtime30-test-bundle/1", generation: ++generation });
    const envelope = encryptRuntime30PrivateCheckpoint(
      new TextEncoder().encode(bundle), config.key, "runtime30-checkpoint-bundle",
    );
    await writeFile(output.replace(/\.json$/u, ".checkpoint-bundle.enc.json"), JSON.stringify(envelope) + "\n", { flag: "wx", mode: 0o600 });
    return { status: "trained-and-runtime-verified", languagesTrained: 30, encryptedArtifacts: [] };
  };
  const unauthorized = async () => {
    const error=new Error("Private checkpoint repository verification failed with HTTP 401.");
    error.httpStatus=401;
    error.checkpointStage="github-repository-metadata-read";
    throw error;
  };
  try {
    const first = await runRuntime30PrivateTrainingCycle(["--max-code-points=4000"], cacheEnv, {
      pullImpl: unauthorized, pushImpl: unauthorized, trainImpl: train,
    });
    assert.equal(first.checkpointPersistence.storageFallback, "encrypted-actions-cache");
    assert.equal(first.checkpointPersistence.storageFallbackReason, "remote-push-http-401");
    assert.equal(first.checkpointPersistence.storageFallbackStage, "github-repository-metadata-read");
    assert.equal(first.checkpointPersistence.destinationPrivacyVerifiedByStore, false);
    assert.equal(first.checkpointPersistence.roundTripVerified, true);
    const cachedEnvelope = await readFile(cachePath, "utf8");
    assert.equal(JSON.parse(cachedEnvelope).algorithm, "AES-256-GCM");

    const second = await runRuntime30PrivateTrainingCycle(["--max-code-points=4000"], cacheEnv, {
      pullImpl: unauthorized, pushImpl: unauthorized, trainImpl: train,
    });
    assert.equal(second.checkpointPersistence.mode, "resumed-and-replaced");
    assert.equal(second.checkpointPersistence.storageFallback, "encrypted-actions-cache");
    assert.equal(second.checkpointPersistence.storageFallbackReason, "remote-push-http-401");
    assert.equal(second.checkpointPersistence.storageFallbackStage, "github-repository-metadata-read");
    assert.equal(second.checkpointPersistence.roundTripVerified, true);
    assert.equal(generation, 2);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
});

test("specialist distributional holdout measures independent 30-language transfer without claiming Gold correctness",()=>{
  const tags=RUNTIME30_BASE_LANGUAGE_TAGS;
  const common="The quiet river carries a bright boat across the narrow wooden bridge before sunset. Workers check the harbour signal and record each change in a careful notebook.";
  const baselineDocuments=[];
  const candidateDocuments=[];
  const holdoutDocuments=[];
  const baselineSources=[];
  const candidateSources=[];
  for(const languageTag of tags){
    const firstSource=languageTag+"-training-work-a";
    const secondSource=languageTag+"-training-work-b";
    const holdoutSource=languageTag+"-independent-holdout";
    const first={sourceId:firstSource,languageTag,text:common+" First source for "+languageTag+"."};
    const second={sourceId:secondSource,languageTag,text:common+" Second source for "+languageTag+"."};
    baselineDocuments.push(first);
    candidateDocuments.push(first,second);
    holdoutDocuments.push({
      sourceId:holdoutSource,
      languageTag,
      text:common+" Independent source for "+languageTag+"."
    });
    baselineSources.push({languageTag,sourceId:firstSource});
    candidateSources.push(
      {languageTag,sourceId:firstSource},
      {languageTag,sourceId:secondSource}
    );
  }
  const baselineCheckpoint=trainRuntime30SpecialistCorpusProfiles(baselineDocuments);
  const candidateCheckpoint=trainRuntime30SpecialistCorpusProfiles(candidateDocuments);
  const selectedBootstrap=selectRuntime30SpecialistSingleSourceBaselineDocuments(candidateDocuments);
  assert.equal(selectedBootstrap.length,tags.length);
  assert.equal(new Set(selectedBootstrap.map(item=>item.languageTag)).size,tags.length);
  assert.equal(new Set(selectedBootstrap.map(item=>item.sourceId)).size,tags.length);
  const evaluation=evaluateRuntime30SpecialistDistributionalHoldout({
    baselineCheckpoint,
    candidateCheckpoint,
    holdoutDocuments,
    baselineTrainingSources:baselineSources,
    candidateTrainingSources:candidateSources,
    baselineKind:"bootstrap-one-source-per-language"
  });
  assert.equal(evaluation.status,"comparable");
  assert.equal(evaluation.evaluationKind,"independent-source-distributional-generalization");
  assert.equal(evaluation.languagesCompared,30);
  assert.equal(evaluation.independentSourceCount,30);
  assert.equal(evaluation.trainingSourceOverlapCount,0);
  assert.equal(evaluation.layerCount,9);
  assert.equal(evaluation.goldValidation,false);
  assert.equal(evaluation.correctInterpretationAccuracy,null);
  assert.equal(evaluation.independentSourcesPerLanguage.length,30);
  for(const row of evaluation.independentSourcesPerLanguage){
    assert.equal(row.layers.length,9,row.languageTag);
    assert.match(row.inputSha256,/^[a-f0-9]{64}$/u);
    assert.ok(row.layers.every(layer=>layer.observedFeatureCount>0),row.languageTag);
  }
  assert.throws(()=>evaluateRuntime30SpecialistDistributionalHoldout({
    baselineCheckpoint,candidateCheckpoint,holdoutDocuments,
    baselineTrainingSources:baselineSources,
    candidateTrainingSources:[...candidateSources,{languageTag:"en",sourceId:"en-independent-holdout"}],
    baselineKind:"bootstrap-one-source-per-language"
  }),{code:"SPECIALIST_DISTRIBUTIONAL_EVALUATION_INVALID"});
  const changedVersionOfTrainingWork=holdoutDocuments.map(item=>item.languageTag==="en"
    ? {...item,sourceId:"en-training-work-a",sourceVersionId:"new-version-hash-for-same-work"}
    : item);
  assert.throws(()=>evaluateRuntime30SpecialistDistributionalHoldout({
    baselineCheckpoint,candidateCheckpoint,holdoutDocuments:changedVersionOfTrainingWork,
    baselineTrainingSources:baselineSources,
    candidateTrainingSources:candidateSources,
    baselineKind:"bootstrap-one-source-per-language"
  }),{code:"SPECIALIST_DISTRIBUTIONAL_EVALUATION_INVALID"},
  "a different version hash cannot make an already-trained work an independent holdout");
});

test("distributional specialist pre/post evidence uses its own non-Gold gate and rejects source overlap or regression",()=>{
  const tags=RUNTIME30_BASE_LANGUAGE_TAGS;
  const sourceRows=tags.map(languageTag=>({
    languageTag,sourceId:"independent-"+languageTag,inputSha256:"a".repeat(64),
    holdoutCodePoints:1200,layerCount:9,
    layers:["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","cultural-pragmatics","idioms","ambiguity"].map(layer=>({
      layer,observedFeatureCount:10,beforeMatchedFeatureCount:2,afterMatchedFeatureCount:2,
      beforeFeatureCoverage:0.2,afterFeatureCoverage:0.2,
      beforeCrossSourceMatchedFeatureCount:1,afterCrossSourceMatchedFeatureCount:1,
      beforeCrossSourceFeatureCoverage:0.1,afterCrossSourceFeatureCoverage:0.1
    }))
  }));
  const makeMetric=(delta=0, direction="higher", baseline=0.2)=>{
    const perLanguage=tags.map(languageTag=>({
      languageTag,before:baseline,after:baseline+delta,delta,
      trend:delta===0?"unchanged":direction==="higher"?"improved":"degraded"
    }));
    return {
      metricKey:"coverage",direction,languagesCompared:30,
      meanBefore:baseline,meanAfter:baseline+delta,meanDelta:delta,
      improvedLanguages:delta>0?30:0,degradedLanguages:delta<0?30:0,
      unchangedLanguages:delta===0?30:0,perLanguage
    };
  };
  const evaluation={
    status:"comparable",
    evaluationKind:"independent-source-distributional-generalization",
    promotionScope:"private-self-supervised-distributional-pretraining-only",
    baselineKind:"bootstrap-one-source-per-language",
    languagesCompared:30,completeLanguageCoverage:true,
    independentSourceCount:30,trainingSourceOverlapCount:0,layerCount:9,
    independentSourcesPerLanguage:sourceRows,
    comparisons:{
      independentFeatureCoverage:makeMetric(0,"higher",0.2),
      independentCrossSourceFeatureCoverage:makeMetric(0,"higher",0.1)
    },
    goldValidation:false,humanReviewed:false,correctnessAccuracy:null,
    correctInterpretationAccuracy:null
  };
  const makeMetricRows=(delta,direction,baseline=direction==="lower"?2:0.2)=>tags.map(languageTag=>({
    languageTag,before:baseline,after:baseline+delta,delta
  }));
  const summarise=(rows,direction)=>{
    const improved=rows.filter(row=>direction==="higher"?row.delta>0:row.delta<0).length;
    const degraded=rows.filter(row=>direction==="higher"?row.delta<0:row.delta>0).length;
    return {
      meanDelta:rows.reduce((sum,row)=>sum+row.delta,0)/30,
      improvedLanguages:improved,degradedLanguages:degraded,
      unchangedLanguages:30-improved-degraded,perLanguage:rows
    };
  };
  const training={
    trainingExecuted:true,
    engineTrainingExecuted:{statistical:true,neural:true,specialist:true},
    statisticalParameterDelta:parameterDelta(1),
    neuralParameterDelta:parameterDelta(1),
    specialistParameterDelta:parameterDelta(1),
    specialistTrainingMode:"full-corpus-rebuild-after-source-expansion",
    trainingSourcesPerLanguage:Object.fromEntries(tags.map(tag=>[tag,3])),
    prePostHoldoutEvaluation:{
      statistical:{
        status:"comparable",languagesCompared:30,completeLanguageCoverage:true,
        scope:"same current complete-work holdout; orthographic ranking of 30 language profiles only",
        comparisons:{
          correctTop1:summarise(makeMetricRows(0.01,"higher"),"higher"),
          correctTop3:summarise(makeMetricRows(0,"higher"),"higher"),
          expectedLanguageScore:summarise(makeMetricRows(0.01,"higher",-4),"higher"),
          expectedLanguageScoreGap:summarise(makeMetricRows(0.01,"higher",0.5),"higher")
        }
      },
      neural:{
        status:"comparable",languagesCompared:30,completeLanguageCoverage:true,
        scope:"same independent works and exact shared output-vocabulary intersection; next-codepoint prediction only",
        comparisons:{
          meanNegativeLogLikelihood:summarise(makeMetricRows(-0.01,"lower"),"lower"),
          nextCodePointTop1Accuracy:summarise(makeMetricRows(0,"higher"),"higher")
        }
      },
      specialist:evaluation
    }
  };
  assert.equal(assertRuntime30PrePostNonRegression(training,true),true);
  const flatTargetFit=structuredClone(training);
  flatTargetFit.prePostHoldoutEvaluation.statistical.comparisons.expectedLanguageScore=
    summarise(makeMetricRows(0,"higher",-4),"higher");
  flatTargetFit.prePostHoldoutEvaluation.statistical.comparisons.expectedLanguageScoreGap=
    summarise(makeMetricRows(0,"higher",0.5),"higher");
  assert.throws(()=>assertRuntime30PrePostNonRegression(flatTargetFit,true),
    {code:"PREPOST_QUALITY_GATE_FAILED"},
    "general Top-1 gains cannot accept changed statistical parameters when target-fit score and margin are both flat");
  const leaked=structuredClone(training);
  leaked.prePostHoldoutEvaluation.specialist.trainingSourceOverlapCount=1;
  assert.throws(()=>assertRuntime30PrePostNonRegression(leaked,true),{code:"PREPOST_QUALITY_GATE_FAILED"});
  const missingLayer=structuredClone(training);
  missingLayer.prePostHoldoutEvaluation.specialist.independentSourcesPerLanguage[0].layers.pop();
  assert.throws(()=>assertRuntime30PrePostNonRegression(missingLayer,true),{code:"PREPOST_QUALITY_GATE_FAILED"});
  const inconsistentFeatureCount=structuredClone(training);
  inconsistentFeatureCount.prePostHoldoutEvaluation.specialist.independentSourcesPerLanguage[0].layers[0].afterMatchedFeatureCount=3;
  assert.throws(()=>assertRuntime30PrePostNonRegression(inconsistentFeatureCount,true),{code:"PREPOST_QUALITY_GATE_FAILED"},
    "matched features cannot exceed the independently observed feature count");
  const inconsistentRatio=structuredClone(training);
  inconsistentRatio.prePostHoldoutEvaluation.specialist.independentSourcesPerLanguage[0].layers[0].afterFeatureCoverage=0.3;
  assert.throws(()=>assertRuntime30PrePostNonRegression(inconsistentRatio,true),{code:"PREPOST_QUALITY_GATE_FAILED"},
    "reported feature coverage must be exactly reconciled with integer match counts");
  const inconsistentSummary=structuredClone(training);
  inconsistentSummary.prePostHoldoutEvaluation.specialist.comparisons.independentFeatureCoverage.perLanguage[0].after=0.3;
  assert.throws(()=>assertRuntime30PrePostNonRegression(inconsistentSummary,true),{code:"PREPOST_QUALITY_GATE_FAILED"},
    "per-language aggregates must reconcile with the nine independently measured layers");
  const specialistOnly=structuredClone(training);
  specialistOnly.engineTrainingExecuted={statistical:false,neural:false,specialist:true};
  specialistOnly.statisticalParameterDelta=parameterDelta(0);
  specialistOnly.neuralParameterDelta=parameterDelta(0);
  specialistOnly.specialistParameterDelta=parameterDelta(1);
  assert.throws(()=>assertRuntime30PrePostNonRegression(specialistOnly,true),
    {code:"PREPOST_QUALITY_GATE_FAILED"},
    "specialist distributional feature changes without Gold correctness cannot be accepted as linguistic learning");

  const regressed=structuredClone(training);
  regressed.prePostHoldoutEvaluation.specialist.comparisons.independentCrossSourceFeatureCoverage=
    summarise(makeMetricRows(-0.01,"higher",0.1),"higher");
  assert.throws(()=>assertRuntime30PrePostNonRegression(regressed,true),{code:"PREPOST_QUALITY_GATE_FAILED"});
});
