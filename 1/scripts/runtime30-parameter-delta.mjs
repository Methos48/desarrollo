import { RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE } from "./runtime30-training-source-diversity.mjs";
const NEURAL_TENSORS = Object.freeze(["embeddings","languageEmbeddings","positionEmbeddings","outputWeights","outputBias"]);
const SPECIALIST_LAYERS = Object.freeze(["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","cultural-pragmatics","idioms","ambiguity"]);
const SPECIALIST_FIELDS = Object.freeze(["occurrences","documentSupport","sourceSupport"]);
const invalid = message => { throw Object.assign(new Error(message), {code:"RUNTIME30_PARAMETER_DELTA_INVALID"}); };
const ordinal = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const total = (rows,key) => rows.reduce((sum,row)=>sum+row[key],0);
const freezeRows = rows => Object.freeze(rows.map(row=>Object.freeze(row)));
function compareArrays(before,after,name) {
  if(!Array.isArray(before)||!Array.isArray(after)||before.length!==after.length) invalid("Incompatible tensor arrays: "+name);
  let changedParameterCount=0,totalAbsoluteDelta=0,squaredDelta=0,maxAbsoluteDelta=0;
  for(let i=0;i<before.length;i++){
    const a=before[i],b=after[i];
    if(!Number.isFinite(a)||!Number.isFinite(b)) invalid("Non-finite parameter in tensor: "+name);
    const delta=b-a,absolute=Math.abs(delta);
    if(delta!==0)changedParameterCount++;
    totalAbsoluteDelta+=absolute;squaredDelta+=delta*delta;
    if(absolute>maxAbsoluteDelta)maxAbsoluteDelta=absolute;
  }
  return Object.freeze({tensor:name,parameterCount:before.length,changedParameterCount,totalAbsoluteDelta,l2Delta:Math.sqrt(squaredDelta),maxAbsoluteDelta});
}
function compatibleNeural(before,after) {
  return Boolean(before&&after&&before.schema===after.schema&&before.embeddingSize===after.embeddingSize&&
    before.contextWindowSize===after.contextWindowSize&&JSON.stringify(before.languageTags)===JSON.stringify(after.languageTags)&&
    JSON.stringify(before.vocabulary)===JSON.stringify(after.vocabulary)&&NEURAL_TENSORS.every(key=>
      Array.isArray(before[key])&&Array.isArray(after[key])&&before[key].length===after[key].length));
}
function approximatelyEqual(a,b) {
  return Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(a),Math.abs(b));
}
function validDeltaRow(row,includeMaximum=false) {
  return Boolean(row&&Number.isSafeInteger(row.parameterCount)&&row.parameterCount>0&&
    Number.isSafeInteger(row.changedParameterCount)&&row.changedParameterCount>=0&&
    row.changedParameterCount<=row.parameterCount&&
    Number.isFinite(row.totalAbsoluteDelta)&&row.totalAbsoluteDelta>=0&&
    Number.isFinite(row.l2Delta)&&row.l2Delta>=0&&
    (!includeMaximum||(Number.isFinite(row.maxAbsoluteDelta)&&row.maxAbsoluteDelta>=0))&&
    (row.changedParameterCount===0
      ?row.totalAbsoluteDelta===0&&row.l2Delta===0&&(!includeMaximum||row.maxAbsoluteDelta===0)
      :row.totalAbsoluteDelta>0&&(!includeMaximum||row.maxAbsoluteDelta>0)));
}
function validSnapshot(snapshot,tags,embeddingSize) {
  if(!snapshot||snapshot.method!=="pre-post-sgd-tensor-snapshot"||
    !Array.isArray(tags)||tags.length!==30||new Set(tags).size!==30||
    !Number.isSafeInteger(embeddingSize)||embeddingSize<1||
    !Number.isSafeInteger(snapshot.parameterCount)||snapshot.parameterCount<1||
    !Number.isSafeInteger(snapshot.changedParameterCount)||snapshot.changedParameterCount<0||
    snapshot.changedParameterCount>snapshot.parameterCount||
    !Number.isFinite(snapshot.totalAbsoluteDelta)||snapshot.totalAbsoluteDelta<0||
    !Number.isFinite(snapshot.l2Delta)||snapshot.l2Delta<0||
    !Array.isArray(snapshot.perTensor)||snapshot.perTensor.length!==NEURAL_TENSORS.length||
    !Array.isArray(snapshot.perLanguage)||snapshot.perLanguage.length!==tags.length)return false;

  const tensors=new Map();
  for(const row of snapshot.perTensor){
    if(!validDeltaRow(row,true)||!NEURAL_TENSORS.includes(row.tensor)||tensors.has(row.tensor))return false;
    tensors.set(row.tensor,row);
  }
  if(tensors.size!==NEURAL_TENSORS.length||NEURAL_TENSORS.some(name=>!tensors.has(name)))return false;

  const languageRows=new Map();
  for(const row of snapshot.perLanguage){
    if(!validDeltaRow(row)||!tags.includes(row.languageTag)||languageRows.has(row.languageTag)||
      row.parameterCount!==embeddingSize)return false;
    languageRows.set(row.languageTag,row);
  }
  if(languageRows.size!==tags.length||tags.some(tag=>!languageRows.has(tag)))return false;

  const tensorRows=[...tensors.values()];
  const languageEmbedding=tensors.get("languageEmbeddings");
  const totalParameters=total(tensorRows,"parameterCount");
  const totalChanges=total(tensorRows,"changedParameterCount");
  const totalAbsoluteDelta=total(tensorRows,"totalAbsoluteDelta");
  const totalSquaredDelta=tensorRows.reduce((sum,row)=>sum+row.l2Delta*row.l2Delta,0);
  const languageParameters=total(snapshot.perLanguage,"parameterCount");
  const languageChanges=total(snapshot.perLanguage,"changedParameterCount");
  const languageAbsoluteDelta=total(snapshot.perLanguage,"totalAbsoluteDelta");
  const languageSquaredDelta=snapshot.perLanguage.reduce((sum,row)=>sum+row.l2Delta*row.l2Delta,0);

  return totalParameters===snapshot.parameterCount&&
    totalChanges===snapshot.changedParameterCount&&
    approximatelyEqual(totalAbsoluteDelta,snapshot.totalAbsoluteDelta)&&
    approximatelyEqual(Math.sqrt(totalSquaredDelta),snapshot.l2Delta)&&
    languageParameters===languageEmbedding.parameterCount&&
    languageChanges===languageEmbedding.changedParameterCount&&
    approximatelyEqual(languageAbsoluteDelta,languageEmbedding.totalAbsoluteDelta)&&
    approximatelyEqual(Math.sqrt(languageSquaredDelta),languageEmbedding.l2Delta);
}
export function measureRuntime30NeuralParameterDelta(baseline,candidate) {
  if(!candidate||!Array.isArray(candidate.languageTags)||candidate.languageTags.length!==30) invalid("Neural measurement requires all 30 base languages.");
  if(compatibleNeural(baseline,candidate)){
    const tensors=NEURAL_TENSORS.map(name=>compareArrays(baseline[name],candidate[name],name));
    const size=candidate.embeddingSize;
    const perLanguage=candidate.languageTags.map((tag,index)=>{
      const start=index*size;
      const delta=compareArrays(baseline.languageEmbeddings.slice(start,start+size),candidate.languageEmbeddings.slice(start,start+size),"languageEmbeddings:"+tag);
      return Object.freeze({languageTag:tag,parameterCount:delta.parameterCount,changedParameterCount:delta.changedParameterCount,totalAbsoluteDelta:delta.totalAbsoluteDelta,l2Delta:delta.l2Delta});
    }).sort((a,b)=>ordinal(a.languageTag,b.languageTag));
    const changedParameterCount=total(tensors,"changedParameterCount");
    return Object.freeze({
      engine:"neural",status:changedParameterCount>0?"changed":"unchanged",
      comparisonBasis:"exact-before-after-compatible-checkpoint-tensors",baselineComparable:true,
      parameterCount:total(tensors,"parameterCount"),changedParameterCount,
      unchangedParameterCount:total(tensors,"parameterCount")-changedParameterCount,
      totalAbsoluteDelta:total(tensors,"totalAbsoluteDelta"),
      l2Delta:Math.sqrt(tensors.reduce((sum,row)=>sum+row.l2Delta*row.l2Delta,0)),
      changedLanguageCount:perLanguage.filter(row=>row.changedParameterCount>0).length,
      changedLanguageTags:Object.freeze(perLanguage.filter(row=>row.changedParameterCount>0).map(row=>row.languageTag)),
      perTensor:freezeRows(tensors),perLanguage:freezeRows(perLanguage)
    });
  }
  const snapshot=candidate.training?.parameterUpdateSummary;
  if(!validSnapshot(snapshot,candidate.languageTags,candidate.embeddingSize)){
    return Object.freeze({engine:"neural",status:"unverifiable",comparisonBasis:"no-compatible-baseline-or-valid-optimizer-snapshot",
      baselineComparable:false,parameterCount:0,changedParameterCount:0,unchangedParameterCount:0,totalAbsoluteDelta:0,l2Delta:0,
      changedLanguageCount:0,changedLanguageTags:Object.freeze([]),perTensor:Object.freeze([]),perLanguage:Object.freeze([])});
  }
  const perLanguage=snapshot.perLanguage.map(row=>Object.freeze({
    languageTag:row.languageTag,parameterCount:row.parameterCount,changedParameterCount:row.changedParameterCount,
    totalAbsoluteDelta:row.totalAbsoluteDelta,l2Delta:row.l2Delta
  })).sort((a,b)=>ordinal(a.languageTag,b.languageTag));
  return Object.freeze({
    engine:"neural",status:snapshot.changedParameterCount>0?"changed":"unchanged",
    comparisonBasis:"pre-post-sgd-tensor-snapshot",baselineComparable:false,
    parameterCount:snapshot.parameterCount,changedParameterCount:snapshot.changedParameterCount,
    unchangedParameterCount:snapshot.parameterCount-snapshot.changedParameterCount,
    totalAbsoluteDelta:snapshot.totalAbsoluteDelta,l2Delta:snapshot.l2Delta,
    changedLanguageCount:perLanguage.filter(row=>row.changedParameterCount>0).length,
    changedLanguageTags:Object.freeze(perLanguage.filter(row=>row.changedParameterCount>0).map(row=>row.languageTag)),
    perTensor:freezeRows(snapshot.perTensor),perLanguage:freezeRows(perLanguage)
  });
}
function statMap(language){
  const map=new Map();
  for(const [order,summary] of Object.entries(language?.orders??{})){
    const counts=summary?.countsBySha256;
    if(!counts||typeof counts!=="object"||Array.isArray(counts))continue;
    for(const [hash,count] of Object.entries(counts)){
      if(!Number.isSafeInteger(count)||count<0||!/^[a-f0-9]{64}$/iu.test(hash))invalid("Invalid hashed n-gram parameter.");
      map.set(order+":"+hash,count);
    }
  }
  return map;
}
function statLangs(profile){return new Map((Array.isArray(profile?.languages)?profile.languages:[]).filter(row=>row&&typeof row.languageBase==="string").map(row=>[row.languageBase,row]));}
export function measureRuntime30StatisticalParameterDelta(baseline,candidate){
  if(!candidate||!Array.isArray(candidate.languages)||candidate.languages.length!==30)invalid("Statistical measurement requires 30-language profile.");
  const before=statLangs(baseline),after=statLangs(candidate);
  const tags=[...new Set([...before.keys(),...after.keys()])].sort(ordinal),perLanguage=[];
  for(const tag of tags){
    const oldMap=statMap(before.get(tag)),newMap=statMap(after.get(tag)),keys=new Set([...oldMap.keys(),...newMap.keys()]);
    let changedParameterCount=0,totalAbsoluteCountDelta=0,addedFeatureCount=0,removedFeatureCount=0;
    for(const key of keys){
      const a=oldMap.get(key)??0,b=newMap.get(key)??0;
      if(a===b)continue;
      changedParameterCount++;totalAbsoluteCountDelta+=Math.abs(b-a);
      if(a===0&&b>0)addedFeatureCount++;else if(a>0&&b===0)removedFeatureCount++;
    }
    perLanguage.push(Object.freeze({languageTag:tag,comparedParameterCount:keys.size,changedParameterCount,addedFeatureCount,removedFeatureCount,totalAbsoluteCountDelta}));
  }
  const changedParameterCount=total(perLanguage,"changedParameterCount"),parameterCount=total(perLanguage,"comparedParameterCount");
  return Object.freeze({
    engine:"statistical",status:changedParameterCount>0?"changed":"unchanged",
    comparisonBasis:"hashed-unicode-character-ngram-counts",baselineAvailable:Boolean(baseline&&Array.isArray(baseline.languages)),
    parameterCount,changedParameterCount,unchangedParameterCount:parameterCount-changedParameterCount,
    changedLanguageCount:perLanguage.filter(row=>row.changedParameterCount>0).length,
    changedLanguageTags:Object.freeze(perLanguage.filter(row=>row.changedParameterCount>0).map(row=>row.languageTag)),
    totalAbsoluteCountDelta:total(perLanguage,"totalAbsoluteCountDelta"),perLanguage:freezeRows(perLanguage)
  });
}
function specialistFeatureMap(language,layer){
  const features=language?.layers?.[layer]?.features,result=new Map();
  if(!Array.isArray(features))return result;
  for(const feature of features){
    if(!feature||typeof feature.keyHash!=="string"||!/^[a-f0-9]{64}$/iu.test(feature.keyHash))invalid("Invalid specialist feature hash.");
    for(const field of SPECIALIST_FIELDS)if(!Number.isSafeInteger(feature[field])||feature[field]<0)invalid("Invalid specialist feature parameter.");
    if(result.has(feature.keyHash))invalid("Duplicate specialist feature hash.");
    result.set(feature.keyHash,feature);
  }
  return result;
}
function specialistLangs(value){return new Map((Array.isArray(value?.languages)?value.languages:[]).filter(row=>row&&typeof row.languageTag==="string").map(row=>[row.languageTag,row]));}
export function measureRuntime30SpecialistParameterDelta(baseline,candidate){
  if(!candidate||!Array.isArray(candidate.languages)||candidate.languages.length!==30)invalid("Specialist measurement requires 30-language checkpoint.");
  const before=specialistLangs(baseline),after=specialistLangs(candidate);
  const tags=[...new Set([...before.keys(),...after.keys()])].sort(ordinal),perLanguage=[],perLayer=[];
  for(const tag of tags){
    let languageChanged=0,languageCompared=0,languageChangedFeatures=0;
    for(const layer of SPECIALIST_LAYERS){
      const oldFeatures=specialistFeatureMap(before.get(tag),layer),newFeatures=specialistFeatureMap(after.get(tag),layer);
      const hashes=new Set([...oldFeatures.keys(),...newFeatures.keys()]);
      let changedParameterCount=0,changedFeatureCount=0;
      for(const hash of hashes){
        const a=oldFeatures.get(hash),b=newFeatures.get(hash);let changed=false;
        for(const field of SPECIALIST_FIELDS)if((a?.[field]??0)!==(b?.[field]??0)){changedParameterCount++;changed=true;}
        if(changed)changedFeatureCount++;
      }
      const comparedParameterCount=hashes.size*SPECIALIST_FIELDS.length;
      languageChanged+=changedParameterCount;languageCompared+=comparedParameterCount;languageChangedFeatures+=changedFeatureCount;
      perLayer.push(Object.freeze({languageTag:tag,layer,comparedParameterCount,changedParameterCount,changedFeatureCount}));
    }
    perLanguage.push(Object.freeze({languageTag:tag,comparedParameterCount:languageCompared,changedParameterCount:languageChanged,changedFeatureCount:languageChangedFeatures}));
  }
  const changedParameterCount=total(perLanguage,"changedParameterCount"),parameterCount=total(perLanguage,"comparedParameterCount");
  return Object.freeze({
    engine:"specialist",status:changedParameterCount>0?"changed":"unchanged",
    comparisonBasis:"hashed-specialist-feature-occurrence-document-source-support",
    baselineAvailable:Boolean(baseline&&Array.isArray(baseline.languages)),
    parameterCount,changedParameterCount,unchangedParameterCount:parameterCount-changedParameterCount,
    changedLanguageCount:perLanguage.filter(row=>row.changedParameterCount>0).length,
    changedLanguageTags:Object.freeze(perLanguage.filter(row=>row.changedParameterCount>0).map(row=>row.languageTag)),
    changedFeatureCount:total(perLanguage,"changedFeatureCount"),
    perLanguage:freezeRows(perLanguage),perLayer:freezeRows(perLayer)
  });
}
function metricsByLanguage(metric){return new Map((Array.isArray(metric?.perLanguage)?metric.perLanguage:[])
  .map(row=>[row.languageTag??row.languageBase,row]).filter(([tag,row])=>typeof tag==="string"&&row&&Number.isFinite(row.delta)));}
export function summarizeRuntime30AcceptedLearning(parameterDeltas,evaluation,trainingSourcesPerLanguage={}){
  const neuralParameters=new Map((parameterDeltas?.neural?.perLanguage??[]).map(row=>[row.languageTag,row]));
  const statisticalParameters=new Map((parameterDeltas?.statistical?.perLanguage??[]).map(row=>[row.languageTag,row]));
  const nll=metricsByLanguage(evaluation?.neural?.comparisons?.meanNegativeLogLikelihood);
  const top1=metricsByLanguage(evaluation?.neural?.comparisons?.nextCodePointTop1Accuracy);
  const stat1=metricsByLanguage(evaluation?.statistical?.comparisons?.correctTop1);
  const stat3=metricsByLanguage(evaluation?.statistical?.comparisons?.correctTop3);
  const statExpectedScore=metricsByLanguage(evaluation?.statistical?.comparisons?.expectedLanguageScore);
  const statExpectedGap=metricsByLanguage(evaluation?.statistical?.comparisons?.expectedLanguageScoreGap);
  // A list of per-language deltas is not enough: require the evaluator to
  // certify a comparable full-coverage independent-work run. Neural metrics
  // additionally require the exact shared output vocabulary used for both
  // checkpoints; checkpoint-specific vocabularies are not directly comparable.
  const neuralEvaluationEligible=evaluation?.neural?.status==="comparable"&&
    evaluation.neural.completeLanguageCoverage===true&&evaluation.neural.languagesCompared===30&&
    evaluation.neural.scope==="same independent works and exact shared output-vocabulary intersection; next-codepoint prediction only"&&
    nll.size===30&&top1.size===30;
  const statisticalEvaluationEligible=evaluation?.statistical?.status==="comparable"&&
    evaluation.statistical.completeLanguageCoverage===true&&evaluation.statistical.languagesCompared===30&&
    evaluation.statistical.scope==="same current complete-work holdout; orthographic ranking of 30 language profiles only"&&
    stat1.size===30&&stat3.size===30&&statExpectedScore.size===30&&statExpectedGap.size===30;
  const hasSourceDiversity=tag=>Number.isSafeInteger(trainingSourcesPerLanguage?.[tag])&&
    trainingSourcesPerLanguage[tag]>=RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE;
  const neuralAccepted=[],statisticalAccepted=[],neuralChangedWithoutIndependentGain=[],statisticalChangedWithoutIndependentGain=[];
  for(const [tag,parameters] of neuralParameters){
    if(parameters.changedParameterCount<1)continue;
    const a=nll.get(tag),b=top1.get(tag),complete=neuralEvaluationEligible&&Boolean(a&&b)&&hasSourceDiversity(tag);
    const noRegression=complete&&a.delta<=0&&b.delta>=0;
    const improved=noRegression&&(a.delta<0||b.delta>0);
    const row=Object.freeze({languageTag:tag,changedParameterCount:parameters.changedParameterCount,nllDelta:complete?a.delta:null,top1Delta:complete?b.delta:null});
    if(improved)neuralAccepted.push(row);else neuralChangedWithoutIndependentGain.push(row);
  }
  for(const [tag,parameters] of statisticalParameters){
    if(parameters.changedParameterCount<1)continue;
    const a=stat1.get(tag),b=stat3.get(tag),score=statExpectedScore.get(tag),gap=statExpectedGap.get(tag);
    const complete=statisticalEvaluationEligible&&Boolean(a&&b&&score&&gap)&&hasSourceDiversity(tag);
    const tolerance=1e-12;
    // Accuracy must never regress; the expected language's own likelihood and
    // its gap over the strongest competing profile must also remain non-worse.
    // At least one target-fit metric must improve. A flat top-1/top-3 score at
    // ceiling is not itself evidence of learning.
    const noRegression=complete&&a.delta>=0&&b.delta>=0&&
      score.delta>=-tolerance&&gap.delta>=-tolerance;
    const improved=noRegression&&(score.delta>tolerance||gap.delta>tolerance);
    const row=Object.freeze({
      languageTag:tag,
      changedParameterCount:parameters.changedParameterCount,
      correctTop1Delta:complete?a.delta:null,
      correctTop3Delta:complete?b.delta:null,
      expectedLanguageScoreDelta:complete?score.delta:null,
      expectedLanguageScoreGapDelta:complete?gap.delta:null
    });
    if(improved)statisticalAccepted.push(row);else statisticalChangedWithoutIndependentGain.push(row);
  }
  for(const rows of [neuralAccepted,statisticalAccepted,neuralChangedWithoutIndependentGain,statisticalChangedWithoutIndependentGain])rows.sort((a,b)=>ordinal(a.languageTag,b.languageTag));
  const acceptedLanguageTags=[...new Set([...neuralAccepted,...statisticalAccepted].map(row=>row.languageTag))].sort(ordinal);
  return Object.freeze({
    evaluationScope:neuralEvaluationEligible||statisticalEvaluationEligible
      ?"independent-complete-source-pre-post-holdout"
      :"no-comparable-independent-holdout",
    acceptedLanguageCount:acceptedLanguageTags.length,targetLanguageCount:30,
    acceptedCoveragePercent:Number((acceptedLanguageTags.length/30*100).toFixed(2)),
    acceptedLanguageTags:Object.freeze(acceptedLanguageTags),
    neural:Object.freeze({acceptedLanguages:freezeRows(neuralAccepted),changedButWithoutIndependentGain:freezeRows(neuralChangedWithoutIndependentGain)}),
    statistical:Object.freeze({acceptedLanguages:freezeRows(statisticalAccepted),changedButWithoutIndependentGain:freezeRows(statisticalChangedWithoutIndependentGain)}),
    specialist:Object.freeze({
      changedLanguageTags:Object.freeze([...(parameterDeltas?.specialist?.changedLanguageTags??[])].sort(ordinal)),
      independentlyAccepted:false,
      reason:"No independent specialist gold/annotation evaluation is available."
    })
  });
}
