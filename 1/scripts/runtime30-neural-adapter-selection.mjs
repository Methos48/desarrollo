/** Pure incremental neural adapter selection; no corpus text or I/O. */
function compareOrdinal(left,right) {
 return left<right?-1:left>right?1:0;
}
export function selectRuntime30NeuralAdaptersWithoutHoldoutRegression(
 candidateCheckpoint,
 baselineCheckpoint,
 updatedLanguageTags,
 baselineRows,
 candidateRows,
 selectionPolicy={},
 trainingSourceCounts=[]
){
 const invalid=message=>{throw Object.assign(new Error(message),{code:"NEURAL_ADAPTER_QUALITY_SELECTION_INVALID"});};
 if(!candidateCheckpoint||!baselineCheckpoint||
    candidateCheckpoint.schema!==baselineCheckpoint.schema||
    candidateCheckpoint.embeddingSize!==baselineCheckpoint.embeddingSize||
    candidateCheckpoint.contextWindowSize!==baselineCheckpoint.contextWindowSize||
    JSON.stringify(candidateCheckpoint.languageTags)!==JSON.stringify(baselineCheckpoint.languageTags)||
    JSON.stringify(candidateCheckpoint.vocabulary)!==JSON.stringify(baselineCheckpoint.vocabulary)||
    !Array.isArray(candidateCheckpoint.languageEmbeddings)||
    !Array.isArray(baselineCheckpoint.languageEmbeddings)||
    candidateCheckpoint.languageEmbeddings.length!==baselineCheckpoint.languageEmbeddings.length){
  invalid("Neural adapter selection requires compatible candidate and baseline checkpoints.");
 }
 for(const key of ["embeddings","positionEmbeddings","outputWeights","outputBias"]){
  const before=baselineCheckpoint[key],after=candidateCheckpoint[key];
  if(!Array.isArray(before)||!Array.isArray(after)||before.length!==after.length||
     before.some((value,index)=>value!==after[index])){
   invalid("Incremental neural adapter selection detected a changed shared tensor: "+key+".");
  }
 }
 if(!Array.isArray(updatedLanguageTags)||!Array.isArray(baselineRows)||!Array.isArray(candidateRows)){
  invalid("Neural adapter selection requires updated language tags and two holdout metric arrays.");
 }
 const minimumNllImprovement=selectionPolicy.minimumNllImprovement??0;
 const minimumTop1Improvement=selectionPolicy.minimumTop1Improvement??0;
 const minimumTrainingSourceCount=selectionPolicy.minimumTrainingSourceCount??1;
 if(!Number.isFinite(minimumNllImprovement)||minimumNllImprovement<0||minimumNllImprovement>100||
    !Number.isFinite(minimumTop1Improvement)||minimumTop1Improvement<0||minimumTop1Improvement>1||
    !Number.isSafeInteger(minimumTrainingSourceCount)||minimumTrainingSourceCount<1||minimumTrainingSourceCount>100){
  invalid("Neural adapter selection improvement floors and source-diversity floor must be valid bounded values.");
 }
 const effectiveSelectionPolicy=Object.freeze({
  minimumNllImprovement,minimumTop1Improvement,
  ...(selectionPolicy.minimumTrainingSourceCount===undefined?{}:{minimumTrainingSourceCount})
 });
 const languageTags=candidateCheckpoint.languageTags;
 const trainingSourceCountByLanguage=new Map();
 if(minimumTrainingSourceCount>1){
  if(!Array.isArray(trainingSourceCounts)){
   invalid("A source-diversity floor requires per-language training-source counts.");
  }
  for(const row of trainingSourceCounts){
   if(!row||typeof row.languageTag!=="string"||!languageTags.includes(row.languageTag)||
      !Number.isSafeInteger(row.sourceCount)||row.sourceCount<0||
      trainingSourceCountByLanguage.has(row.languageTag)){
    invalid("Training-source diversity metrics contain missing, duplicate or invalid per-language counts.");
   }
   trainingSourceCountByLanguage.set(row.languageTag,row.sourceCount);
  }
  if(trainingSourceCountByLanguage.size!==languageTags.length){
   invalid("Training-source diversity metrics must cover every language in the candidate checkpoint.");
  }
 }
 const updated=new Set(updatedLanguageTags);
 if(updated.size!==updatedLanguageTags.length||updatedLanguageTags.some(tag=>!languageTags.includes(tag))){
  invalid("Neural adapter selection contains a duplicate or untrained language tag.");
 }
 const rowsByLanguage=(rows,name)=>{
  const map=new Map();
  for(const row of rows){
   if(!row||typeof row.languageTag!=="string"||!languageTags.includes(row.languageTag)||
      !Number.isFinite(row.meanNegativeLogLikelihood)||
      !Number.isFinite(row.nextCodePointTop1Accuracy)||map.has(row.languageTag)){
    invalid(name+" contains duplicate, invalid or untrained per-language metrics.");
   }
   map.set(row.languageTag,row);
  }
  if(updatedLanguageTags.some(tag=>!map.has(tag))){
   invalid(name+" must cover every updated language adapter.");
  }
  return map;
 };
 const before=rowsByLanguage(baselineRows,"Baseline holdout");
 const after=rowsByLanguage(candidateRows,"Candidate holdout");
 if(before.size!==after.size||[...before.keys()].some(tag=>!after.has(tag))){
  invalid("Baseline and candidate holdout metrics must cover the exact same language set.");
 }
 const size=candidateCheckpoint.embeddingSize;
 const languageEmbeddings=[...candidateCheckpoint.languageEmbeddings];
 const rolledBackLanguageTags=[];
 const retainedLanguageTags=[];
 const unchangedLanguageTags=[];
 const insufficientSourceDiversityTags=[];
 const selectionMetrics=[];
 for(let languageIndex=0;languageIndex<languageTags.length;languageIndex++){
  const tag=languageTags[languageIndex];
  const offset=languageIndex*size;
  if(!updated.has(tag)){
   for(let dimension=0;dimension<size;dimension++){
    if(languageEmbeddings[offset+dimension]!==baselineCheckpoint.languageEmbeddings[offset+dimension]){
     invalid("An incremental update changed the untouched language adapter: "+tag+".");
    }
   }
   continue;
  }
  const prior=before.get(tag),next=after.get(tag);
  const nllImprovement=prior.meanNegativeLogLikelihood-next.meanNegativeLogLikelihood;
  const top1Improvement=next.nextCodePointTop1Accuracy-prior.nextCodePointTop1Accuracy;
  // Internal samples are drawn from training works. Require the configured NLL gain
  // and enforce the configured Top-1 floor (zero forbids any Top-1 regression);
  // independent complete-work metrics remain the final promotion gate.
  const meetsImprovementFloors=nllImprovement>=minimumNllImprovement&&
    top1Improvement>=minimumTop1Improvement;
  const trainingSourceCount=minimumTrainingSourceCount>1?trainingSourceCountByLanguage.get(tag):null;
  const sourceDiversityFloorPassed=trainingSourceCount===null||trainingSourceCount>=minimumTrainingSourceCount;
  const adapterChanged=Array.from({length:size},(_,dimension)=>
    languageEmbeddings[offset+dimension]!==baselineCheckpoint.languageEmbeddings[offset+dimension]
  ).some(Boolean);
  let decision;
  if(!sourceDiversityFloorPassed){
   for(let dimension=0;dimension<size;dimension++){
    languageEmbeddings[offset+dimension]=baselineCheckpoint.languageEmbeddings[offset+dimension];
   }
   rolledBackLanguageTags.push(tag);
   insufficientSourceDiversityTags.push(tag);
   decision="rolled-back-insufficient-source-diversity";
  }else if(!meetsImprovementFloors){
   for(let dimension=0;dimension<size;dimension++){
    languageEmbeddings[offset+dimension]=baselineCheckpoint.languageEmbeddings[offset+dimension];
   }
   rolledBackLanguageTags.push(tag);
   decision="rolled-back";
  }else if(adapterChanged){
   retainedLanguageTags.push(tag);
   decision="retained";
  }else{
   unchangedLanguageTags.push(tag);
   decision="unchanged";
  }
  selectionMetrics.push(Object.freeze({
   languageTag:tag,
   baselineNll:prior.meanNegativeLogLikelihood,
   candidateNll:next.meanNegativeLogLikelihood,
   nllImprovement,
   baselineTop1:prior.nextCodePointTop1Accuracy,
   candidateTop1:next.nextCodePointTop1Accuracy,
   top1Improvement,
   trainingSourceCount,
   requiredTrainingSourceCount:minimumTrainingSourceCount,
   sourceDiversityFloorPassed,
   requiredNllImprovement:minimumNllImprovement,
   requiredTop1Improvement:minimumTop1Improvement,
   nllFloorPassed:nllImprovement>=minimumNllImprovement,
   top1FloorPassed:top1Improvement>=minimumTop1Improvement,
   decision
  }));
 }
 const checkpoint=rolledBackLanguageTags.length>0
  ?Object.freeze({...candidateCheckpoint,languageEmbeddings})
  :candidateCheckpoint;
 return Object.freeze({
  checkpoint,
  updatedLanguageTags:Object.freeze([...updatedLanguageTags].sort()),
  retainedLanguageTags:Object.freeze(retainedLanguageTags.sort()),
  rolledBackLanguageTags:Object.freeze(rolledBackLanguageTags.sort()),
  unchangedLanguageTags:Object.freeze(unchangedLanguageTags.sort()),
  insufficientSourceDiversityTags:Object.freeze(insufficientSourceDiversityTags.sort()),
  selectionMetrics:Object.freeze(selectionMetrics.sort((left,right)=>compareOrdinal(left.languageTag,right.languageTag))),
  selectionPolicy:effectiveSelectionPolicy
 });
}



/** Select incremental neural adapters using leave-one-source-work-out folds. */
export function selectRuntime30NeuralAdaptersUsingCrossWorkHoldout(candidateCheckpoint,baselineCheckpoint,updatedLanguageTags,crossWorkRows,selectionPolicy={}) {
 const invalid=message=>{throw Object.assign(new Error(message),{code:"NEURAL_ADAPTER_CROSS_WORK_SELECTION_INVALID"});};
 if(!candidateCheckpoint||!baselineCheckpoint||candidateCheckpoint.schema!==baselineCheckpoint.schema||
    candidateCheckpoint.embeddingSize!==baselineCheckpoint.embeddingSize||candidateCheckpoint.contextWindowSize!==baselineCheckpoint.contextWindowSize||
    JSON.stringify(candidateCheckpoint.languageTags)!==JSON.stringify(baselineCheckpoint.languageTags)||
    JSON.stringify(candidateCheckpoint.vocabulary)!==JSON.stringify(baselineCheckpoint.vocabulary)||
    !Array.isArray(candidateCheckpoint.languageEmbeddings)||!Array.isArray(baselineCheckpoint.languageEmbeddings)||
    candidateCheckpoint.languageEmbeddings.length!==baselineCheckpoint.languageEmbeddings.length)invalid("Cross-work selection requires compatible checkpoints.");
 for(const key of ["embeddings","positionEmbeddings","outputWeights","outputBias"]){
  const before=baselineCheckpoint[key],after=candidateCheckpoint[key];
  if(!Array.isArray(before)||!Array.isArray(after)||before.length!==after.length||before.some((v,i)=>v!==after[i]))
   invalid("Cross-work selection detected a changed shared tensor: "+key+".");
 }
 if(!Array.isArray(updatedLanguageTags)||updatedLanguageTags.length===0||!Array.isArray(crossWorkRows))
  invalid("Cross-work selection requires updated languages and work holdout rows.");
 const minimumNllImprovement=selectionPolicy.minimumNllImprovement??0;
 const minimumTop1Improvement=selectionPolicy.minimumTop1Improvement??0;
 const minimumTrainingSourceCount=selectionPolicy.minimumTrainingSourceCount??2;
 const tolerance=selectionPolicy.tolerance??1e-12;
 if(!Number.isFinite(minimumNllImprovement)||minimumNllImprovement<0||minimumNllImprovement>100||
    !Number.isFinite(minimumTop1Improvement)||minimumTop1Improvement<0||minimumTop1Improvement>1||
    !Number.isSafeInteger(minimumTrainingSourceCount)||minimumTrainingSourceCount<1||minimumTrainingSourceCount>100||
    !Number.isFinite(tolerance)||tolerance<0||tolerance>1e-3)invalid("Cross-work selection thresholds are invalid.");
 const languageTags=candidateCheckpoint.languageTags,updated=new Set(updatedLanguageTags);
 if(updated.size!==updatedLanguageTags.length||updatedLanguageTags.some(tag=>!languageTags.includes(tag)))
  invalid("Cross-work selection contains duplicate or unknown languages.");
 const grouped=new Map(updatedLanguageTags.map(tag=>[tag,new Map()]));
 for(const row of crossWorkRows){
  if(!row||typeof row.languageTag!=="string"||!updated.has(row.languageTag)||typeof row.sourceId!=="string"||row.sourceId.trim().length===0||
     !Number.isFinite(row.baselineNll)||row.baselineNll<0||!Number.isFinite(row.candidateNll)||row.candidateNll<0||
     !Number.isFinite(row.baselineTop1)||row.baselineTop1<0||row.baselineTop1>1||
     !Number.isFinite(row.candidateTop1)||row.candidateTop1<0||row.candidateTop1>1||
     !Number.isSafeInteger(row.trainingSourceCount)||row.trainingSourceCount<0)
   invalid("Cross-work holdout rows contain missing identities or invalid metrics.");
  const bySource=grouped.get(row.languageTag);
  if(bySource.has(row.sourceId))invalid("Cross-work holdout contains duplicate language/source rows.");
  bySource.set(row.sourceId,row);
 }
 const size=candidateCheckpoint.embeddingSize,embeddings=[...candidateCheckpoint.languageEmbeddings];
 const retained=[],rolledBack=[],unchanged=[],insufficient=[],metrics=[];
 for(let languageIndex=0;languageIndex<languageTags.length;languageIndex++){
  const tag=languageTags[languageIndex],offset=languageIndex*size;
  if(!updated.has(tag)){
   for(let d=0;d<size;d++)if(embeddings[offset+d]!==baselineCheckpoint.languageEmbeddings[offset+d])
    invalid("Cross-work selection detected an update to untouched adapter "+tag+".");
   continue;
  }
  const folds=[...grouped.get(tag).values()].sort((a,b)=>compareOrdinal(a.sourceId,b.sourceId));
  const diversity=folds.length>=minimumTrainingSourceCount+1&&folds.every(row=>row.trainingSourceCount>=minimumTrainingSourceCount);
  const foldMetrics=folds.map(row=>Object.freeze({
   sourceId:row.sourceId,trainingSourceCount:row.trainingSourceCount,
   nllImprovement:row.baselineNll-row.candidateNll,top1Improvement:row.candidateTop1-row.baselineTop1,
   noRegression:row.candidateNll<=row.baselineNll+tolerance&&row.candidateTop1>=row.baselineTop1-tolerance
  }));
  const meanNll=foldMetrics.length?foldMetrics.reduce((s,r)=>s+r.nllImprovement,0)/foldMetrics.length:0;
  const meanTop1=foldMetrics.length?foldMetrics.reduce((s,r)=>s+r.top1Improvement,0)/foldMetrics.length:0;
  const noRegression=foldMetrics.length>0&&foldMetrics.every(row=>row.noRegression);
  const floors=meanNll+tolerance>=minimumNllImprovement&&meanTop1+tolerance>=minimumTop1Improvement;
  const changed=Array.from({length:size},(_,d)=>embeddings[offset+d]!==baselineCheckpoint.languageEmbeddings[offset+d]).some(Boolean);
  let decision;
  if(!diversity){
   for(let d=0;d<size;d++)embeddings[offset+d]=baselineCheckpoint.languageEmbeddings[offset+d];
   rolledBack.push(tag);insufficient.push(tag);decision="rolled-back-insufficient-cross-work-coverage";
  }else if(!noRegression||!floors){
   for(let d=0;d<size;d++)embeddings[offset+d]=baselineCheckpoint.languageEmbeddings[offset+d];
   rolledBack.push(tag);decision="rolled-back-cross-work-quality";
  }else if(changed){retained.push(tag);decision="retained-cross-work";}
  else{unchanged.push(tag);decision="unchanged";}
  metrics.push(Object.freeze({
   languageTag:tag,sourceHoldoutsCompared:folds.length,
   trainingSourceCount:folds.length?Math.min(...folds.map(r=>r.trainingSourceCount)):0,
   requiredTrainingSourceCount:minimumTrainingSourceCount,trainingDiversityPassed:diversity,
   meanNllImprovement:meanNll,meanTop1Improvement:meanTop1,
   requiredNllImprovement:minimumNllImprovement,requiredTop1Improvement:minimumTop1Improvement,
   noPerWorkRegression:noRegression,foldMetrics:Object.freeze(foldMetrics),decision
  }));
 }
 const checkpoint=rolledBack.length?Object.freeze({...candidateCheckpoint,languageEmbeddings:embeddings}):candidateCheckpoint;
 return Object.freeze({
  checkpoint,updatedLanguageTags:Object.freeze([...updatedLanguageTags].sort()),
  retainedLanguageTags:Object.freeze(retained.sort()),rolledBackLanguageTags:Object.freeze(rolledBack.sort()),
  unchangedLanguageTags:Object.freeze(unchanged.sort()),insufficientSourceDiversityTags:Object.freeze(insufficient.sort()),
  selectionMetrics:Object.freeze(metrics.sort((a,b)=>compareOrdinal(a.languageTag,b.languageTag))),
  selectionPolicy:Object.freeze({minimumNllImprovement,minimumTop1Improvement,minimumTrainingSourceCount,tolerance,noPerWorkRegression:true}),
  selectionScope:"leave-one-source-work-out-cross-validation",independentHoldoutUsedForSelection:false,sharedTensorsFrozen:true
 });
}
