/** Pure incremental neural adapter selection; no corpus text or I/O. */
export function selectRuntime30NeuralAdaptersWithoutHoldoutRegression(
 candidateCheckpoint,
 baselineCheckpoint,
 updatedLanguageTags,
 baselineRows,
 candidateRows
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
  const regressed=next.meanNegativeLogLikelihood>prior.meanNegativeLogLikelihood||
    next.nextCodePointTop1Accuracy<prior.nextCodePointTop1Accuracy;
  const adapterChanged=Array.from({length:size},(_,dimension)=>
    languageEmbeddings[offset+dimension]!==baselineCheckpoint.languageEmbeddings[offset+dimension]
  ).some(Boolean);
  if(regressed){
   for(let dimension=0;dimension<size;dimension++){
    languageEmbeddings[offset+dimension]=baselineCheckpoint.languageEmbeddings[offset+dimension];
   }
   rolledBackLanguageTags.push(tag);
  }else if(adapterChanged){
   retainedLanguageTags.push(tag);
  }else{
   unchangedLanguageTags.push(tag);
  }
 }
 const checkpoint=rolledBackLanguageTags.length>0
  ?Object.freeze({...candidateCheckpoint,languageEmbeddings})
  :candidateCheckpoint;
 return Object.freeze({
  checkpoint,
  updatedLanguageTags:Object.freeze([...updatedLanguageTags].sort()),
  retainedLanguageTags:Object.freeze(retainedLanguageTags.sort()),
  rolledBackLanguageTags:Object.freeze(rolledBackLanguageTags.sort()),
  unchangedLanguageTags:Object.freeze(unchangedLanguageTags.sort())
 });
}

