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
test("neural measurement falls back to validated pre/post-SGD snapshot for incompatible vocabularies",()=>{
  const perTensor=["embeddings","languageEmbeddings","positionEmbeddings","outputWeights","outputBias"].map(tensor=>({tensor,parameterCount:4,changedParameterCount:tensor==="languageEmbeddings"?2:0,totalAbsoluteDelta:tensor==="languageEmbeddings"?0.5:0,l2Delta:tensor==="languageEmbeddings"?0.4:0}));
  const snapshot={method:"pre-post-sgd-tensor-snapshot",parameterCount:20,changedParameterCount:2,totalAbsoluteDelta:0.5,l2Delta:0.4,perTensor,perLanguage:languages.map((languageTag,i)=>({languageTag,parameterCount:2,changedParameterCount:i===0?2:0,totalAbsoluteDelta:i===0?0.5:0,l2Delta:i===0?0.4:0}))};
  const candidate=neural({embeddingSize:3,training:{parameterUpdateSummary:snapshot}});
  const delta=measureRuntime30NeuralParameterDelta(neural(),candidate);
  assert.equal(delta.comparisonBasis,"pre-post-sgd-tensor-snapshot");assert.equal(delta.changedParameterCount,2);assert.deepEqual(delta.changedLanguageTags,["l00"]);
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
