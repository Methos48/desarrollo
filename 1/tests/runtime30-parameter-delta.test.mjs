import assert from "node:assert/strict";
import test from "node:test";
import {
  measureRuntime30NeuralParameterDelta,
  measureRuntime30StatisticalParameterDelta,
  measureRuntime30SpecialistParameterDelta,
  summarizeRuntime30AcceptedLearning
} from "../scripts/runtime30-parameter-delta.mjs";
const languages=Array.from({length:30},(_,i)=>"l"+String(i).padStart(2,"0"));
const hash=d=>String(d).repeat(64);
function neural(overrides={}){const tags=[...languages];return {schema:"runtime30-neural/1",contextWindowSize:8,embeddingSize:2,languageTags:tags,vocabulary:["a","b","<unk>"],embeddings:Array(6).fill(0),languageEmbeddings:Array(60).fill(0),positionEmbeddings:Array(16).fill(0),outputWeights:Array(6).fill(0),outputBias:[0,0,0],training:{},...overrides};}
function stat(counts={}){return {languages:languages.map(languageBase=>({languageBase,orders:{"1":{countsBySha256:counts[languageBase]??{}},"2":{countsBySha256:{}},"3":{countsBySha256:{}}}}))};}
function specialist(features={}){return {languages:languages.map(languageTag=>({languageTag,layers:Object.fromEntries(["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","cultural-pragmatics","idioms","ambiguity"].map(layer=>[layer,{features:features[languageTag]?.[layer]??[]}]))}))};}
test("neural delta counts exact changed tensor scalars per language",()=>{
  const before=neural(),after=neural();after.languageEmbeddings[0]=0.25;after.languageEmbeddings[1]=-0.5;after.languageEmbeddings[4]=0.125;
  const delta=measureRuntime30NeuralParameterDelta(before,after);
  assert.equal(delta.changedParameterCount,3);assert.equal(delta.changedLanguageCount,2);
  assert.deepEqual(delta.changedLanguageTags,["l00","l02"]);
  assert.equal(delta.perLanguage.find(row=>row.languageTag==="l01").changedParameterCount,0);
});
function snapshotFixture(){
  const l2=Math.sqrt(0.125);
  const perTensor=[
    {tensor:"embeddings",parameterCount:9,changedParameterCount:0,totalAbsoluteDelta:0,l2Delta:0,maxAbsoluteDelta:0},
    {tensor:"languageEmbeddings",parameterCount:90,changedParameterCount:2,totalAbsoluteDelta:0.5,l2Delta:l2,maxAbsoluteDelta:0.25},
    {tensor:"positionEmbeddings",parameterCount:24,changedParameterCount:0,totalAbsoluteDelta:0,l2Delta:0,maxAbsoluteDelta:0},
    {tensor:"outputWeights",parameterCount:9,changedParameterCount:0,totalAbsoluteDelta:0,l2Delta:0,maxAbsoluteDelta:0},
    {tensor:"outputBias",parameterCount:3,changedParameterCount:0,totalAbsoluteDelta:0,l2Delta:0,maxAbsoluteDelta:0}
  ];
  const perLanguage=languages.map((languageTag,i)=>({
    languageTag,parameterCount:3,changedParameterCount:i===0?2:0,
    totalAbsoluteDelta:i===0?0.5:0,l2Delta:i===0?l2:0
  }));
  return {
    method:"pre-post-sgd-tensor-snapshot",parameterCount:135,changedParameterCount:2,
    totalAbsoluteDelta:0.5,l2Delta:l2,perTensor,perLanguage
  };
}
function measureSnapshot(snapshot){
  const candidate=neural({
    embeddingSize:3,languageEmbeddings:Array(90).fill(0),
    training:{parameterUpdateSummary:snapshot}
  });
  return measureRuntime30NeuralParameterDelta(neural(),candidate);
}
test("neural measurement accepts a complete internally consistent pre/post-SGD snapshot",()=>{
  const delta=measureSnapshot(snapshotFixture());
  assert.equal(delta.comparisonBasis,"pre-post-sgd-tensor-snapshot");
  assert.equal(delta.changedParameterCount,2);
  assert.deepEqual(delta.changedLanguageTags,["l00"]);
  assert.equal(delta.perLanguage.length,30);
});
test("neural measurement rejects fabricated or internally inconsistent SGD snapshots",()=>{
  const mutations=[
    snapshot=>{snapshot.perLanguage[29].languageTag=snapshot.perLanguage[0].languageTag;},
    snapshot=>{snapshot.changedParameterCount++;},
    snapshot=>{snapshot.totalAbsoluteDelta+=1;},
    snapshot=>{snapshot.perTensor[0].tensor="languageEmbeddings";},
    snapshot=>{
      const row=snapshot.perTensor.find(item=>item.tensor==="languageEmbeddings");
      row.totalAbsoluteDelta=0;row.l2Delta=0;row.maxAbsoluteDelta=0;
      snapshot.perLanguage[0].totalAbsoluteDelta=0;snapshot.perLanguage[0].l2Delta=0;
    },
    snapshot=>{snapshot.perLanguage[0].parameterCount=2;}
  ];
  for(const mutate of mutations){
    const snapshot=structuredClone(snapshotFixture());
    mutate(snapshot);
    const delta=measureSnapshot(snapshot);
    assert.equal(delta.status,"unverifiable");
    assert.equal(delta.changedParameterCount,0);
    assert.deepEqual(delta.changedLanguageTags,[]);
  }
});
test("statistical delta counts hashed n-gram parameters, not source/record metadata",()=>{
  const before=stat({l00:{[hash("1")]:2,[hash("2")]:3}});
  const after=stat({l00:{[hash("1")]:5,[hash("2")]:3,[hash("3")]:1}});
  const delta=measureRuntime30StatisticalParameterDelta(before,after);
  assert.equal(delta.changedParameterCount,2);assert.deepEqual(delta.changedLanguageTags,["l00"]);
  const row=delta.perLanguage.find(item=>item.languageTag==="l00");assert.equal(row.addedFeatureCount,1);assert.equal(row.totalAbsoluteCountDelta,4);
});
test("specialist delta counts changed feature occurrence and support parameters across layers",()=>{
  const before=specialist({l00:{morphology:[{keyHash:hash("1"),occurrences:10,documentSupport:2,sourceSupport:1}]}});
  const after=specialist({l00:{morphology:[{keyHash:hash("1"),occurrences:12,documentSupport:2,sourceSupport:2},{keyHash:hash("2"),occurrences:3,documentSupport:1,sourceSupport:1}]}});
  const delta=measureRuntime30SpecialistParameterDelta(before,after),row=delta.perLanguage.find(item=>item.languageTag==="l00");
  assert.equal(row.changedFeatureCount,2);assert.equal(row.changedParameterCount,5);assert.deepEqual(delta.changedLanguageTags,["l00"]);
});
test("independent acceptance requires parameter change and holdout gain without paired regression",()=>{
  const baseline=neural(),candidate=neural({languageEmbeddings:baseline.languageEmbeddings.map((v,i)=>i===0?0.1:v)});
  const neuralDelta=measureRuntime30NeuralParameterDelta(baseline,candidate);
  const statistical=measureRuntime30StatisticalParameterDelta(stat(),stat({l00:{[hash("1")]:1}}));
  const specialistDelta=measureRuntime30SpecialistParameterDelta(specialist(),specialist({l00:{syntax:[{keyHash:hash("1"),occurrences:1,documentSupport:1,sourceSupport:1}]}}));
  const neutral=languages.map(languageTag=>({languageTag,delta:0}));
  const result=summarizeRuntime30AcceptedLearning({neural:neuralDelta,statistical,specialist:specialistDelta},{
    neural:{comparisons:{meanNegativeLogLikelihood:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?-0.2:0}))},nextCodePointTop1Accuracy:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?0.05:0}))}}},
    statistical:{comparisons:{correctTop1:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?0.1:0}))},correctTop3:{perLanguage:neutral}}}
  });
  assert.deepEqual(result.acceptedLanguageTags,["l00"]);assert.equal(result.acceptedLanguageCount,1);assert.equal(result.acceptedCoveragePercent,3.33);
  assert.equal(result.specialist.independentlyAccepted,false);
});
