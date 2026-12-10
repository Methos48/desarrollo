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
 selectionPolicy={}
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
 if(!Number.isFinite(minimumNllImprovement)||minimumNllImprovement<0||minimumNllImprovement>100||
    !Number.isFinite(minimumTop1Improvement)||minimumTop1Improvement<0||minimumTop1Improvement>1){
  invalid("Neural adapter selection improvement floors must be finite non-negative values within their metric ranges.");
 }
 const effectiveSelectionPolicy=Object.freeze({minimumNllImprovement,minimumTop1Improvement});
 const languageTags=candidateCheckpoint.languageTags;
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
    invalid(name+" contains missing, duplicate or invalid per-language metrics.");
   }
   map.set(row.languageTag,row);
  }
  if(map.size!==languageTags.length||languageTags.some(tag=>!map.has(tag))){
   invalid(name+" must cover every language in the neural checkpoint.");
  }
  return map;
 };
 const before=rowsByLanguage(baselineRows,"Baseline holdout");
 const after=rowsByLanguage(candidateRows,"Candidate holdout");
 const size=candidateCheckpoint.embeddingSize;
 const languageEmbeddings=[...candidateCheckpoint.languageEmbeddings];
 const rolledBackLanguageTags=[];
 const retainedLanguageTags=[];
 const unchangedLanguageTags=[];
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
  // Internal samples are drawn from training works. Require clear gains on both
  // measures; merely avoiding regression on one small interleaved sample is not
  // sufficient evidence to retain a parameter update.
  const meetsImprovementFloors=nllImprovement>=minimumNllImprovement&&
    top1Improvement>=minimumTop1Improvement;
  const adapterChanged=Array.from({length:size},(_,dimension)=>
    languageEmbeddings[offset+dimension]!==baselineCheckpoint.languageEmbeddings[offset+dimension]
  ).some(Boolean);
  let decision;
  if(!meetsImprovementFloors){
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
  selectionMetrics:Object.freeze(selectionMetrics.sort((left,right)=>compareOrdinal(left.languageTag,right.languageTag))),
  selectionPolicy:effectiveSelectionPolicy
 });
}

