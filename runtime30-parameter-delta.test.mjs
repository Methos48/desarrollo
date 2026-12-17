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
test("independent acceptance requires parameter change and comparable full-coverage independent holdout gain",()=>{
  const baseline=neural(),candidate=neural({languageEmbeddings:baseline.languageEmbeddings.map((v,i)=>i===0?0.1:v)});
  const neuralDelta=measureRuntime30NeuralParameterDelta(baseline,candidate);
  const statistical=measureRuntime30StatisticalParameterDelta(stat(),stat({l00:{[hash("1")]:1}}));
  const specialistDelta=measureRuntime30SpecialistParameterDelta(specialist(),specialist({l00:{syntax:[{keyHash:hash("1"),occurrences:1,documentSupport:1,sourceSupport:1}]}}));
  const neutral=languages.map(languageTag=>({languageTag,delta:0}));
  const result=summarizeRuntime30AcceptedLearning({neural:neuralDelta,statistical,specialist:specialistDelta},{
    neural:{
      status:"comparable",completeLanguageCoverage:true,languagesCompared:30,
      scope:"same independent works and exact shared output-vocabulary intersection; next-codepoint prediction only",
      comparisons:{
        meanNegativeLogLikelihood:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?-0.2:0}))},
        nextCodePointTop1Accuracy:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?0.05:0}))}
      }
    },
    statistical:{
      status:"comparable",completeLanguageCoverage:true,languagesCompared:30,
      scope:"same current complete-work holdout; orthographic ranking of 30 language profiles only",
      comparisons:{
        correctTop1:{perLanguage:neutral},
        correctTop3:{perLanguage:neutral},
        expectedLanguageScore:{perLanguage:neutral.map(row=>({...row,before:-4,after:-4+(row.languageTag==="l00"?0.15:0),delta:row.languageTag==="l00"?0.15:0}))},
        expectedLanguageScoreGap:{perLanguage:neutral.map(row=>({...row,before:-0.5,after:-0.5+(row.languageTag==="l00"?0.1:0),delta:row.languageTag==="l00"?0.1:0}))}
      }
    }
  },Object.fromEntries(languages.map(tag=>[tag,2])));
  assert.deepEqual(result.acceptedLanguageTags,["l00"]);assert.equal(result.acceptedLanguageCount,1);assert.equal(result.acceptedCoveragePercent,3.33);
  assert.equal(result.specialist.independentlyAccepted,false);
});


test("statistical acceptance requires independent target-profile gain and rejects any target-fit regression",()=>{
  const statistical=measureRuntime30StatisticalParameterDelta(stat(),stat({l00:{[hash("1")]:1}}));
  const neutral=languages.map(languageTag=>({languageTag,before:-4,after:-4,delta:0}));
  const evaluation={
    statistical:{
      status:"comparable",completeLanguageCoverage:true,languagesCompared:30,
      scope:"same current complete-work holdout; orthographic ranking of 30 language profiles only",
      comparisons:{
        correctTop1:{perLanguage:neutral},
        correctTop3:{perLanguage:neutral},
        expectedLanguageScore:{perLanguage:neutral.map(row=>({...row,after:row.before+(row.languageTag==="l00"?0.05:0),delta:row.languageTag==="l00"?0.05:0}))},
        expectedLanguageScoreGap:{perLanguage:neutral.map(row=>({...row,before:-0.2,after:-0.2+(row.languageTag==="l00"?0.03:0),delta:row.languageTag==="l00"?0.03:0}))}
      }
    }
  };
  const sources=Object.fromEntries(languages.map(tag=>[tag,2]));
  const parameters={statistical,neural:measureRuntime30NeuralParameterDelta(neural(),neural())};
  const accepted=summarizeRuntime30AcceptedLearning(parameters,evaluation,sources);
  assert.deepEqual(accepted.acceptedLanguageTags,["l00"]);

  const regressed=structuredClone(evaluation);
  const gap=regressed.statistical.comparisons.expectedLanguageScoreGap.perLanguage.find(row=>row.languageTag==="l00");
  gap.after=gap.before-0.01;gap.delta=-0.01;gap.trend="degraded";
  assert.deepEqual(summarizeRuntime30AcceptedLearning(parameters,regressed,sources).acceptedLanguageTags,[]);
});

test("metrics without an explicitly comparable independent full-coverage holdout are never accepted",()=>{
  const before=neural(),after=neural();after.languageEmbeddings[0]=0.1;
  const neuralDelta=measureRuntime30NeuralParameterDelta(before,after);
  const neutral=languages.map(languageTag=>({languageTag,delta:0}));
  const metricsOnly={
    neural:{comparisons:{
      meanNegativeLogLikelihood:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?-0.2:0}))},
      nextCodePointTop1Accuracy:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?0.05:0}))}
    }},
    statistical:{comparisons:{correctTop1:{perLanguage:neutral},correctTop3:{perLanguage:neutral}}}
  };
  const result=summarizeRuntime30AcceptedLearning({
    neural:neuralDelta,statistical:measureRuntime30StatisticalParameterDelta(stat(),stat()),
    specialist:measureRuntime30SpecialistParameterDelta(specialist(),specialist())
  },metricsOnly,Object.fromEntries(languages.map(tag=>[tag,2])));
  assert.deepEqual(result.acceptedLanguageTags,[]);
  assert.equal(result.acceptedLanguageCount,0);
});

test("neural acceptance rejects different checkpoint vocabularies and partial language coverage",()=>{
  const before=neural(),after=neural();after.languageEmbeddings[0]=0.1;
  const neuralDelta=measureRuntime30NeuralParameterDelta(before,after);
  const neutral=languages.map(languageTag=>({languageTag,delta:0}));
  const neuralEvaluation={
    status:"comparable",completeLanguageCoverage:true,languagesCompared:30,
    scope:"same independent works; checkpoint-specific vocabulary (not directly comparable)",
    comparisons:{
      meanNegativeLogLikelihood:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?-0.2:0}))},
      nextCodePointTop1Accuracy:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?0.05:0}))}
    }
  };
  const parameters={
    neural:neuralDelta,statistical:measureRuntime30StatisticalParameterDelta(stat(),stat()),
    specialist:measureRuntime30SpecialistParameterDelta(specialist(),specialist())
  };
  const sources=Object.fromEntries(languages.map(tag=>[tag,2]));
  const differentVocabulary=summarizeRuntime30AcceptedLearning(parameters,{neural:neuralEvaluation},sources);
  assert.deepEqual(differentVocabulary.acceptedLanguageTags,[]);
  const partial=summarizeRuntime30AcceptedLearning(parameters,{neural:{
    ...neuralEvaluation,
    scope:"same independent works and exact shared output-vocabulary intersection; next-codepoint prediction only",
    completeLanguageCoverage:false
  }},sources);
  assert.deepEqual(partial.acceptedLanguageTags,[]);
});

test("learning acceptance requires at least two distinct training works for that language",()=>{
  const before=neural(),after=neural();after.languageEmbeddings[0]=0.1;
  const neuralDelta=measureRuntime30NeuralParameterDelta(before,after);
  const neutral=languages.map(languageTag=>({languageTag,delta:0}));
  const evaluation={
    neural:{
      status:"comparable",completeLanguageCoverage:true,languagesCompared:30,
      scope:"same independent works and exact shared output-vocabulary intersection; next-codepoint prediction only",
      comparisons:{
        meanNegativeLogLikelihood:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?-0.2:0}))},
        nextCodePointTop1Accuracy:{perLanguage:neutral.map(row=>({...row,delta:row.languageTag==="l00"?0.05:0}))}
      }
    }
  };
  const result=summarizeRuntime30AcceptedLearning({
    neural:neuralDelta,statistical:measureRuntime30StatisticalParameterDelta(stat(),stat()),
    specialist:measureRuntime30SpecialistParameterDelta(specialist(),specialist())
  },evaluation,{...Object.fromEntries(languages.map(tag=>[tag,2])),l00:1});
  assert.deepEqual(result.acceptedLanguageTags,[]);
});
