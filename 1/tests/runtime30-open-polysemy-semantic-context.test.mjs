import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {
 LANGUAGE_CATALOG,analyzeLanguageSemanticContext,loadApprovedLanguageSemanticContextFromPackage,
 analyzeWithRuntime30Engines,
 createRuntime30EngineBundleWithSemanticContextPackages,
 loadRuntime30ApprovedSemanticContextPackages,
 selectApprovedLanguageSemanticContextEntriesForExactLocale
} from "../dist/index.js";
import {trainRuntime30NeuralModel} from "../dist/runtime30-neural-engine.js";
import {
 createCharacterNgramAccumulator,addCharacterNgramRecord,finalizeCharacterNgramModel
} from "../scripts/train-character-ngram-profiles.mjs";


test("30 base-language semantic packages resolve both senses and abstain under counter-evidence or no context",async()=>{
 assert.equal(LANGUAGE_CATALOG.length,30);
 const draftUrl=new URL("../data/own-language-packs/drafts/own-original-lexical-polysemy-open-60-v0.1.0.jsonl",import.meta.url);
 const sourceRows=(await readFile(draftUrl,"utf8")).trim().split("\n").map(line=>JSON.parse(line));
 assert.equal(sourceRows.length,60);
 let resolved=0,adversarialAbstentions=0,contextFreeAbstentions=0;
 for(const language of LANGUAGE_CATALOG){
  const manifestUrl=new URL("../data/own-language-packs/semantic-context/packages/"+language.tag+"/manifest.json",import.meta.url);
  const manifest=JSON.parse(await readFile(manifestUrl,"utf8"));
  const resource=manifest.resources.find(item=>item.family==="semantic-context");
  assert.ok(resource,language.tag);
  assert.deepEqual(resource.variantTags,[language.tag]);
  assert.equal(resource.review.status,"approved");
  assert.equal(resource.review.mode,"ai-internal");
  assert.deepEqual(resource.review.reviewerReferences,[]);
  assert.equal(resource.review.aiReview.reviewedResourceSha256,resource.sha256);
  const bytes=await readFile(new URL(resource.relativePath,manifestUrl));
  assert.equal(bytes.byteLength,resource.byteLength);
  assert.equal(createHash("sha256").update(bytes).digest("hex"),resource.sha256);
  const loaded=await loadApprovedLanguageSemanticContextFromPackage({languageTag:language.tag,manifest,assets:[{resourceId:resource.resourceId,bytes}]});
  assert.equal(loaded.status,"loaded",language.tag+": "+loaded.error?.message);
  assert.equal(loaded.entryCount,2,language.tag);
  const rows=sourceRows.filter(row=>row.languageCode===language.tag);
  assert.equal(rows.length,2,language.tag);
  assert.deepEqual([...new Set(loaded.entries.map(entry=>entry.senseId))].sort(),["institutional-commencement","physical-opening"]);
  for(const row of rows){
   const matchingEntry=loaded.entries.find(entry=>entry.senseId===row.senseId);
   assert.ok(matchingEntry,language.tag+"/"+row.senseId);
   const ordinary=analyzeLanguageSemanticContext({languageTag:language.tag,startUtf16:0,text:row.sentence,entries:loaded.entries});
   const selected=ordinary.occurrences.find(item=>item.decision==="resolved"&&item.selectedSenseId===row.senseId);
   assert.ok(selected,language.tag+"/"+row.senseId+": "+JSON.stringify({
    status:ordinary.status,language:ordinary.language,source:ordinary.source,coverage:ordinary.coverage,
    warnings:ordinary.warnings,loadedEntries:loaded.entries.map(entry=>({
     languageTag:entry.languageTag,variantTag:entry.variantTag,surfaceForm:entry.surfaceForm,senseId:entry.senseId
    })),occurrences:ordinary.occurrences
   }));
   const winner=selected.candidates.find(candidate=>candidate.senseId===row.senseId);
   assert.ok(winner?.positiveEvidence.length>0);
   assert.equal(winner?.provenance.reviewMode,"ai-internal");
   assert.equal(winner?.provenance.aiReviewReferences?.length,2);
   resolved++;
   const other=loaded.entries.find(candidate=>candidate.senseId!==row.senseId);
   const contradiction=analyzeLanguageSemanticContext({languageTag:language.tag,startUtf16:0,text:row.sentence,entries:loaded.entries,contextText:row.sentence+" "+other.contextCues[0],contextStartUtf16:0});
   const blocked=contradiction.occurrences.find(item=>item.surfaceForm===row.surfaceForm);
   assert.ok(blocked,language.tag+"/"+row.senseId);
   assert.equal(blocked.decision,"abstained",language.tag+"/"+row.senseId+": "+JSON.stringify(blocked));
   adversarialAbstentions++;
   const bare=analyzeLanguageSemanticContext({languageTag:language.tag,startUtf16:0,text:row.surfaceForm,entries:loaded.entries});
   const bareOccurrence=bare.occurrences.find(item=>item.surfaceForm===row.surfaceForm);
   assert.ok(bareOccurrence,language.tag+"/"+row.senseId);
   assert.equal(bareOccurrence.decision,"abstained");
   contextFreeAbstentions++;
  }
 }
 assert.equal(resolved,60);
 assert.equal(adversarialAbstentions,60);
 assert.equal(contextFreeAbstentions,60);
});


test("loads the 30 verified semantic packages into the live three-engine specialist and preserves review provenance",async()=>{
 const packages=[];
 for(const language of LANGUAGE_CATALOG){
  const manifestUrl=new URL("../data/own-language-packs/semantic-context/packages/"+language.tag+"/manifest.json",import.meta.url);
  const manifest=JSON.parse(await readFile(manifestUrl,"utf8"));
  const resource=manifest.resources.find(item=>item.family==="semantic-context");
  assert.ok(resource,language.tag+": semantic package resource");
  const bytes=await readFile(new URL(resource.relativePath,manifestUrl));
  packages.push({languageTag:language.tag,manifest,assets:[{resourceId:resource.resourceId,bytes}]});
 }
 const iso6393={
  en:"eng",zh:"zho",es:"spa",fr:"fra",de:"deu",ru:"rus",ja:"jpn",pt:"por",it:"ita",
  ar:"ara",ko:"kor",nl:"nld",hi:"hin",bn:"ben",ur:"urd",tr:"tur",pl:"pol",sv:"swe",
  fa:"fas",id:"ind",vi:"vie",el:"ell",he:"heb",uk:"ukr",ro:"ron",cs:"ces",th:"tha",
  da:"dan",no:"nor",ta:"tam"
 };
 const completeSet=await loadRuntime30ApprovedSemanticContextPackages(packages);
 assert.equal(completeSet.status,"loaded");
 assert.equal(completeSet.languageCount,30);
 assert.equal(completeSet.entryCount,60);
 const englishEntries=selectApprovedLanguageSemanticContextEntriesForExactLocale(completeSet.entries,"en");
 assert.ok(englishEntries);
 assert.equal(englishEntries.length,2);
 const unverifiedCopy=selectApprovedLanguageSemanticContextEntriesForExactLocale([...completeSet.entries],"en");
 assert.equal(unverifiedCopy,null,"a copied, unverified array must not gain package verification");
 const directSemantic=analyzeLanguageSemanticContext({
  languageTag:"en",startUtf16:0,text:"Mira opened the side door before dawn.",entries:englishEntries
 });
 assert.equal(directSemantic.status,"complete");
 assert.equal(directSemantic.occurrences[0]?.selectedSenseId,"physical-opening");
 const incompleteSet=await loadRuntime30ApprovedSemanticContextPackages(packages.filter(item=>item.languageTag!=="ar"));
 assert.equal(incompleteSet.status,"unavailable");
 assert.deepEqual(incompleteSet.missingLanguages,["ar"]);
 const duplicateSet=await loadRuntime30ApprovedSemanticContextPackages([...packages,packages[0]]);
 assert.equal(duplicateSet.status,"rejected");

 const accumulator=createCharacterNgramAccumulator();
 const documents=LANGUAGE_CATALOG.map(language=>({
  sourceId:"semantic-context-bundle-fixture-"+language.tag,
  languageTag:language.tag,
  text:"Multilingual fixture "+language.tag+" for bundle integration."
 }));
 for(const language of LANGUAGE_CATALOG){
  addCharacterNgramRecord(accumulator,{
   languageBase:language.tag,
   sourceLanguageCode:iso6393[language.tag],
   text:"Multilingual fixture "+language.tag+" for bundle integration.",
   source:"semantic-context-bundle-fixture-"+language.tag,
   license:"project-owned"
  });
 }
 const profile=finalizeCharacterNgramModel(accumulator,{alpha:0.1,manifestSha256:"c".repeat(64)});
 const profileJson=JSON.stringify(profile,null,2)+"\n";
 const neuralCheckpoint=trainRuntime30NeuralModel(documents,{
  authorizedSourceIds:new Set(documents.map(document=>document.sourceId)),
  manifestSha256:"d".repeat(64),seed:301215,epochs:1,embeddingSize:4,maxVocabulary:512
 });
 const created=await createRuntime30EngineBundleWithSemanticContextPackages({
  statistical:{profileJson,profileSha256:createHash("sha256").update(profileJson).digest("hex")},
  neuralCheckpoint,
  semanticContextPackages:packages
 });
 assert.equal(created.status,"ready",JSON.stringify(created.error));
 assert.equal(created.semanticContextLanguageCount,30);
 assert.equal(created.semanticContextEntryCount,60);
 assert.equal(created.semanticContextResourceIntegrity.length,30);
 for(const item of packages){
  const resource=item.manifest.resources.find(entry=>entry.family==="semantic-context");
  const verified=created.semanticContextResourceIntegrity.find(entry=>entry.languageTag===item.languageTag);
  assert.ok(verified,item.languageTag+": integrity receipt exists");
  assert.equal(verified.sha256,resource.sha256,item.languageTag+": verified SHA-256 matches manifest");
  assert.equal(verified.byteLength,resource.byteLength,item.languageTag+": verified byte length matches manifest");
 }
 const sourceRows=(await readFile(new URL("../data/own-language-packs/drafts/own-original-lexical-polysemy-open-60-v0.1.0.jsonl",import.meta.url),"utf8"))
  .trim().split("\n").map(line=>JSON.parse(line));
 for(const language of LANGUAGE_CATALOG){
  const row=sourceRows.find(item=>item.languageCode===language.tag&&item.senseId==="physical-opening");
  assert.ok(row,language.tag+": physical opening sample");
  const result=await created.bundle.linguisticSpecialist.analyze({
   text:row.sentence,languageTag:language.tag,requestedLayers:["semantics"]
  });
  const evidence=result.evidence.find(item=>item.layer==="semantics");
  assert.ok(evidence,language.tag+": semantic evidence");
  assert.equal(evidence.status,"candidate",language.tag);
  const occurrence=evidence.payload.occurrences.find(item=>item.surfaceForm===row.surfaceForm);
  assert.ok(occurrence,language.tag+": contextual occurrence");
  assert.equal(occurrence.decision,"resolved",language.tag);
  assert.equal(occurrence.selectedSenseId,"physical-opening",language.tag);
  const candidate=occurrence.candidates.find(item=>item.senseId==="physical-opening");
  assert.ok(candidate,language.tag+": selected semantic candidate");
  assert.ok(evidence.provenance.includes(candidate.provenance.resourceId),language.tag+": resource ID provenance");
  assert.ok(evidence.provenance.includes(candidate.provenance.resourceSha256),language.tag+": resource SHA-256 provenance");
  assert.ok(evidence.provenance.includes(candidate.provenance.reviewEvidenceReference),language.tag+": review evidence provenance");
  assert.ok(evidence.provenance.includes(candidate.provenance.aiReviewReferences[0]),language.tag+": primary AI review provenance");
  assert.ok(evidence.provenance.includes(candidate.provenance.aiReviewReferences[1]),language.tag+": adversarial AI review provenance");
 }
 const bengali=sourceRows.find(item=>item.languageCode==="bn"&&item.senseId==="physical-opening");
 assert.ok(bengali);
 const integrated=await analyzeWithRuntime30Engines(created.bundle,{
  text:bengali.sentence,
  languageTag:"bn",
  requestedLayers:["semantics"]
 });
 assert.equal(integrated.status,"complete");
 assert.deepEqual(integrated.executedEngines,["statistical","neural","linguistic-specialist"]);
 const integratedSemantic=integrated.evidence.find(item=>item.engine==="linguistic-specialist"&&item.layer==="semantics");
 assert.ok(integratedSemantic);
 assert.equal(integratedSemantic.status,"candidate");
 assert.equal(integratedSemantic.payload.occurrences.find(item=>item.surfaceForm===bengali.surfaceForm)?.selectedSenseId,"physical-opening");
});

