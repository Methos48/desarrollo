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

