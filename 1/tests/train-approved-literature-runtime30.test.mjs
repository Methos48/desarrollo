import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {evaluateRuntime30StatisticalWithinWorkHoldout,trainApprovedLiteratureRuntime30,parseApprovedTrainingOptions,splitRuntime30TrainingHoldout,capRuntime30NeuralTrainingDocuments,resolveRuntime30NeuralEpochs,resolveRuntime30ForceNeuralRetrain,resolveRuntime30ForceFullRetrain,resolveRuntime30NeuralEmbeddingSize,RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE,RUNTIME30_NEURAL_MAX_VOCABULARY,RUNTIME30_VARIANT_NEURAL_EMBEDDING_SIZE,RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET,RUNTIME30_NEURAL_INITIAL_LEARNING_RATE,RUNTIME30_TURKISH_FILTERED_EMPTY_MACOCU_SOURCE_ID,RUNTIME30_NEURAL_ADAPTER_LEARNING_RATE_SCALE,shouldForceRuntime30NeuralRetrain,selectRuntime30StatisticalScoringAlphaUsingInternalHoldout,resolveRuntime30NeuralPrePostHoldoutBudget,selectRuntime30IndependentHoldoutSources,selectRuntime30NeuralCrossWorkDevelopmentSources,assertRuntime30IndependentHoldoutPolicy,isApprovedTransientSourceFailure,resolveRuntime30TrainingSourceFamilyKey,validateAcquisitionFailureReport,writePrivateFilesTransaction,forEachRuntime30UnicodeChunk,splitRuntime30TrainingHoldoutText,takeRuntime30UnicodePrefix,takeRuntime30UnicodePrefixByCodePoints,RUNTIME30_SPECIALIST_HOLDOUT_CODE_POINT_BUDGET,RUNTIME30_BOOTSTRAP_STATISTICAL_BASELINE_FRACTION,RUNTIME30_BOOTSTRAP_NEURAL_BASELINE_EPOCHS,compareRuntime30PerLanguageMetrics,compareRuntime30NeuralEpochQuality,shouldSelectRuntime30NeuralEpochCandidate,compareRuntime30NeuralLearningRateCandidate,RUNTIME30_NEURAL_FULL_REBUILD_LR_TRIAL_MULTIPLIER,RUNTIME30_NEURAL_FULL_REBUILD_LR_MIN_MEAN_NLL_IMPROVEMENT,inspectRuntime30NovelNeuralVocabulary,selectRuntime30UnseenNeuralTrainingDocuments,selectRuntime30AdapterCalibrationHoldoutDocuments,RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES} from "../scripts/train-approved-literature-runtime30.mjs";
import {sampleTextEvenly,resolveRuntime30SourceVersion} from "../scripts/acquire-train-approved-literature-runtime30.mjs";
import {createCharacterNgramAccumulator,addCharacterNgramRecord,finalizeCharacterNgramModel,scoreTextWithCharacterNgramProfiles} from "../scripts/train-character-ngram-profiles.mjs";
import {segmentExtendedGraphemes} from "../dist/unicode-grapheme-segmentation.js";
import { selectRuntime30NeuralAdaptersWithoutHoldoutRegression,selectRuntime30NeuralAdaptersUsingCrossWorkHoldout } from "../scripts/runtime30-neural-adapter-selection.mjs";
import { RUNTIME30_THAI_OLDBOOK_WORKS } from "../scripts/runtime30-thai-oldbooks-manifest.mjs";
import { resolveRuntime30StatisticalSourceDiversityPolicy, selectRuntime30StatisticalCrossWorkUpdateWithoutHoldoutRegression, selectRuntime30StatisticalBootstrapProfileUsingCrossWorkHoldout, selectRuntime30StatisticalProfileUsingInternalHoldout } from "../scripts/runtime30-statistical-adapter-selection.mjs";

const hash=value=>createHash("sha256").update(value).digest("hex");
const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
import {createRuntime30TrainingSourceVersionId,migrateRuntime30PrivateCheckpointBundleSourceVersionIds,buildRuntime30EngineSourcePartition} from "../scripts/train-approved-literature-runtime30.mjs";
import {auditRuntime30IncrementalSourceDiversity} from "../scripts/train-approved-literature-runtime30.mjs";

test("training requires the exact versioned owner-approved independent holdout policy",()=>{
 assert.equal(assertRuntime30IndependentHoldoutPolicy({
  policySchema:RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES.schema
 }),true);
 for(const selection of [undefined,null,{}, {policySchema:"runtime30-independent-holdout-source-types/0"}]){
  assert.throws(()=>assertRuntime30IndependentHoldoutPolicy(selection),
   {code:"INDEPENDENT_HOLDOUT_POLICY_SCHEMA_MISMATCH"});
 }
});

test("one new work in an affected language escalates incremental mode to full retraining",()=>{
 const sources=[
  {sourceId:"new-arabic-work",languageBase:"ar",sourceType:"cc0-repository-file",sourceRepo:"owner/arabic",author:"Arabic Author"},
  {sourceId:"new-urdu-work",languageBase:"ur",sourceType:"commons-urdu-public-domain-scan",author:"Urdu Author"}
 ];
 const allowedSources=new Map(sources.map(source=>[source.sourceId,source]));
 const version=id=>id+"@"+hash("source-version:"+id);
 const result=auditRuntime30IncrementalSourceDiversity({
  documents:[
   {languageTag:"ar",sourceId:version("new-arabic-work"),text:"private training bytes"},
   {languageTag:"ur",sourceId:version("new-urdu-work"),text:"private training bytes"},
   {languageTag:"en",sourceId:version("old-english-work"),text:"already trained"}
  ],
  baselineTrainedSourceIds:new Set(["old-english-work"]),
  allowedSources
 });
 assert.equal(result.requiresFullRetrain,true);
 assert.deepEqual(result.affectedLanguageTags,["ar","ur"]);
 assert.deepEqual(result.perLanguage.map(row=>row.newSourceCount),[1,1]);
 assert.ok(result.perLanguage.every(row=>row.reason==="insufficient-new-works-for-neural-leave-one-work-out"));
 assert.equal(JSON.stringify(result).includes("private training bytes"),false);
});

test("three new source families allow independent incremental leave-one-work-out selection",()=>{
 const sources=[
  {sourceId:"en-mcm",languageBase:"en",sourceType:"cc0-repository-file",sourceRepo:"owner/classics",author:"Author M",workLicense:"Public domain in the United States",rightsProofUrl:"https://example.org/rights/mcm"},
  {sourceId:"en-gutenberg",languageBase:"en",sourceType:"project-gutenberg",author:"Author G",workLicense:"Public domain in the United States",rightsProofUrl:"https://example.org/rights/gutenberg"},
  {sourceId:"en-commons",languageBase:"en",sourceType:"commons-public-domain-scan",author:"Author C",workLicense:"Public domain in India",rightsProofUrl:"https://example.org/rights/commons"}
 ];
 const allowedSources=new Map(sources.map(source=>[source.sourceId,source]));
 const version=id=>id+"@"+hash("source-version:"+id);
 const result=auditRuntime30IncrementalSourceDiversity({
  documents:sources.map(source=>({languageTag:"en",sourceId:version(source.sourceId),text:"private training bytes"})),
  baselineTrainedSourceIds:new Set(),
  allowedSources
 });
 assert.equal(result.requiresFullRetrain,false);
 assert.deepEqual(result.affectedLanguageTags,[]);
 assert.equal(result.perLanguage[0].newSourceCount,3);
 assert.equal(result.perLanguage[0].neuralCrossWorkReady,true);
 assert.equal(result.perLanguage[0].statisticalSourceDiversityAccepted,true);
});

test("a revised version of one work cannot masquerade as two independent training works",()=>{
 const source={sourceId:"en-single-work",languageBase:"en",sourceType:"project-gutenberg",author:"One Author",workLicense:"Public domain in the United States",rightsProofUrl:"https://example.org/rights"};
 const allowedSources=new Map([[source.sourceId,source]]);
 const versionOne=source.sourceId+"@"+hash("version-one");
 const versionTwo=source.sourceId+"@"+hash("version-two");
 assert.throws(()=>auditRuntime30IncrementalSourceDiversity({
  documents:[
   {languageTag:"en",sourceId:versionOne,text:"private version one"},
   {languageTag:"en",sourceId:versionTwo,text:"private version two"}
  ],
  baselineTrainedSourceIds:new Set(),
  allowedSources
 }),{code:"RUNTIME30_INCREMENTAL_SOURCE_VERSION_CONFLICT"});
});

test("already-trained source versions do not trigger a pointless full rebuild",()=>{
 const version="existing-work@"+hash("existing-version");
 const result=auditRuntime30IncrementalSourceDiversity({
  documents:[{languageTag:"en",sourceId:version,text:"private training bytes"}],
  baselineTrainedSourceIds:new Set(["existing-work"]),
  allowedSources:new Map()
 });
 assert.equal(result.requiresFullRetrain,false);
 assert.deepEqual(result.perLanguage,[]);
});

test("statistical bootstrap selection aggregates leave-one-work-out metrics per language",()=>{
 const sourceIds=["work-a","work-b","work-c"];
 const sourceFamilyKeys=["family-a","family-b","family-b"];
 const sourceMetadata=sourceIds.map((sourceId,index)=>({
  sourceId,author:"Author "+index,workLicense:"Public domain in the United States",
  sourceType:"project-gutenberg",rightsProofUrl:"https://example.invalid/rights"
 }));
 const seenFolds=[];
 const baselineBySource={
  "work-a":{correctTop1:true,correctTop3:true,top1ScoreMargin:0.3,expectedLanguageScore:-1,expectedLanguageScoreGap:0.2},
  "work-b":{correctTop1:false,correctTop3:true,top1ScoreMargin:0.1,expectedLanguageScore:-2,expectedLanguageScoreGap:0.1},
  "work-c":{correctTop1:false,correctTop3:false,top1ScoreMargin:0.05,expectedLanguageScore:-3,expectedLanguageScoreGap:0.05}
 };
 const candidateBySource={
  "work-a":{correctTop1:true,correctTop3:true,top1ScoreMargin:0.2,expectedLanguageScore:-1.1,expectedLanguageScoreGap:0.19},
  "work-b":{correctTop1:true,correctTop3:true,top1ScoreMargin:0.3,expectedLanguageScore:-1.8,expectedLanguageScoreGap:0.15},
  "work-c":{correctTop1:false,correctTop3:false,top1ScoreMargin:0.25,expectedLanguageScore:-2.8,expectedLanguageScoreGap:0.1}
 };
 const result=selectRuntime30StatisticalBootstrapProfileUsingCrossWorkHoldout({
  languageBase:"en",sourceIds,holdoutSourceIds:sourceIds,sourceFamilyKeys,sourceMetadata,
  minimumSourceFamilies:2,minimumCrossFamilyTrainingSources:2,
  buildBaselineProfile(trainingIds,heldOut){
   assert.equal(trainingIds.includes(heldOut),false);
   seenFolds.push({kind:"baseline",heldOut,trainingIds});
   return {kind:"baseline",languages:[{languageBase:"en",sources:trainingIds}]};
  },
  buildCandidateProfile(trainingIds,heldOut){
   assert.equal(trainingIds.includes(heldOut),false);
   seenFolds.push({kind:"candidate",heldOut,trainingIds});
   return {kind:"candidate",languages:[{languageBase:"en",sources:trainingIds}]};
  },
  evaluateHoldout(profile,heldOut){
   return [{languageBase:"en",sourceId:heldOut,...(profile.kind==="baseline"?baselineBySource:candidateBySource)[heldOut]}];
  }
 });
 assert.equal(result.accepted,true);
 assert.equal(result.reason,"language-mean-improved-without-regression");
 assert.equal(result.sourceHoldoutsCompared,3);
 assert.equal(result.independentWholeWorkHoldoutUsedForSelection,false);
 assert.ok(result.regressions.length===0);
 assert.ok(result.improvedMetrics>=1);
 assert.equal(result.candidateMean.correctTop1,2/3);
 assert.ok(result.candidateMean.top1ScoreMargin>result.baselineMean.top1ScoreMargin);
 assert.equal(seenFolds.length,6);
});

test("statistical bootstrap selection rejects a language-level mean regression",()=>{
 const sourceIds=["work-a","work-b","work-c"];
 const sourceFamilyKeys=["family-a","family-b","family-b"];
 const sourceMetadata=sourceIds.map((sourceId,index)=>({
  sourceId,author:"Author "+index,workLicense:"Public domain in the United States",
  sourceType:"project-gutenberg",rightsProofUrl:"https://example.invalid/rights"
 }));
 const baseline={correctTop1:true,correctTop3:true,top1ScoreMargin:0.3,expectedLanguageScore:-1,expectedLanguageScoreGap:0.2};
 const candidate={correctTop1:true,correctTop3:true,top1ScoreMargin:0.4,expectedLanguageScore:-2,expectedLanguageScoreGap:0.3};
 const result=selectRuntime30StatisticalBootstrapProfileUsingCrossWorkHoldout({
  languageBase:"en",sourceIds,holdoutSourceIds:sourceIds,sourceFamilyKeys,sourceMetadata,
  minimumSourceFamilies:2,minimumCrossFamilyTrainingSources:2,
  buildBaselineProfile(trainingIds){return {kind:"baseline",languages:[{languageBase:"en",sources:trainingIds}]}},
  buildCandidateProfile(trainingIds){return {kind:"candidate",languages:[{languageBase:"en",sources:trainingIds}]}},
  evaluateHoldout(profile,sourceId){
   const isCandidate=profile.kind==="candidate";
   return [{languageBase:"en",sourceId,...(isCandidate?candidate:baseline)}];
  }
 });
 assert.equal(result.accepted,false);
 assert.equal(result.reason,"language-mean-internal-holdout-regression");
 assert.ok(result.regressions.some(row=>row.metric==="expectedLanguageScore"));
});

const SPECIALIST_DIAGNOSTIC_LAYER_NAMES=["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","cultural-pragmatics","idioms","ambiguity"];

test("stable source IDs do not change with sampling budget but do change with source content or rights",()=>{
 const item={
  sourceId:"source-es-mx",languageBase:"es",locale:"es-MX",sourceType:"cc0-repository-file",
  sourceVersion:"git:abcdef123456:books/es-MX/Author/Work.md",
  normalizedTextSha256:"a".repeat(64),workLicense:"Public domain in the United States",
  collectionLicense:"CC0-1.0",jurisdiction:"United States",sourceCommit:"abcdef123456",
  sourcePath:"books/es-MX/Author/Work.md",sourceEbookId:null,sourceBlobSha1:"b".repeat(40),
  sourceBlobSha256:null,rightsProofUrl:"https://example.invalid/rights",sourceProofUrl:null,
  sampleSha256:"c".repeat(64),sampledCodePoints:4000
 };
 const first=createRuntime30TrainingSourceVersionId(item);
 const resampled=createRuntime30TrainingSourceVersionId({...item,sampleSha256:"d".repeat(64),sampledCodePoints:120000});
 assert.equal(first,resampled);
 assert.notEqual(first,createRuntime30TrainingSourceVersionId({...item,normalizedTextSha256:"e".repeat(64)}));
 assert.notEqual(first,createRuntime30TrainingSourceVersionId({...item,workLicense:"CC0-1.0"}));
 assert.notEqual(first,createRuntime30TrainingSourceVersionId({...item,locale:"es-ES"}));
});

test("migrates legacy sampled-text checkpoint IDs only through their pinned content, source-version and rights ledger",()=>{
 const item={
  sourceId:"source-es-mx",languageBase:"es",locale:"es-MX",sourceType:"cc0-repository-file",
  sourceVersion:"git:abcdef123456:books/es-MX/Author/Work.md",
  normalizedTextSha256:"a".repeat(64),workLicense:"Public domain in the United States",
  collectionLicense:"CC0-1.0",jurisdiction:"United States",sourceCommit:"abcdef123456",
  sourcePath:"books/es-MX/Author/Work.md",sourceEbookId:null,sourceBlobSha1:"b".repeat(40),
  sourceBlobSha256:null,rightsProofUrl:"https://example.invalid/rights",sourceProofUrl:null,
  rawSourceSha256:"f".repeat(64),sampleSha256:"c".repeat(64),sampledCodePoints:4000
 };
 const legacyId=item.sourceId+"@"+item.sampleSha256+"@"+hash(item.workLicense).slice(0,16);
 const stableId=createRuntime30TrainingSourceVersionId(item);
 const bundle={
  schema:"runtime30-private-checkpoint-bundle/1",
  sourceLedger:[{...item,sourceVersionId:legacyId}],
  neuralCheckpoint:{sourceIds:[legacyId]},
  statisticalProfile:{languages:[{languageTag:"es",sources:[legacyId]}]}
 };
 const migrated=migrateRuntime30PrivateCheckpointBundleSourceVersionIds(bundle);
 assert.equal(migrated.migrated,true);
 assert.equal(migrated.remappedCount,1);
 assert.equal(migrated.bundle.sourceVersionIdPolicy,"runtime30-source-version/2");
 assert.equal(migrated.bundle.sourceLedger[0].sourceVersionId,stableId);
 assert.deepEqual(migrated.bundle.neuralCheckpoint.sourceIds,[stableId]);
 assert.deepEqual(migrated.bundle.statisticalProfile.languages[0].sources,[stableId]);
 const already=migrateRuntime30PrivateCheckpointBundleSourceVersionIds(migrated.bundle);
 assert.equal(already.migrated,false);
 assert.equal(already.bundle.sourceLedger[0].sourceVersionId,stableId);
 const incomplete=migrateRuntime30PrivateCheckpointBundleSourceVersionIds({
  ...bundle,sourceLedger:[{sourceVersionId:legacyId,sourceId:item.sourceId}]
 });
 assert.equal(incomplete.migrated,false);
 assert.equal(incomplete.status,"legacy-source-identity-migration-rejected");
});
test("accepts only allowlisted transient failures with the matching source language",()=>{
 const allowed=new Map(registry.sources.map(source=>[source.sourceId,source]));
 const source=registry.sources[0];
 for(const status of [404,408,410,425,429,500,503,599]){
  assert.equal(isApprovedTransientSourceFailure({sourceId:source.sourceId,languageBase:source.languageBase,errorCode:"SOURCE_HTTP_"+status},allowed),true);
 }
 assert.equal(isApprovedTransientSourceFailure({sourceId:source.sourceId,languageBase:source.languageBase,errorCode:"SOURCE_NETWORK_RETRIES_EXHAUSTED"},allowed),true);
 for(const failure of [
  {sourceId:source.sourceId,languageBase:"xx",errorCode:"SOURCE_HTTP_503"},
  {sourceId:source.sourceId,languageBase:"xx",errorCode:"SOURCE_NETWORK_RETRIES_EXHAUSTED"},
  {sourceId:source.sourceId,languageBase:source.languageBase,errorCode:"SOURCE_HTTP_400"},
  {sourceId:"not-allowlisted",languageBase:source.languageBase,errorCode:"SOURCE_HTTP_503"},
  {sourceId:source.sourceId,languageBase:source.languageBase,errorCode:"SOURCE_HTTP_400"},
  null
 ]) assert.equal(isApprovedTransientSourceFailure(failure,allowed),false);
 for(const languageBase of [...new Set(registry.sources.map(item=>item.languageBase))]){
  const languageSource=registry.sources.find(item=>item.languageBase===languageBase);
  assert.equal(isApprovedTransientSourceFailure({sourceId:languageSource.sourceId,languageBase,errorCode:"SOURCE_NETWORK_RETRIES_EXHAUSTED"},allowed),true);
  assert.equal(isApprovedTransientSourceFailure({sourceId:languageSource.sourceId,languageBase:"xx",errorCode:"SOURCE_NETWORK_RETRIES_EXHAUSTED"},allowed),false);
 }
});
const tempRoots=[];
async function temporaryDirectory(){
 const directory=await mkdtemp(path.join(os.tmpdir(),"runtime30-training-test-"));
 tempRoots.push(directory);
 return directory;
}
async function fakeValidation(options,dependencies){
 // Two transient test failures are assigned to a language with ample independent
 // works so every other language, including Turkish (3 authorized works), still
 // retains >=2 distinct training works after reserving one complete-work holdout.
 const sourceCounts=new Map();
 for(const source of registry.sources)sourceCounts.set(source.languageBase,(sourceCounts.get(source.languageBase)??0)+1);
 const sourcesByLocale=new Map();
 for(const source of registry.sources){
  const locale=typeof source.locale==="string"&&source.locale.length>0?source.locale:source.languageBase;
  const key=source.languageBase+"|"+locale;
  const group=sourcesByLocale.get(key)??{languageBase:source.languageBase,locale,sources:[],languageSourceCount:sourceCounts.get(source.languageBase)??0};
  group.sources.push(source);
  sourcesByLocale.set(key,group);
 }
 // Keep the failed works inside one locale that still has an acquired survivor,
 // so the failure fixture tests retry/quarantine logic without deleting a region.
 const fixtureFailureGroup=[...sourcesByLocale.values()]
  .filter(group=>group.languageSourceCount>=5&&group.sources.length>=3)
  .sort((left,right)=>right.sources.length-left.sources.length||
   right.languageSourceCount-left.languageSourceCount||
   left.languageBase.localeCompare(right.languageBase)||
   left.locale.localeCompare(right.locale))[0];
 const failedSources=fixtureFailureGroup?.sources.slice(0,2)??[];
 if(failedSources.length!==2||fixtureFailureGroup.languageSourceCount<5)
  throw new Error("The training test fixture needs two transient failures in one locale with a surviving work and at least five approved works in its base language.");
 const failedSourceIds=new Set(failedSources.map(source=>source.sourceId));
 for(const source of registry.sources){
  if(failedSourceIds.has(source.sourceId))continue;
  // Test-only synthetic fixture: include a stable shared output alphabet so the same-cycle baseline and candidate have >=64 comparable symbols. This is not training corpus or language-quality evidence.
  const sharedOutputVocabularyFixture="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=[]{};:,.?/";
  const unit="Proyecto propio de prueba "+source.languageBase+" "+source.sourceId+" — परीक्षण 語言🙂 "+sharedOutputVocabularyFixture+". ";
  const sourcesForLanguage=registry.sources.filter(item=>item.languageBase===source.languageBase&&!failedSourceIds.has(item.sourceId)).length;
  // Each synthetic test work must retain at least 1,000 code points after
  // the 25% within-source holdout split; this is test setup, not corpus evidence.
  const perSourceTarget=Math.min(options.maxCodePoints??4000,Math.max(2000,Math.ceil(12000/sourcesForLanguage)));
  const sample=Array.from(unit.repeat(perSourceTarget)).slice(0,perSourceTarget).join("");
  const rawSha256=hash("raw:"+source.sourceId);
  const sourceVersion=resolveRuntime30SourceVersion(source,rawSha256);
  await dependencies.onAcquiredSample(source,sample,{
   rawSha256,
   textSha256:hash(sample),
   rawBytes:sample.length*2,
   license:source.workLicense??source.collectionLicense,
   sourceUrl:"https://example.invalid/"+source.sourceId,
   proofUrl:"https://example.invalid/rights/"+source.sourceId,
   acquiredAtUtc:"2026-12-09T00:00:00.000Z",
   sourceVersion,
   sourceCommit:source.sourceCommit??null,
   sourcePath:source.path??null,
   sourceEbookId:source.ebookId??null,
   sourceBlobSha1:source.blobSha??null,
   sourceBlobSha256:source.blobSha256??null,
   ocr:source.languageBase==="id"?{engine:"test-fixture",unreviewed:true}:null,
   sampledCodePoints:Array.from(sample).length
  });
 }
 return {
  languagesRuntimeValidated:30,
  languagesWithTemporaryText:30,
  worksAcquired:registry.sources.length-failedSourceIds.size,
  sourceFailures:failedSources.map((source,index)=>({
   sourceId:source.sourceId,languageBase:source.languageBase,
   errorCode:index===0?"SOURCE_HTTP_429":"SOURCE_NETWORK_RETRIES_EXHAUSTED"
  })),
  trainingPerformed:false,
  layerCoverage:{morphosyntax:{executedLanguages:0}}
 };
}

test("selects one deterministic independent holdout work per base language and preserves a training work",()=>{
 const selection=selectRuntime30IndependentHoldoutSources(registry.sources);
 assert.equal(selection.sourceCount,30);
 assert.equal(selection.languagesEvaluated,30);
 assert.equal(selection.completeLanguageCoverage,true);
 assert.deepEqual(selection.missingLanguages,[]);
 assert.equal(new Set(selection.sourceIds).size,30);
 assert.equal(selection.perLanguage.length,30);
 const wholeWorkTypes=new Set(["cc0-thai-oldbooks-work","cc0-bengali-rabichaya-work","cc0-repository-file","project-gutenberg","commons-public-domain-scan","commons-hindi-public-domain-scan","commons-urdu-public-domain-scan","commons-vietnamese-public-domain-scan","commons-tamil-public-domain-scan","commons-arabic-public-domain-scan","commons-thai-public-domain-scan","commons-ukrainian-public-domain-scan","commons-farsi-public-domain-scan","soranoha-public-domain-plaintext","korean-expired-work-plaintext"]);
 const auxiliarySentenceTypes=new Set(["common-voice-sentence-collector","macocu-parallel-sentence-tsv"]);
 assert.ok(registry.sources.filter(source=>source.sourceType.startsWith("commons-")).every(source=>wholeWorkTypes.has(source.sourceType)),"every pinned Commons scan is a complete work eligible for an independent whole-work holdout");
 for(const item of selection.perLanguage){
  assert.equal(item.independentHoldoutAvailable,true,item.languageBase);
  assert.equal(item.trainingSourceCount,item.availableSourceCount-1,item.languageBase);
  assert.ok(item.trainingSourceCount>=1,item.languageBase);
  const selectedSource=registry.sources.find(source=>source.sourceId===item.holdoutSourceId);
  assert.ok(selectedSource,item.languageBase+" holdout source exists");
  assert.equal(item.holdoutSourceType,selectedSource.sourceType,item.languageBase+" source type");
  assert.equal(item.holdoutKind,wholeWorkTypes.has(selectedSource.sourceType)?"whole-work":"auxiliary-sentence-domain",item.languageBase+" holdout kind");
  assert.ok(wholeWorkTypes.has(selectedSource.sourceType)||auxiliarySentenceTypes.has(selectedSource.sourceType),item.languageBase+" source type is allowed");
 }
 assert.equal(selection.wholeWorkLanguagesEvaluated+selection.auxiliaryDomainLanguagesEvaluated,30);
 assert.ok(selection.wholeWorkLanguagesEvaluated>0);
 assert.ok(selection.auxiliaryDomainLanguagesEvaluated>0);
 assert.equal(selection.completeWholeWorkCoverage,false);
 const reversed=selectRuntime30IndependentHoldoutSources([...registry.sources].reverse());
 assert.deepEqual(reversed.sourceIds,selection.sourceIds);
 const turkish=registry.sources.filter(source=>source.languageBase!=="tr"||source.sourceId===registry.sources.find(item=>item.languageBase==="tr")?.sourceId);
 const partial=selectRuntime30IndependentHoldoutSources(turkish);
 assert.equal(partial.sourceCount,29);
 assert.equal(partial.completeLanguageCoverage,false);
 assert.deepEqual(partial.missingLanguages,["tr"]);
 const missingTurkish=partial.perLanguage.find(item=>item.languageBase==="tr");
 assert.equal(missingTurkish?.trainingSourceCount,1);
 assert.equal(missingTurkish?.availableSourceCount,1);
 assert.equal(missingTurkish?.auxiliaryDomainSourceCount,1);
 assert.equal(missingTurkish?.holdoutSourceId,null);
});
test("selects one deterministic source-disjoint whole-work neural development source per language",()=>{
 const release=selectRuntime30IndependentHoldoutSources(registry.sources);
 const releaseIds=new Set(release.sourceIds);
 const development=selectRuntime30NeuralCrossWorkDevelopmentSources(registry.sources,releaseIds);
 assert.equal(development.sourceCount,30);
 assert.equal(development.languagesEvaluated,30);
 assert.equal(development.completeLanguageCoverage,true);
 assert.equal(development.releaseHoldoutOverlapCount,0);
 assert.equal(new Set(development.sourceIds).size,30);
 const wholeWorkTypes=new Set(RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES.wholeWork);
 for(const item of development.perLanguage){
  assert.equal(wholeWorkTypes.has(item.developmentSourceType),true,item.languageBase);
  assert.equal(releaseIds.has(item.developmentSourceId),false,item.languageBase);
  assert.ok(item.remainingTrainingSourceCount>=2,item.languageBase);
  const selected=registry.sources.find(source=>source.sourceId===item.developmentSourceId);
  assert.ok(selected,item.languageBase+" development source exists");
  assert.equal(resolveRuntime30TrainingSourceFamilyKey(selected),item.developmentSourceFamily);
  const remaining=registry.sources.filter(source=>
   source.languageBase===item.languageBase&&
   source.sourceId!==item.developmentSourceId&&
   !releaseIds.has(source.sourceId)
  );
  assert.ok(remaining.length>=2,item.languageBase+" retains at least two fold-training works");
 }
 const reversed=selectRuntime30NeuralCrossWorkDevelopmentSources(
  [...registry.sources].reverse(),releaseIds
 );
 assert.deepEqual(reversed.sourceIds,development.sourceIds);
});

test("rejects a neural development split that leaves fewer than two training works",()=>{
 const release=selectRuntime30IndependentHoldoutSources(registry.sources);
 const releaseIds=new Set(release.sourceIds);
 const korean=registry.sources.filter(source=>source.languageBase==="ko"&&!releaseIds.has(source.sourceId));
 assert.ok(korean.length>=2);
 const narrowed=registry.sources.filter(source=>
  source.languageBase!=="ko"||
  source.sourceId===release.perLanguage.find(item=>item.languageBase==="ko").holdoutSourceId||
  source.sourceId===korean[0].sourceId
 );
 assert.throws(
  ()=>selectRuntime30NeuralCrossWorkDevelopmentSources(narrowed,releaseIds),
  {code:"NEURAL_CROSS_WORK_DEVELOPMENT_SOURCE_UNAVAILABLE"}
 );
});

test("Godan becomes an independent whole-work Hindi holdout when prior Hindi sources were trained",()=>{
 const godanId="commons-hi-godan-1936";
 const previouslyTrainedHindi=new Set(registry.sources
  .filter(source=>source.languageBase==="hi"&&source.sourceId!==godanId)
  .map(source=>source.sourceId+"@previous-content-sha@previous-license-sha"));
 const selection=selectRuntime30IndependentHoldoutSources(registry.sources,previouslyTrainedHindi);
 const hindi=selection.perLanguage.find(item=>item.languageBase==="hi");
 assert.ok(hindi);
 assert.equal(hindi.availableSourceCount,6);
 assert.equal(hindi.wholeWorkSourceCount,5);
 assert.equal(hindi.auxiliaryDomainSourceCount,1);
 assert.equal(hindi.unsupportedSourceTypeCount,0);
 assert.equal(hindi.holdoutSourceId,godanId);
 assert.equal(hindi.holdoutSourceType,"commons-hindi-public-domain-scan");
 assert.equal(hindi.holdoutKind,"whole-work");
 assert.equal(hindi.baselineIndependentHoldoutAvailable,true);
 assert.equal(hindi.holdoutSourcePreviouslyTrained,false);
});

test("selects the Korean KCC full novel as a whole-work holdout when it is the only new Korean work",()=>{
 const koreanWorkId="kcc-ko-un-su-joeun-nal-1924";
 const previouslyTrainedKoreanSources=new Set(registry.sources
  .filter(source=>source.languageBase==="ko"&&source.sourceId!==koreanWorkId)
  .map(source=>source.sourceId));
 const selection=selectRuntime30IndependentHoldoutSources(registry.sources,previouslyTrainedKoreanSources);
 const korean=selection.perLanguage.find(item=>item.languageBase==="ko");
 assert.ok(korean);
 assert.equal(korean.availableSourceCount,6);
 assert.equal(korean.wholeWorkSourceCount,5);
 assert.equal(korean.auxiliaryDomainSourceCount,1);
 assert.equal(korean.unsupportedSourceTypeCount,0);
 assert.equal(korean.holdoutSourceId,koreanWorkId);
 assert.equal(korean.holdoutSourceType,"korean-expired-work-plaintext");
 assert.equal(korean.holdoutKind,"whole-work");
 assert.equal(korean.baselineIndependentHoldoutAvailable,true);
 assert.equal(korean.holdoutSourcePreviouslyTrained,false);
});

test("Manoesia remains in Indonesian training while an existing complete work supplies the independent holdout",()=>{
 const selection=selectRuntime30IndependentHoldoutSources(registry.sources);
 const indonesian=selection.perLanguage.find(item=>item.languageBase==="id");
 const manoesia=registry.sources.find(item=>item.sourceId==="commons-id-manoesia-1930");
 assert.ok(indonesian);
 assert.ok(manoesia);
 assert.equal(indonesian.holdoutKind,"whole-work");
 assert.equal(indonesian.wholeWorkSourceCount,5);
 assert.equal(indonesian.auxiliaryDomainSourceCount,1);
 assert.notEqual(indonesian.holdoutSourceId,manoesia.sourceId);
 // Four complete books plus the Common Voice auxiliary source remain on the
 // training side; trainingSourceCount counts both eligible source classes.
 assert.equal(indonesian.trainingSourceCount,5);
 assert.equal(selection.sourceIds.includes(manoesia.sourceId),false);
});
test("does not misclassify sentence-only auxiliary corpora as complete-work holdouts",()=>{
 const withoutFrenchWorks=registry.sources.filter(source=>source.languageBase!=="fr"||source.sourceType==="common-voice-sentence-collector");
 const partial=selectRuntime30IndependentHoldoutSources(withoutFrenchWorks);
 assert.equal(partial.sourceCount,29);
 assert.equal(partial.completeLanguageCoverage,false);
 assert.deepEqual(partial.missingLanguages,["fr"]);
 const french=partial.perLanguage.find(item=>item.languageBase==="fr");
 assert.equal(french.availableSourceCount,1);
 assert.equal(french.auxiliaryDomainSourceCount,1);
  assert.equal(french.trainingSourceCount,1);
 assert.equal(french.holdoutSourceId,null);
 assert.equal(french.independentHoldoutAvailable,false);
});
test("keeps an exact-base Urdu whole-work holdout when all three Urdu scan acquisitions fail",()=>{
 const unavailable=new Set([
  "commons-ur-asbab-e-baghawat-e-hind-1864",
  "commons-ur-deewan-e-muneer-1847",
  "commons-ur-huqooq-e-niswan-1898"
 ]);
 const acquired=registry.sources.filter(source=>!unavailable.has(source.sourceId));
 const selection=selectRuntime30IndependentHoldoutSources(acquired);
 assert.equal(selection.policySchema,RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES.schema);
 const urdu=selection.perLanguage.find(item=>item.languageBase==="ur");
 assert.ok(urdu);
 // Derive coverage from the current owner-approved registry: later additions
 // must not make this regression test stale or encourage deleting valid works.
 const wholeWorkTypes=new Set(RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES.wholeWork);
 const auxiliaryTypes=new Set(RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES.auxiliary);
 const eligible=acquired.filter(source=>source.languageBase==="ur"&&(wholeWorkTypes.has(source.sourceType)||auxiliaryTypes.has(source.sourceType)));
 const wholeWorks=eligible.filter(source=>wholeWorkTypes.has(source.sourceType));
 const auxiliary=eligible.filter(source=>auxiliaryTypes.has(source.sourceType));
 const baseWholeWorks=wholeWorks.filter(source=>
  (source.locale??source.expectedLanguage??source.languageBase)===source.languageBase
 );
 assert.equal(urdu.availableSourceCount,eligible.length);
 assert.equal(urdu.wholeWorkSourceCount,wholeWorks.length);
 assert.equal(urdu.auxiliaryDomainSourceCount,auxiliary.length);
 assert.equal(urdu.baseWholeWorkSourceCount,baseWholeWorks.length);
 assert.equal(urdu.unseenSourceCount,eligible.length);
 assert.equal(urdu.holdoutKind,"whole-work");
 assert.equal(urdu.independentHoldoutAvailable,true);
 assert.equal(urdu.trainingSourceCount,eligible.length-1);
 assert.ok(baseWholeWorks.some(source=>source.sourceId===urdu.holdoutSourceId));
 assert.notEqual(urdu.holdoutSourceId,"common-voice-sentence-collector-ur");
});

test("prefers an exact-base sentence-domain holdout over withholding a unique regional work",()=>{
  const selection=selectRuntime30IndependentHoldoutSources(registry.sources);
  const french=selection.perLanguage.find(item=>item.languageBase==="fr");
  assert.equal(french.holdoutKind,"auxiliary-sentence-domain");
  assert.equal(french.holdoutSourceType,"common-voice-sentence-collector");
  const selected=new Set(selection.sourceIds);
  const frenchRegionalWorks=registry.sources.filter(source=>source.languageBase==="fr"&&source.sourceType==="cc0-repository-file");
  assert.ok(frenchRegionalWorks.length>0);
  assert.ok(frenchRegionalWorks.every(source=>!selected.has(source.sourceId)),"regional works remain in training");
});
test("prefers a newly acquired Romanian work for the independent holdout when Common Voice was already trained",()=>{
 const dracorId="dracor-ro-carlanii-1849";
 const priorRomanian=registry.sources.filter(source=>source.languageBase==="ro"&&source.sourceId!==dracorId)
  .map(source=>source.sourceId+"@previous-content-sha@previous-license-sha");
 const selection=selectRuntime30IndependentHoldoutSources(registry.sources,new Set(priorRomanian));
 const romanian=selection.perLanguage.find(item=>item.languageBase==="ro");
 assert.ok(romanian);
 assert.equal(romanian.baselineIndependentHoldoutAvailable,true);
 assert.equal(romanian.holdoutSourcePreviouslyTrained,false);
 assert.equal(romanian.holdoutSourceId,dracorId);
 assert.ok(!selection.sourceIds.includes("common-voice-sentence-collector-ro"));
});
test("reserves a newly unseen Chinese work when same-locale companion works are already in the baseline",()=>{
 const chinese=registry.sources.filter(source=>source.languageBase==="zh");
 const candidate=chinese.find(source=>source.locale==="zh-Hant"&&source.sourceType==="cc0-repository-file");
 assert.ok(candidate,"the test needs a Chinese regional work");
 const prior=new Set(chinese.filter(source=>source.sourceId!==candidate.sourceId)
  .map(source=>source.sourceId+"@previous-content-sha@previous-license-sha"));
 const selection=selectRuntime30IndependentHoldoutSources(registry.sources,prior);
 const chineseHoldout=selection.perLanguage.find(item=>item.languageBase==="zh");
 assert.equal(chineseHoldout.independentHoldoutAvailable,true);
 assert.equal(chineseHoldout.holdoutSourceId,candidate.sourceId);
 assert.equal(chineseHoldout.holdoutSourcePreviouslyTrained,false);
 assert.equal(chineseHoldout.holdoutKind,"whole-work");
 assert.equal(chineseHoldout.trainingSourceCount,chineseHoldout.availableSourceCount-1);
});
test("excludes new source IDs whose normalized content duplicates a previously trained work",()=>{
 const candidateSources=registry.sources.map(source=>({
  ...source,normalizedTextSha256:source.normalizedTextSha256??hash(source.sourceId)
 }));
 const spanish=candidateSources.filter(source=>source.languageBase==="es");
 assert.ok(spanish.length>=2);
 const previouslyTrainedHash=spanish[0].normalizedTextSha256??"a".repeat(64);
 const duplicate={...spanish[1],sourceId:spanish[1].sourceId+"-duplicate-content",normalizedTextSha256:previouslyTrainedHash};
 const withDuplicate=candidateSources.map(source=>source.sourceId===spanish[1].sourceId?duplicate:source);
 const priorVersions=[spanish[0].sourceId+"@previous-content-sha@previous-license-sha"];
 const selection=selectRuntime30IndependentHoldoutSources(withDuplicate,new Set(priorVersions),new Set([previouslyTrainedHash]));
 const selectedSpanish=withDuplicate.find(source=>source.sourceId===selection.perLanguage.find(item=>item.languageBase==="es").holdoutSourceId);
 assert.notEqual(selectedSpanish.normalizedTextSha256,previouslyTrainedHash);
 assert.equal(selection.perLanguage.find(item=>item.languageBase==="es").holdoutSourcePreviouslyTrained,false);
});

test("rejects malformed normalized content hashes even when no baseline checkpoint exists",()=>{
 const candidates=registry.sources.map((source,index)=>index===0
  ?{...source,normalizedTextSha256:"not-a-sha256-digest"}
  :source
 );
 assert.throws(()=>selectRuntime30IndependentHoldoutSources(candidates),
  {code:"INDEPENDENT_HOLDOUT_SOURCE_INVALID"});
});

test("rejects content-hash-unverifiable candidates when the baseline contains trained-content hashes",()=>{
 const candidates=registry.sources.map(source=>{
  if(source.languageBase!=="es")return {
   ...source,normalizedTextSha256:source.normalizedTextSha256??hash(source.sourceId)
  };
  const {normalizedTextSha256,...withoutHash}=source;
  return withoutHash;
 });
 const selection=selectRuntime30IndependentHoldoutSources(
  candidates,
  new Set(["previous-spanish-work@previous-content-sha@previous-license-sha"]),
  new Set(["a".repeat(64)])
 );
 assert.equal(selection.sourceCount,29);
 assert.equal(selection.completeLanguageCoverage,false);
 assert.deepEqual(selection.missingLanguages,["es"]);
 const spanish=selection.perLanguage.find(item=>item.languageBase==="es");
 assert.equal(spanish.independentHoldoutAvailable,false);
 assert.equal(spanish.baselineIndependentHoldoutAvailable,false);
});
 
test("refuses baseline holdouts when every candidate work was already used for training",()=>{
 const previousSources=new Set(registry.sources.map(source=>source.sourceId+"@previous-content-sha@previous-license-sha"));
 const selection=selectRuntime30IndependentHoldoutSources(registry.sources,previousSources);
 assert.equal(selection.sourceCount,0);
 assert.equal(selection.completeLanguageCoverage,false);
 assert.equal(selection.missingLanguages.length,30);
 assert.ok(selection.perLanguage.every(item=>item.baselineIndependentHoldoutAvailable===false));
 assert.ok(selection.perLanguage.every(item=>item.independentHoldoutAvailable===false));
 assert.ok(selection.perLanguage.every(item=>item.holdoutSourcePreviouslyTrained===true));
});
test("newly authorized full works can supply independent holdouts without reusing prior training sources",()=>{
 const addedSourceIds=new Set([
  "commons-ur-asbab-e-baghawat-e-hind-1864",
  "commons-vi-co-nhan-dam-luan-1929",
  "commons-ta-panchathanthiram-1898",
  "commons-ar-qatf-alzuhur-1885",
  "commons-ar-bughyat-al-multamis-1884",
  "commons-id-manoesia-1930",
  "commons-ur-deewan-e-muneer-1847",
  "commons-ur-huqooq-e-niswan-1898",
  "commons-th-private-international-law-1936",
   "commons-uk-zlodii-klenovi-lystky-1928",
  "dracor-ro-carlanii-1849",
  "project-gutenberg-fa-five-selected-short-stories-46740",
  "project-gutenberg-nl-hilda-van-suylenburg-65536",
  "project-gutenberg-nl-klimop-59353",
  "project-gutenberg-nl-majoor-frans-20794",
  "project-gutenberg-nl-mei-droom-26530",
  "project-gutenberg-nl-onder-de-mooren-36973",
  "project-gutenberg-da-pelle-eroboreren-76563",
  "project-gutenberg-da-samlede-vaerker-24486",
  "project-gutenberg-el-poios-fo-34133",
  "project-gutenberg-ro-poezii-35323",
  "project-gutenberg-ro-tara-mea-65565",
  "project-gutenberg-sv-mor-i-sutre-17015",
  "project-gutenberg-sv-elsa-52966",
  "project-gutenberg-sv-nyarsafton-50112",
  "project-gutenberg-sv-forvillelser-21862",
  "project-gutenberg-cs-citanka-skoly-59765",
  "project-gutenberg-cs-cviceni-malickych-16843",
  "project-gutenberg-cs-sto-jisker-ethickych-68828",
  "project-gutenberg-es-la-regenta-17073",
  "project-gutenberg-es-el-abuelo-66488",
  "project-gutenberg-es-niebla-49836",
  "project-gutenberg-es-azul-52894",
  "project-gutenberg-es-fortunata-jacinta-17013",
  "project-gutenberg-es-tradiciones-peruanas-21282",
  "mcm-tr-story-diyet-1918",
  "mcm-tr-story-falaka-1917",
  "project-gutenberg-zh-zhao-hua-xi-shi-25271",
  "project-gutenberg-zh-yu-li-hun-25521",
  "project-gutenberg-zh-xia-pian-qi-wen-27768",
  "project-gutenberg-he-bet-nekhot-ha-alakhot-43740",
  "project-gutenberg-he-hazofe-lebeit-israel-45252",
  "project-gutenberg-no-vildanden-13041",
  "project-gutenberg-no-styggen-34183",
  "project-gutenberg-no-markens-grode-43724",
  "project-gutenberg-ru-duhovnye-ody-14741",
  "project-gutenberg-ru-krasavitse-tabak-5316",
  "project-gutenberg-pl-jeden-miesiac-28014",
  "project-gutenberg-pl-moja-beatrice-27871",
  "project-gutenberg-pl-pobudka-27928",
  "project-gutenberg-pl-threny-27208",
  "project-gutenberg-pl-wieslaw-27835",
  "soranoha-ja-000773_000148",
  "soranoha-ja-000789_000148",
  "soranoha-ja-056041_000064",
  "soranoha-ja-056042_000064",
  "soranoha-ja-000069_000879",
  "soranoha-ja-000031_000879",
  "soranoha-ja-045224_000129",
  "soranoha-ja-043537_000305",
  "soranoha-ja-004565_000050",
  "soranoha-ja-051307_000885",
  "soranoha-ja-001502_000158",
  "soranoha-ja-001409_000038",
  "soranoha-ja-002522_000129",
  "soranoha-ja-050306_000158",
  "soranoha-ja-000775_000148",
  "soranoha-ja-001087_000050",
  "soranoha-ja-000132_000879",
  "soranoha-ja-057350_000305",
  "soranoha-ja-000668_000885",
  "soranoha-ja-055675_000064",
  "soranoha-ja-043243_000038",
  "project-gutenberg-it-cosi-parlarono-due-imbecilli-79683",
  "kcc-ko-un-su-joeun-nal-1924",
  "commons-hi-godan-1936",
  "commons-hi-hindi-sahitya-ka-itihas-1929",
  "commons-fa-chahar-maqaleh-1927",
  "commons-ta-thenmozhi-varalaru-1920"
 ]);
 const priorRegistry=registry.sources.filter(source=>!addedSourceIds.has(source.sourceId));
 const prior=selectRuntime30IndependentHoldoutSources(priorRegistry);
 const priorHoldoutIds=new Set(prior.sourceIds);
 const previouslyTrainedVersions=priorRegistry
  .filter(source=>!priorHoldoutIds.has(source.sourceId))
  .map(source=>source.sourceId+"@previous-content-sha@previous-license-sha");
 const previouslyTrainedIds=new Set(previouslyTrainedVersions.map(version=>version.split("@",1)[0]));
 const expanded=selectRuntime30IndependentHoldoutSources(registry.sources,new Set(previouslyTrainedVersions));
 assert.equal(priorRegistry.length,registry.sources.length-addedSourceIds.size);
 assert.equal(expanded.sourceCount,30);
 assert.equal(expanded.languagesEvaluated,30);
 assert.ok(expanded.perLanguage.every(item=>item.baselineIndependentHoldoutAvailable===true));
 assert.ok(expanded.perLanguage.every(item=>item.holdoutSourcePreviouslyTrained===false));
 assert.ok(expanded.sourceIds.every(sourceId=>!previouslyTrainedIds.has(sourceId)),
  "no source used by the baseline may be reassigned to the independent holdout");
});
test("rejects malformed independent holdout source registries",()=>{
 assert.throws(()=>selectRuntime30IndependentHoldoutSources([]),{code:"INDEPENDENT_HOLDOUT_SOURCE_INVALID"});
 assert.throws(()=>selectRuntime30IndependentHoldoutSources([registry.sources[0],registry.sources[0]]),{code:"INDEPENDENT_HOLDOUT_SOURCE_INVALID"});
 const unsupported={...registry.sources[0],sourceId:"unsupported-language-source",languageBase:"xx"};
 assert.throws(()=>selectRuntime30IndependentHoldoutSources([unsupported]),{code:"INDEPENDENT_HOLDOUT_SOURCE_INVALID"});
});

test("splits source text into interleaved holdout spans without a code-point array",()=>{
 const source="A😀B🧠CéD世界E".repeat(100);
 const split=splitRuntime30TrainingHoldoutText(source,4,16);
 assert.equal(split.trainingCodePoints+split.holdoutCodePoints,Array.from(source).length);
 assert.equal(split.trainingSegments.length,12);
 assert.equal(split.holdoutSegments.length,4);
 assert.equal(split.trainingCodePoints,Array.from(split.trainingSegments.join("")).length);
 assert.equal(split.holdoutCodePoints,Array.from(split.holdoutSegments.join("")).length);
 assert.throws(()=>splitRuntime30TrainingHoldoutText("abc",4,16),{code:"RUNTIME_HOLDOUT_SPLIT_INVALID"});
});
test("builds deterministic bootstrap prefixes on Unicode grapheme boundaries",()=>{
 const value="A😀B🧠CéD世界E";
 assert.equal(takeRuntime30UnicodePrefix(value,0.5),"A😀B🧠C");
 assert.equal(Array.from(takeRuntime30UnicodePrefix(value,0.5)).length,5);
 assert.equal(takeRuntime30UnicodePrefix(value,1),value);
 assert.equal(RUNTIME30_BOOTSTRAP_STATISTICAL_BASELINE_FRACTION,0.5);
 assert.equal(RUNTIME30_BOOTSTRAP_NEURAL_BASELINE_EPOCHS,1);
 assert.equal(takeRuntime30UnicodePrefix("",0.5),"");
 assert.equal(takeRuntime30UnicodePrefixByCodePoints(value,3),"A😀B");
 const combining="A"+String.fromCodePoint(0x0308)+"BC";
 assert.equal(takeRuntime30UnicodePrefixByCodePoints(combining,2),"A"+String.fromCodePoint(0x0308));
 assert.throws(()=>takeRuntime30UnicodePrefixByCodePoints(combining,1),
  {code:"RUNTIME30_BOOTSTRAP_PREFIX_GRAPHEME_EXCEEDS_BUDGET"});
 assert.equal(takeRuntime30UnicodePrefixByCodePoints("",4000),"");
 const many="A😀B".repeat(2000);
 assert.ok(Array.from(takeRuntime30UnicodePrefixByCodePoints(many,4000)).length<=4000);
 assert.throws(()=>takeRuntime30UnicodePrefixByCodePoints(value,0),{code:"RUNTIME30_BOOTSTRAP_PREFIX_INVALID"});
 assert.throws(()=>takeRuntime30UnicodePrefixByCodePoints(value,1.5),{code:"RUNTIME30_BOOTSTRAP_PREFIX_INVALID"});
 assert.throws(()=>takeRuntime30UnicodePrefix(value,0),{code:"RUNTIME30_BOOTSTRAP_PREFIX_INVALID"});
 assert.throws(()=>takeRuntime30UnicodePrefix(value,1.01),{code:"RUNTIME30_BOOTSTRAP_PREFIX_INVALID"});
 assert.throws(()=>takeRuntime30UnicodePrefix(123,0.5),{code:"RUNTIME30_BOOTSTRAP_PREFIX_INVALID"});
});
test("streams statistical training chunks on Unicode code-point boundaries",()=>{
 const points=["A","😀","B","🧠","C","é","D","世界","E"];
 const textValue=points.join("");
 const chunks=[];
 forEachRuntime30UnicodeChunk(textValue,2,chunk=>chunks.push(chunk));
 assert.deepEqual(chunks,["A😀","B🧠","Cé","D世","界E"]);
 const expectedCodePoints=points.reduce((sum,point)=>sum+Array.from(point).length,0);
 assert.equal(chunks.reduce((sum,chunk)=>sum+Array.from(chunk).length,0),expectedCodePoints);
 assert.throws(()=>forEachRuntime30UnicodeChunk(textValue,0,()=>{}),{code:"UNICODE_CHUNK_ARGUMENT_INVALID"});
});

test("balances neural samples by language before source while preserving contiguous Unicode windows",()=>{
 const documents=[];
 for(const [languageTag,sourceIds] of [["en",["en-a","en-b"]],["tr",["tr-a","tr-b","tr-c","tr-d"]]]){
  for(const sourceId of sourceIds){
   for(let block=0;block<12;block++){
    documents.push({sourceId,languageTag,text:"0123456789".repeat(10)});
   }
  }
 }
 const capped=capRuntime30NeuralTrainingDocuments(documents,240);
 assert.equal(capped.sourceCount,6);
 assert.equal(capped.languageCount,2);
 assert.equal(capped.perLanguageBudget,120);
 assert.ok(capped.codePointsUsed<=240);
 assert.equal(capped.documents.length,72);
 const byLanguage=new Map();
 for(const item of capped.documents){
  const bucket=byLanguage.get(item.languageTag)??[];
  bucket.push(item);
  byLanguage.set(item.languageTag,bucket);
  assert.ok("0123456789".repeat(10).includes(item.text));
 }
 for(const languageTag of ["en","tr"]){
  const samples=byLanguage.get(languageTag);
  const total=samples.reduce((sum,item)=>sum+Array.from(item.text).length,0);
  assert.equal(samples.length,languageTag==="en"?24:48);
  assert.equal(total,120);
 }
 for(const sourceId of ["en-a","en-b","tr-a","tr-b","tr-c","tr-d"]){
  const sourceDocs=capped.documents.filter(item=>item.sourceId===sourceId);
  assert.equal(sourceDocs.length,12);
  if(sourceId.startsWith("en-"))assert.ok(sourceDocs.every(item=>item.text.length===5));
  else assert.ok(sourceDocs.every(item=>item.text.length===2||item.text.length===3));
 }
 assert.throws(()=>capRuntime30NeuralTrainingDocuments(documents,1),{code:"NEURAL_TRAINING_CAPACITY_EXHAUSTED"});
 assert.throws(()=>capRuntime30NeuralTrainingDocuments([
  {sourceId:"shared",languageTag:"en",text:"abcdef"},
  {sourceId:"shared",languageTag:"tr",text:"abcdef"}
 ],120),{code:"NEURAL_SAMPLING_SOURCE_LANGUAGE_CONFLICT"});
});


test("uses the full 2m neural budget while keeping near-equal exposure across all 30 base languages",()=>{
 const languages=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 const documents=[];
 for(const languageTag of languages){
  documents.push({sourceId:languageTag+"-a",languageTag,text:"a".repeat(100_000)});
  documents.push({sourceId:languageTag+"-b",languageTag,text:"b".repeat(100_000)});
 }
 const capped=capRuntime30NeuralTrainingDocuments(documents,RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET);
 assert.equal(capped.languageCount,30);
 assert.equal(capped.perLanguageBudget,Math.floor(RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET/languages.length));
 assert.equal(capped.codePointsUsed,RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET);
 const totals=new Map(languages.map(language=>[language,0]));
 for(const document of capped.documents){
  totals.set(document.languageTag,totals.get(document.languageTag)+Array.from(document.text).length);
 }
 const minimum=Math.floor(RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET/languages.length);
 for(const languageTag of languages){
  assert.ok(totals.get(languageTag)>=minimum,languageTag);
  assert.ok(totals.get(languageTag)<=minimum+1,languageTag);
 }
 assert.equal([...totals.values()].reduce((sum,value)=>sum+value,0),RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET);
});

test("prioritizes the four weakest neural predictors while preserving all 30 language shares at the 2m cap",()=>{
 const languages=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 const documents=[];
 for(const languageTag of languages){
  documents.push({sourceId:languageTag+"-a",languageTag,text:"a".repeat(100_000)});
  documents.push({sourceId:languageTag+"-b",languageTag,text:"b".repeat(100_000)});
 }
 const weak=["ja","th","zh","tr"];
 const budget=RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET;
 const capped=capRuntime30NeuralTrainingDocuments(documents,budget,{
  languageWeights:{ja:2,th:2,zh:2,tr:2}
 });
 assert.equal(capped.codePointsUsed,budget);
 assert.equal(capped.languageCount,30);
 const totals=new Map(languages.map(language=>[language,0]));
 for(const document of capped.documents){
  totals.set(document.languageTag,totals.get(document.languageTag)+Array.from(document.text).length);
 }
 for(const languageTag of languages){
  const actual=totals.get(languageTag);
  assert.ok(actual>=Math.floor(budget/34)-1,languageTag+" lost its baseline exposure");
  assert.equal(actual,capped.perLanguageBudgetByTag[languageTag],languageTag);
 }
 for(const languageTag of weak){
  assert.ok(totals.get(languageTag)>totals.get("en"),languageTag+" must receive extra training exposure");
 }
 assert.equal([...totals.values()].reduce((sum,value)=>sum+value,0),budget);
 const equallyWeighted=languages.filter(languageTag=>!weak.includes(languageTag))
  .map(languageTag=>capped.perLanguageBudgetByTag[languageTag]);
 const weakWeighted=weak.map(languageTag=>capped.perLanguageBudgetByTag[languageTag]);
 assert.ok(Math.max(...equallyWeighted)-Math.min(...equallyWeighted)<=1);
 assert.ok(Math.max(...weakWeighted)-Math.min(...weakWeighted)<=1);
});

test("keeps all 30 languages at equal neural code-point budgets despite unequal source counts",()=>{
 const languages=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 const documents=[];
 for(let languageIndex=0;languageIndex<languages.length;languageIndex++){
  const languageTag=languages[languageIndex];
  const sourceCount=2+(languageIndex%14);
  for(let sourceIndex=0;sourceIndex<sourceCount;sourceIndex++){
   documents.push({sourceId:languageTag+"-source-"+sourceIndex,languageTag,text:"x".repeat(200)});
  }
 }
 const capped=capRuntime30NeuralTrainingDocuments(documents,3000);
 assert.equal(capped.languageCount,30);
 assert.equal(capped.perLanguageBudget,100);
 const totals=new Map(languages.map(language=>[language,0]));
 for(const document of capped.documents){
  totals.set(document.languageTag,totals.get(document.languageTag)+Array.from(document.text).length);
 }
 for(const languageTag of languages)assert.equal(totals.get(languageTag),100,languageTag);
 assert.equal(capped.codePointsUsed,3000);
});
test("caps neural samples by Unicode code points without splitting surrogate pairs",()=>{
 const source="A😀B🧠CéD世界E";
 const documents=[{sourceId:"unicode-source",languageTag:"en",text:source}];
 const capped=capRuntime30NeuralTrainingDocuments(documents,5);
 assert.equal(capped.codePointsUsed,5);
 assert.equal(Array.from(capped.documents[0].text).length,5);
 assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u.test(capped.documents[0].text));
 assert.ok(!/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(capped.documents[0].text));
});

test("keeps sampled neural windows on pinned extended-grapheme boundaries for combining, Indic, Thai and emoji text",()=>{
 const examples=[
  {languageTag:"en",sourceId:"grapheme-combining",special:"A\u0308"},
  {languageTag:"hi",sourceId:"grapheme-indic",special:"\u0915\u094D\u0937"},
  {languageTag:"th",sourceId:"grapheme-thai",special:"\u0E01\u0E33"},
  {languageTag:"zh",sourceId:"grapheme-emoji",special:"👩‍👩‍👧‍👦"}
 ];
 const documents=examples.map(item=>({...item,text:"abcdefghij"+item.special+"klmnopqrst"}));
 const capped=capRuntime30NeuralTrainingDocuments(documents,48);
 assert.equal(capped.codePointsUsed,48);
 assert.ok(capped.graphemesUsed>0);
 assert.equal(capped.documents.length,4);
 for(const item of capped.documents){
  const original=documents.find(document=>document.sourceId===item.sourceId);
  assert.ok(original);
  const originalSegmentation=segmentExtendedGraphemes(original.text,Array.from(original.text).length);
  const selectedSegmentation=segmentExtendedGraphemes(item.text,Array.from(item.text).length);
  assert.ok(originalSegmentation);
  assert.ok(selectedSegmentation);
  const start=original.text.indexOf(item.text);
  assert.ok(originalSegmentation.boundariesUtf16.includes(start),item.sourceId+" start must align to a grapheme");
  assert.ok(originalSegmentation.boundariesUtf16.includes(start+item.text.length),item.sourceId+" end must align to a grapheme");
  assert.ok(item.text.includes(original.special),item.sourceId+" central grapheme must remain intact");
  assert.equal(Array.from(item.text).length,12,item.sourceId+" must use its full safe code-point budget");
 }
});

test("interleaved text holdouts never cut a combining, Indic, Thai or emoji grapheme",()=>{
 const clusters=["A\u0308","B","ก\u0E33","C","\u0915\u094D\u0937","D","👩‍👩‍👧‍👦","E"];
 const ordered=clusters.concat(clusters);
 const source=ordered.join("");
 const split=splitRuntime30TrainingHoldoutText(source,4,16);
 const expectedTraining=ordered.filter((_,index)=>index%4!==3);
 const expectedHoldout=ordered.filter((_,index)=>index%4===3);
 assert.deepEqual(split.trainingSegments,expectedTraining);
 assert.deepEqual(split.holdoutSegments,expectedHoldout);
 assert.equal(split.graphemeCount,16);
 assert.equal(split.trainingSegments.length,12);
 assert.equal(split.holdoutSegments.length,4);
 assert.equal(split.trainingCodePoints+split.holdoutCodePoints,Array.from(source).length);
 for(const segment of [...split.trainingSegments,...split.holdoutSegments]){
  const segmented=segmentExtendedGraphemes(segment,Array.from(segment).length);
  assert.ok(segmented);
  assert.equal(segmented.graphemeCount,1,"every block must consist of complete graphemes");
 }
});

test("bootstrap prefixes include whole first graphemes instead of cutting combining sequences",()=>{
 assert.equal(takeRuntime30UnicodePrefix("A\u0308BC",0.25),"A\u0308");
});

test("training options are bounded and require private output outside the repository",()=>{
 const defaults=parseApprovedTrainingOptions([]);
 assert.equal(defaults.maxCodePoints,24000,
  "automatic training must ingest a useful real-text budget per language instead of the 4,000-code-point smoke-test budget");
 const parsed=parseApprovedTrainingOptions(["--max-code-points=4000"]);
 assert.equal(parsed.maxCodePoints,4000);
 assert.equal(parseApprovedTrainingOptions(["--max-code-points=6000"]).maxCodePoints,6000);
 assert.equal(parseApprovedTrainingOptions(["--max-code-points=120000"]).maxCodePoints,120000);
 assert.throws(()=>parseApprovedTrainingOptions(["--max-code-points=120001"]),{code:"INVALID_ARGUMENT"});
 assert.equal(parsed.overwrite,false);
 assert.throws(()=>parseApprovedTrainingOptions(["--max-code-points=3999"]),{code:"INVALID_ARGUMENT"});
 assert.throws(()=>parseApprovedTrainingOptions(["--output="+path.resolve("dist/profile.json")]),{code:"OUTPUT_PATH_INSIDE_REPOSITORY"});
 assert.throws(()=>parseApprovedTrainingOptions(["--download=true"]),{code:"INVALID_ARGUMENT"});
 const resumePath=path.join(os.tmpdir(),"runtime30-private","neural.json");
 assert.equal(parseApprovedTrainingOptions(["--resume-neural-checkpoint="+resumePath]).resumeNeuralCheckpointPath,resumePath);
 assert.equal(parseApprovedTrainingOptions(["--resume-checkpoint-bundle="+resumePath]).resumeCheckpointBundlePath,resumePath);
 assert.throws(()=>parseApprovedTrainingOptions(["--resume-neural-checkpoint="+path.resolve("1/private.json")]),{code:"OUTPUT_PATH_INSIDE_REPOSITORY"});
});
test("default source budget keeps the minimum training volume after reserving one complete work",()=>{
  const authorizedSourcesPerLanguage=4;
  const oldPerSourceCap=Math.ceil(20000/authorizedSourcesPerLanguage);
  const newPerSourceCap=Math.ceil(24000/authorizedSourcesPerLanguage);
  const oldSplit=splitRuntime30TrainingHoldoutText("x".repeat(oldPerSourceCap));
  const newSplit=splitRuntime30TrainingHoldoutText("x".repeat(newPerSourceCap));
  assert.equal(oldSplit.trainingCodePoints,3748);
  assert.ok(oldSplit.trainingCodePoints<4000,"the previous 20k default failed when two of four works were unavailable and one remaining work was reserved for holdout");
  assert.equal(newPerSourceCap,6000);
  assert.equal(newSplit.trainingCodePoints,4500);
  assert.ok(newSplit.trainingCodePoints>=4000,"the revised budget keeps the training floor without weakening the independent holdout");
 });
 test("full neural rebuild switch is explicit and rejects ambiguous values",()=>{
 assert.equal(resolveRuntime30ForceNeuralRetrain("false"),false);
 assert.equal(resolveRuntime30ForceNeuralRetrain("0"),false);
 assert.equal(resolveRuntime30ForceNeuralRetrain("true"),true);
 assert.equal(resolveRuntime30ForceNeuralRetrain("1"),true);
 assert.throws(()=>resolveRuntime30ForceNeuralRetrain("yes"),{code:"INVALID_FORCE_NEURAL_RETRAIN"});
});
test("full neural rebuild doubles latent capacity while incremental resume preserves compatible checkpoint dimensions",()=>{
 assert.equal(RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE,32);
 assert.equal(RUNTIME30_VARIANT_NEURAL_EMBEDDING_SIZE,8);
 assert.equal(resolveRuntime30NeuralEmbeddingSize(true,8),32);
 assert.equal(resolveRuntime30NeuralEmbeddingSize(true,16),32);
 assert.equal(resolveRuntime30NeuralEmbeddingSize(false,8),8);
 assert.equal(resolveRuntime30NeuralEmbeddingSize(false,16),16);
 assert.equal(resolveRuntime30NeuralEmbeddingSize(false,32),32);
 assert.equal(resolveRuntime30NeuralEmbeddingSize(false,undefined),32);
 assert.throws(()=>resolveRuntime30NeuralEmbeddingSize("yes",8),{code:"INVALID_FORCE_FULL_RETRAIN"});
 assert.throws(()=>resolveRuntime30NeuralEmbeddingSize(true,1),{code:"INVALID_NEURAL_EMBEDDING_SIZE"});
});
test("full-rebuild epoch comparison reports per-language regressions without blocking candidate exploration",()=>{
 const tags=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 const baseline=tags.map(languageTag=>({languageTag,meanNegativeLogLikelihood:4,nextCodePointTop1Accuracy:0.2}));
 const improved=baseline.map(row=>({...row,meanNegativeLogLikelihood:row.meanNegativeLogLikelihood-0.1,nextCodePointTop1Accuracy:row.nextCodePointTop1Accuracy+0.01}));
 const accepted=compareRuntime30NeuralEpochQuality(baseline,improved);
 assert.equal(accepted.eligible,true);
 assert.equal(accepted.comparedLanguages,30);
 assert.deepEqual(accepted.regressedLanguageTags,[]);
 const thaiRegression=improved.map(row=>row.languageTag==="th"?{...row,nextCodePointTop1Accuracy:0.199}:row);
 const rejected=compareRuntime30NeuralEpochQuality(baseline,thaiRegression);
 assert.equal(rejected.eligible,true,"complete per-language rows remain valid for candidate exploration");
 assert.equal(rejected.noPerLanguageRegression,false);
 assert.deepEqual(rejected.regressedLanguageTags,["th"]);
 const koreanNllRegression=improved.map(row=>row.languageTag==="ko"?{...row,meanNegativeLogLikelihood:4.001}:row);
 assert.deepEqual(compareRuntime30NeuralEpochQuality(baseline,koreanNllRegression).regressedLanguageTags,["ko"]);
 assert.throws(()=>compareRuntime30NeuralEpochQuality(baseline.slice(1),improved),{code:"NEURAL_EPOCH_SELECTION_METRICS_INVALID"});
 assert.throws(()=>compareRuntime30NeuralEpochQuality([...baseline,{...baseline[0]}],improved),{code:"NEURAL_EPOCH_SELECTION_METRICS_INVALID"});
});
test("a regressing epoch can never replace the best neural checkpoint",()=>{
 const tags=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 const baseline=tags.map(languageTag=>({languageTag,meanNegativeLogLikelihood:4,nextCodePointTop1Accuracy:0.2}));
 const best={meanNegativeLogLikelihood:3.9,nextCodePointTop1Accuracy:0.21};
 const globallyBetterButRegressing={meanNegativeLogLikelihood:3.7,nextCodePointTop1Accuracy:0.23};
 const safeCandidate=baseline.map(row=>({...row,meanNegativeLogLikelihood:3.9,nextCodePointTop1Accuracy:0.21}));
 const safeGuard=compareRuntime30NeuralEpochQuality(baseline,safeCandidate);
 assert.equal(shouldSelectRuntime30NeuralEpochCandidate(safeGuard,{meanNegativeLogLikelihood:4,nextCodePointTop1Accuracy:0.2},best),true);
 const regressingRows=safeCandidate.map(row=>row.languageTag==="ar"
  ?{...row,nextCodePointTop1Accuracy:0.1}:row);
 const regressingGuard=compareRuntime30NeuralEpochQuality(baseline,regressingRows);
 assert.equal(regressingGuard.noPerLanguageRegression,false);
 assert.equal(shouldSelectRuntime30NeuralEpochCandidate(regressingGuard,best,globallyBetterButRegressing),false,
  "a macro gain must not promote a candidate with any language-level regression");
 assert.equal(shouldSelectRuntime30NeuralEpochCandidate(safeGuard,best,best),false,
  "an unchanged candidate must not replace the current best checkpoint");
 const top1Tie={meanNegativeLogLikelihood:best.meanNegativeLogLikelihood,nextCodePointTop1Accuracy:best.nextCodePointTop1Accuracy+0.001};
 assert.equal(shouldSelectRuntime30NeuralEpochCandidate(safeGuard,best,top1Tie),true,
  "Top-1 may break an exact NLL tie when the all-language guard passes");
 assert.throws(()=>shouldSelectRuntime30NeuralEpochCandidate(safeGuard,best,top1Tie,-1),
  {code:"NEURAL_EPOCH_SELECTION_METRICS_INVALID"});
});
test("later epochs are compared against the current best, not only the first epoch",()=>{
 const tags=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 const first=tags.map(languageTag=>({languageTag,meanNegativeLogLikelihood:4,nextCodePointTop1Accuracy:0.2}));
 const selectedBest=first.map(row=>({...row,meanNegativeLogLikelihood:3.8,nextCodePointTop1Accuracy:0.22}));
 const laterCandidate=selectedBest.map(row=>row.languageTag==="ar"
  ?{...row,meanNegativeLogLikelihood:3.9,nextCodePointTop1Accuracy:0.21}
  :{...row,meanNegativeLogLikelihood:3.7,nextCodePointTop1Accuracy:0.23});
 const comparedToFirst=compareRuntime30NeuralEpochQuality(first,laterCandidate);
 const comparedToCurrentBest=compareRuntime30NeuralEpochQuality(selectedBest,laterCandidate);
 assert.equal(comparedToFirst.noPerLanguageRegression,true,
  "the candidate is still better than the first epoch in every language");
 assert.equal(comparedToCurrentBest.noPerLanguageRegression,false,
  "the candidate regresses Arabic relative to the currently selected best checkpoint");
 assert.deepEqual(comparedToCurrentBest.regressedLanguageTags,["ar"]);
});
test("alternative neural learning rate rejects any per-language NLL or Top-1 regression",()=>{
 assert.equal(RUNTIME30_NEURAL_FULL_REBUILD_LR_TRIAL_MULTIPLIER,1.5);
 assert.equal(RUNTIME30_NEURAL_FULL_REBUILD_LR_MIN_MEAN_NLL_IMPROVEMENT,0.01);
 const tags=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 const baseline=tags.map(languageTag=>({languageTag,meanNegativeLogLikelihood:4,nextCodePointTop1Accuracy:0.2}));
 const improved=baseline.map(row=>({...row,meanNegativeLogLikelihood:3.98,nextCodePointTop1Accuracy:0.21}));
 const accepted=compareRuntime30NeuralLearningRateCandidate(baseline,improved);
 assert.equal(accepted.selected,true);
 assert.equal(accepted.status,"selected-for-independent-evaluation");
 assert.equal(accepted.comparedLanguages,30);
 assert.ok(Math.abs(accepted.meanNllImprovement-0.02)<1e-12,"floating-point representation must not affect the 0.01 threshold comparison");
 assert.deepEqual(accepted.regressedLanguageTags,[]);
 const tooSmall=baseline.map(row=>({...row,meanNegativeLogLikelihood:3.995,nextCodePointTop1Accuracy:0.2}));
 assert.equal(compareRuntime30NeuralLearningRateCandidate(baseline,tooSmall).selected,false,
  "sub-threshold aggregate gains must retain the default learning rate");
 const thaiRegression=improved.map(row=>row.languageTag==="th"?{...row,meanNegativeLogLikelihood:4.001}:row);
 const rejectedNll=compareRuntime30NeuralLearningRateCandidate(baseline,thaiRegression);
 assert.equal(rejectedNll.selected,false,"macro NLL gain must not override a per-language NLL regression");
 assert.equal(rejectedNll.status,"rejected");
 assert.equal(rejectedNll.noPerLanguageRegression,false);
 assert.deepEqual(rejectedNll.regressedLanguageTags,["th"]);
 const arabicTop1Regression=improved.map(row=>row.languageTag==="ar"
  ?{...row,nextCodePointTop1Accuracy:0.1}:row);
 const rejectedTop1=compareRuntime30NeuralLearningRateCandidate(baseline,arabicTop1Regression);
 assert.equal(rejectedTop1.selected,false,"macro NLL gain must not override a per-language Top-1 regression");
 assert.equal(rejectedTop1.noPerLanguageRegression,false);
 assert.deepEqual(rejectedTop1.regressedLanguageTags,["ar"]);
 assert.throws(()=>compareRuntime30NeuralLearningRateCandidate(baseline,improved,-1),{code:"NEURAL_LR_SELECTION_INVALID"});
});
test("uses the engine's full 2m neural budget and evaluates pre/post quality over the full independent holdout",()=>{
 assert.equal(RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET,2_000_000);
 assert.equal(resolveRuntime30NeuralPrePostHoldoutBudget(24_000),24_000);
 assert.equal(resolveRuntime30NeuralPrePostHoldoutBudget(12_000),12_000);
 assert.equal(resolveRuntime30NeuralPrePostHoldoutBudget(800),800);
 assert.throws(()=>resolveRuntime30NeuralPrePostHoldoutBudget(0),{code:"NEURAL_PREPOST_HOLDOUT_BUDGET_INVALID"});
 assert.throws(()=>resolveRuntime30NeuralPrePostHoldoutBudget(1.5),{code:"NEURAL_PREPOST_HOLDOUT_BUDGET_INVALID"});
});
test("full engine rebuild switch is explicit and rejects ambiguous values",()=>{
 assert.equal(resolveRuntime30ForceFullRetrain("false"),false);
 assert.equal(resolveRuntime30ForceFullRetrain("0"),false);
 assert.equal(resolveRuntime30ForceFullRetrain("true"),true);
 assert.equal(resolveRuntime30ForceFullRetrain("1"),true);
 assert.throws(()=>resolveRuntime30ForceFullRetrain("yes"),{code:"INVALID_FORCE_FULL_RETRAIN"});
});
test("multi-source allowlisted training aggregates works across 30 languages and verifies private runtime engines",async()=>{
 const root=await temporaryDirectory();
 const outputPath=path.join(root,"runtime30-profile.json");
 const reportPath=path.join(root,"runtime30-profile.report.json");
 const neuralPath=path.join(root,"runtime30-profile.neural-checkpoint.json");
 const specialistPath=path.join(root,"runtime30-profile.specialist-corpus-checkpoint.json");
 const bundlePath=path.join(root,"runtime30-profile.checkpoint-bundle.json");
 const progress=[];
 const result=await trainApprovedLiteratureRuntime30({
  outputPath,reportPath,maxCodePoints:12000,overwrite:false
 },{
  validateImpl:fakeValidation,
  onProgress:event=>progress.push(event)
 });
 assert.equal(progress.filter(event=>event.event==="source-acquired-and-validated").length,registry.sources.length-2);
 assert.equal(progress.some(event=>event.event==="neural-training-completed"),true);
 const sourcePartition=progress.find(event=>event.event==="training-source-partition-validated");
 assert.equal(sourcePartition?.acquiredSourceCount,registry.sources.length-2);
 assert.equal(sourcePartition?.trainingSourceCount,registry.sources.length-32);
 assert.equal(sourcePartition?.independentHoldoutSourceCount,30);
 assert.equal(sourcePartition?.independentHoldoutLanguages,30);
 assert.equal(sourcePartition?.completeIndependentHoldoutCoverage,true);
 assert.equal(sourcePartition?.statisticalTrainingSourceCount,registry.sources.length-32);
 assert.equal(sourcePartition?.neuralTrainingSourceCount,registry.sources.length-32);
 assert.equal(sourcePartition?.specialistTrainingSourceCount,registry.sources.length-32);
 assert.equal(sourcePartition?.heldoutTrainingLeakCount,0);
 assert.equal(sourcePartition?.engineTrainingSourceSetsIdentical,true);
 assert.equal(result.sourceVersionIdPolicy,"runtime30-source-version/2");
 assert.equal(JSON.parse(await readFile(bundlePath,"utf8")).sourceVersionIdPolicy,"runtime30-source-version/2");
 assert.equal(result.sourceIdentityMigrationSummary?.status,"not-needed-no-private-bundle");
 assert.equal(result.neuralReplayCompatibleBaseline,false);
 assert.equal(result.neuralReplayedSourceCount,0);
 assert.equal(result.neuralTrainingExamplesReplayedThisCycle,0);
 assert.ok(result.neuralTrainingExamplesNewSourceThisCycle>0);
 assert.ok(result.neuralTrainingExamplesProcessedThisCycle>=
  result.neuralTrainingExamplesNewSourceThisCycle+result.neuralTrainingExamplesReplayedThisCycle);
 assert.ok(result.neuralNewSourceCount>0);
 assert.ok(JSON.parse(await readFile(bundlePath,"utf8")).sourceLedger.every(row=>
  /^[a-f0-9]{64}$/u.test(row.normalizedTextSha256)&&/^[a-f0-9]{64}$/u.test(row.sampleSha256)));
 const holdoutMetrics=progress.find(event=>event.event==="neural-holdout-language-metrics");
 assert.equal(holdoutMetrics?.languageCount,30);
 assert.equal(holdoutMetrics?.completeLanguageCoverage,true);
 assert.equal(holdoutMetrics?.holdoutScope,"same-source-internal");
 assert.equal(holdoutMetrics?.metrics.length,30);
 assert.ok(holdoutMetrics.metrics.every(item=>item.examples>0&&
  Number.isFinite(item.meanNegativeLogLikelihood)&&
  item.nextCodePointTop1Accuracy>=0&&item.nextCodePointTop1Accuracy<=1));
 assert.equal(holdoutMetrics?.vocabularyCoverageByLanguage.length,30);
 assert.ok(holdoutMetrics.vocabularyCoverageByLanguage.every(item=>
  item.codePoints>0&&item.codePointCoverage>=0&&item.codePointCoverage<=1&&
  item.distinctCodePointCoverage>=0&&item.distinctCodePointCoverage<=1));
 assert.equal(progress.some(event=>event.event==="neural-checkpoint-diagnostic-completed"),false);
 const neuralInitializationBaseline=progress.find(event=>event.event==="neural-bootstrap-baseline-ready");
 assert.ok(neuralInitializationBaseline,"a clean full rebuild must capture the pre-SGD initialization state");
 assert.equal(neuralInitializationBaseline.baselineKind,"same-cycle-untrained-initialization");
 assert.equal(neuralInitializationBaseline.epoch,0);
 assert.equal(neuralInitializationBaseline.examples,0);
 assert.equal(neuralInitializationBaseline.initializedOnly,true);
 const verifiedBootstrapUpdate=progress.find(event=>event.event==="neural-bootstrap-update-verified");
 assert.ok(verifiedBootstrapUpdate,"the first SGD epoch must prove a real update before epoch selection");
 assert.equal(verifiedBootstrapUpdate.baselineKind,"cross-work-development-fold-initialization");
 assert.equal(verifiedBootstrapUpdate.epochsCompleted,1);
 assert.ok(verifiedBootstrapUpdate.trainingExamples>0);
 assert.ok(verifiedBootstrapUpdate.changedParameterCount>0);
 assert.ok(verifiedBootstrapUpdate.parameterDelta>0);
 assert.equal(result.neuralBaselineEvaluationKind,"same-cycle-untrained-initialization");
 assert.equal(result.neuralParameterDelta?.baselineComparable,true,
  "the neural parameter ledger must compare the initialized tensors against the trained checkpoint");
 assert.equal(result.neuralParameterDelta?.status,"changed");
 assert.ok(result.neuralParameterDelta.changedParameterCount>0);
 assert.equal(result.neuralParameterDelta.perLanguage.length,30);
 assert.equal(result.prePostHoldoutEvaluation?.neural?.status,"comparable");
 assert.equal(result.prePostHoldoutEvaluation?.neural?.completeLanguageCoverage,true);
 assert.equal(result.prePostHoldoutEvaluation?.neural?.languagesCompared,30);
 assert.equal(result.prePostHoldoutEvaluation?.neural?.before?.languagesEvaluated,30);
 assert.equal(result.prePostHoldoutEvaluation?.neural?.after?.languagesEvaluated,30);
 assert.equal(result.prePostHoldoutEvaluation?.neural?.baselineKind,"same-cycle-untrained-initialization");
 assert.equal(result.prePostHoldoutEvaluation?.neural?.comparisons?.meanNegativeLogLikelihood?.perLanguage.length,30);
 assert.equal(result.prePostHoldoutEvaluation?.neural?.comparisons?.nextCodePointTop1Accuracy?.perLanguage.length,30);
 assert.equal(result.prePostHoldoutEvaluation?.neural?.before?.trainingSourceOverlapCount,undefined);
 const learningRateTrial=progress.find(event=>event.event==="neural-learning-rate-trial-completed");
 assert.ok(learningRateTrial,"full rebuild must evaluate a bounded alternative learning-rate candidate");
 assert.equal(learningRateTrial.comparedLanguages,30);
 assert.equal(learningRateTrial.independentHoldoutUsedForSelection,false);
 assert.equal(learningRateTrial.alternativeLearningRate,0.001875);
 assert.ok(["selected-for-independent-evaluation","rejected"].includes(learningRateTrial.status));
 const epochSelection=progress.find(event=>event.event==="neural-epoch-selection-completed");
 assert.ok(epochSelection,"full rebuild must evaluate and select among completed epochs");
 assert.equal(epochSelection.status,"selected-best-cross-work-development-epoch");
 assert.ok(epochSelection.epochsEvaluated>=1);
 assert.equal(learningRateTrial.baselineEpochs,epochSelection.selectedEpoch,
  "learning-rate baseline must report the selected default-rate epoch count");
 assert.equal(learningRateTrial.candidateEpochs,epochSelection.selectedEpoch,
  "alternative learning-rate candidate must use exactly the same epoch count as its baseline");
 assert.equal(learningRateTrial.epochs,epochSelection.selectedEpoch,
  "learning-rate comparisons must not confound rate with extra training epochs");
 const trainingCompletionForEpochSelection=progress.find(event=>event.event==="neural-training-completed");
 assert.equal(epochSelection.selectedEpoch,trainingCompletionForEpochSelection?.epochs);
 assert.equal(epochSelection.validationHoldoutScope,"source-disjoint-whole-work-development");
 assert.equal(epochSelection.validationHoldoutSourceOverlapExpected,false);
 assert.equal(epochSelection.developmentSourceCount,30);
 assert.equal(epochSelection.developmentHoldoutScope,"independent-sources");
 assert.equal(epochSelection.developmentHoldoutTrainingSourceOverlapCount,0);
 assert.equal(epochSelection.selectionTrainingDevelopmentSourceOverlapCount,0);
 assert.equal(epochSelection.finalRefitOnAllNonReleaseTrainingSources,true);
 assert.equal(epochSelection.releaseHoldoutUsedForSelection,false);
 assert.equal(epochSelection.independentHoldoutUsedForSelection,false);
 assert.equal(epochSelection.evaluations.length,epochSelection.epochsEvaluated);
 assert.equal(result.neuralEpochSelectionSummary?.selectedEpoch,epochSelection.selectedEpoch);
 assert.equal(result.neuralEpochSelectionSummary?.independentHoldoutUsedForSelection,false);
 assert.equal(result.neuralEpochSelectionSummary?.learningRateTrial?.status,learningRateTrial.status);
 assert.equal(result.neuralEpochSelectionSummary?.selectedLearningRate,learningRateTrial.selectedLearningRate);
 assert.equal(result.neuralSelectedLearningRate,learningRateTrial.selectedLearningRate);
 assert.equal(progress.some(event=>event.event==="neural-language-adapter-calibration-completed"),false,
  "a redundant adapter-only replay pass must not follow full-parameter epoch selection");
 assert.equal(result.neuralAdapterCalibrationSummary?.status,"superseded-by-epoch-selection");
 const specialistDiagnostics=progress.find(event=>event.event==="specialist-independent-source-diagnostics-completed");
 assert.ok(specialistDiagnostics,"specialist diagnostics must run on every acquired whole-work holdout");
 assert.equal(specialistDiagnostics.languagesEvaluated,30,JSON.stringify(
  specialistDiagnostics.perLanguage.map(item=>({languageTag:item.languageTag,executionStatus:item.executionStatus,failureCode:item.failureCode}))
 ));
 assert.equal(specialistDiagnostics.completeLanguageCoverage,true);
 assert.equal(specialistDiagnostics.sourceCount,30);
 assert.equal(specialistDiagnostics.trainingSourceOverlapCount,0);
 assert.equal(specialistDiagnostics.layerCount,9);
 assert.equal(specialistDiagnostics.goldValidation,false);
 assert.equal(specialistDiagnostics.humanReviewed,false);
 assert.equal(specialistDiagnostics.correctnessAccuracy,null);
 assert.equal(specialistDiagnostics.selectionEligible,false);
 assert.equal(specialistDiagnostics.rawTextStored,false);
 assert.equal(specialistDiagnostics.rawTextPrinted,false);
 assert.equal(specialistDiagnostics.perLanguage.length,30);
 assert.equal(specialistDiagnostics.perLayer.length,9);
 assert.ok(specialistDiagnostics.perLanguage.every(item=>
  item.executionStatus==="complete"&&item.probedCodePoints<=RUNTIME30_SPECIALIST_HOLDOUT_CODE_POINT_BUDGET&&
  item.outcome==="inconclusive"&&item.goldValidation===false&&item.selectionEligible===false&&
  item.sourceDisjoint===true&&/^[a-f0-9]{64}$/u.test(item.inputSha256)&&
  SPECIALIST_DIAGNOSTIC_LAYER_NAMES.every(layer=>Object.hasOwn(item.layers,layer))));
 assert.equal(progress.some(event=>event.event==="neural-language-adapter-holdout-selection"),false,
  "independent whole-work holdout must never select language adapters");
 assert.equal(result.specialistIndependentSourceDiagnosticsSummary?.languagesEvaluated,30);
 assert.equal(result.specialistIndependentSourceDiagnosticsSummary?.trainingSourceOverlapCount,0);
 assert.equal(result.specialistIndependentSourceDiagnosticsSummary?.goldValidation,false);
 assert.equal(result.specialistIndependentSourceDiagnostics?.length,30);
 const specialistDistributionalEvaluation=progress.find(event=>event.event==="specialist-independent-distributional-holdout-completed");
 assert.ok(specialistDistributionalEvaluation,"specialist must emit a comparable independent-source distributional evaluation");
 assert.equal(specialistDistributionalEvaluation.evaluationKind,"independent-source-distributional-generalization");
 assert.equal(specialistDistributionalEvaluation.languagesCompared,30);
 assert.equal(specialistDistributionalEvaluation.independentSourceCount,30);
 assert.equal(specialistDistributionalEvaluation.trainingSourceOverlapCount,0);
 assert.equal(specialistDistributionalEvaluation.layerCount,9);
 assert.equal(result.prePostHoldoutEvaluation?.specialist?.status,"comparable");
 assert.equal(result.prePostHoldoutEvaluation?.specialist?.evaluationKind,"independent-source-distributional-generalization");
 assert.equal(result.prePostHoldoutEvaluation?.specialist?.languagesCompared,30);
 assert.equal(result.prePostHoldoutEvaluation?.specialist?.independentSourceCount,30);
 assert.equal(result.prePostHoldoutEvaluation?.specialist?.trainingSourceOverlapCount,0);
 assert.equal(result.prePostHoldoutEvaluation?.specialist?.layerCount,9);
 assert.equal(result.prePostHoldoutEvaluation?.specialist?.goldValidation,false);
 assert.equal(result.prePostHoldoutEvaluation?.specialist?.correctInterpretationAccuracy,null);
 assert.equal(result.prePostHoldoutEvaluation?.specialist?.runtimeDiagnostic?.goldValidation,false);
 assert.equal(JSON.stringify(result).includes("Proyecto propio de prueba"),false,
  "specialist diagnostics must never serialize holdout source text");
 const variantEvent=progress.find(event=>event.event==="variant-neural-training-completed"||event.event==="variant-neural-training-skipped");
 assert.ok(variantEvent);
 if(variantEvent.event==="variant-neural-training-skipped"){
  assert.equal(variantEvent.languageCount,0);
  assert.equal(variantEvent.trainingExamples,0);
 }else{
  assert.ok(variantEvent.languageCount>0);
  assert.ok(variantEvent.trainingExamples>0);
 }
 assert.equal(progress.find(event=>event.event==="specialist-corpus-checkpoint-ready")?.trainingMode,"initial-full-corpus-rebuild");
 assert.equal(progress.at(-1)?.event,"private-training-output-transaction-completed");
 assert.ok(progress.some(event=>event.event==="training-report-serialization-completed"));
 const specialistStartIndex=progress.findIndex(event=>event.event==="specialist-corpus-training-started");
 const neuralStartIndex=progress.findIndex(event=>event.event==="neural-training-started");
 assert.equal(progress[specialistStartIndex]?.languageCount,30);
 assert.ok(specialistStartIndex>=0&&neuralStartIndex>specialistStartIndex,
  "specialist pretraining must launch before neural training so both worker pipelines overlap");
 assert.equal(progress[specialistStartIndex]?.parallelWith,"neural-training");
 assert.equal(progress.find(event=>event.event==="specialist-corpus-training-completed")?.layersTrained.length,9);
 const neuralStarted=progress.find(event=>event.event==="neural-training-started");
 assert.equal(neuralStarted?.languageCount,30);
 assert.equal(neuralStarted?.embeddingSize,RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE);
 assert.equal(neuralStarted?.contextWindowSize,8);
 assert.equal(neuralStarted?.checkpointBaseLearningRate,RUNTIME30_NEURAL_INITIAL_LEARNING_RATE);
 assert.ok(neuralStarted?.effectiveLearningRate>0);
 assert.ok(progress.find(event=>event.event==="neural-training-started")?.trainingDocuments>0);
 assert.ok(progress.find(event=>event.event==="neural-training-sample-selected")?.sourceCount>0);
 const selectedNeural = progress.find(event=>event.event==="neural-training-sample-selected");
 assert.equal(selectedNeural?.maxVocabulary,8192);
 const neuralCompleted = progress.find(event=>event.event==="neural-training-completed");
 assert.equal(neuralCompleted?.embeddingSize,RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE);
 assert.equal(result.neuralEmbeddingSize,RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE);
 assert.equal(neuralCompleted?.vocabularyLimit,8192);
 assert.ok(Number.isInteger(neuralCompleted?.vocabularySize)&&neuralCompleted.vocabularySize<=8192);
 assert.equal(progress.some(event=>event.event==="neural-training-reused"),false);
 assert.ok(progress.filter(event=>event.event==="source-acquired-and-validated").every(event=>!Object.hasOwn(event,"text")&&!Object.hasOwn(event,"sample")));
 assert.equal(result.status,"trained-and-runtime-verified");
 assert.equal(result.trainingKind,"statistical-profile-neural-next-codepoint-and-nine-layer-specialist-self-supervised-pretraining-with-hashed-subword-features");
 assert.equal(result.specialistCorpusPretrainingTrained,true);
 assert.equal(result.specialistLanguagesTrained,30);
 assert.equal(result.specialistTokenizationByLanguage.length,30);
 assert.equal(new Set(result.specialistTokenizationByLanguage.map(item=>item.languageTag)).size,30);
 assert.ok(result.specialistTokenizationByLanguage.every(item=>item.tokenCount>0&&item.sentenceCount>0));
 assert.ok(result.specialistTokenizationByLanguage.some(item=>item.languageTag==="vi"&&
   item.tokenizationStrategy==="project-deterministic-grapheme-letter-number-runs"));
 assert.equal(result.specialistLayersTrained.length,9);
 assert.ok(result.specialistCheckpointBytes>0);
 assert.match(result.specialistCheckpointSha256,/^[a-f0-9]{64}$/u);
 assert.equal(result.languagesTrained,30);
 assert.equal(result.authorizedSourceCount,registry.sources.length);
 assert.equal(result.worksTrained,registry.sources.length-32);
 assert.equal(Object.values(result.sourcesPerLanguage).reduce((sum,count)=>sum+count,0),result.worksAcquiredAndValidated);
 assert.equal(Object.values(result.trainingSourcesPerLanguage).reduce((sum,count)=>sum+count,0),result.worksTrained);
 assert.equal(result.runtimeProfileLanguagesVerified,30);
 assert.equal(result.runtimeEngineBundleLanguagesVerified,30);
 assert.equal(result.allThreeEnginesExecutedPerLanguage,true);
 assert.equal(result.statisticalHoldoutLanguagesEvaluated,30);
 assert.equal(result.statisticalHoldoutPerLanguage.length,30);
 assert.ok(result.statisticalHoldoutPerLanguage.every(item=>item.rankOfExpectedLanguage>=1&&item.rankOfExpectedLanguage<=30));
 assert.equal(result.neuralHoldoutLanguagesEvaluated,30);
 assert.equal(result.neuralHoldoutPerLanguage.length,30);
 assert.ok(result.neuralHoldoutPerLanguage.every(item=>item.examples>0&&Number.isFinite(item.meanNegativeLogLikelihood)&&item.nextCodePointTop1Accuracy>=0&&item.nextCodePointTop1Accuracy<=1));
 assert.equal(result.specialistLayerCoverageByLanguage.length,30);
 assert.ok(result.specialistLayerCoverageByLanguage.every(item=>item.failureCount===0&&item.executedEngines.includes("linguistic-specialist")));
 assert.equal(result.trainingSequencesPerLanguage,12);
 assert.equal(result.trainingSequenceBoundaryPolicy,"each-contiguous-block-is-a-separate-training-record-and-neural-sequence");
 assert.ok(result.statisticalHoldoutTop1Accuracy>=0&&result.statisticalHoldoutTop1Accuracy<=1);
 assert.ok(result.statisticalHoldoutTop3Recall>=0&&result.statisticalHoldoutTop3Recall<=1);
 assert.ok(result.neuralHoldoutExamples>0);
 assert.ok(Number.isFinite(result.neuralHoldoutMeanNegativeLogLikelihood));
 assert.equal(result.neuralHoldoutVocabularyCoverage.languagesEvaluated,30);
 assert.equal(result.neuralHoldoutVocabularyCoverage.perLanguage.length,30);
 assert.ok(result.neuralHoldoutVocabularyCoverage.perLanguage.every(item=>item.codePoints>0&&item.codePointCoverage>=0&&item.codePointCoverage<=1&&item.distinctCodePointCoverage>=0&&item.distinctCodePointCoverage<=1));
 assert.equal(result.neuralModelSchema,"runtime30-position-gated-char-context-v5");
 assert.equal(result.neuralContextWindowSize,8);
 assert.ok(result.recordsUsedForTraining>=90);
 assert.equal(result.rawTextPersisted,false);
 assert.equal(result.rawTextUploaded,false);
 assert.equal(result.neuralModelTrained,true);
 assert.equal(result.neuralLanguagesTrained,30);
 assert.ok(result.neuralTrainingExamples>0);
 assert.ok(result.neuralTrainingCodePointsUsed>0);
 assert.ok(result.neuralTrainingExamples<=RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET);
 assert.equal(result.neuralTrainingCodePointBudget,RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET);
 assert.ok(result.prePostHoldoutEvaluation?.neural?.codePointsCompared>0);
 assert.ok(result.prePostHoldoutEvaluation?.neural?.codePointsCompared<=24_000);
 assert.equal(result.neuralHoldoutCodePointBudget,24_000);
 assert.ok(result.neuralHoldoutEvaluationCodePoints>0&&result.neuralHoldoutEvaluationCodePoints<=24_000);
 assert.ok(result.neuralIndependentHoldoutEvaluationCodePoints>0&&result.neuralIndependentHoldoutEvaluationCodePoints<=24_000);
 const neural=JSON.parse(await readFile(neuralPath,"utf8"));
 assert.equal(neural.schema,"runtime30-position-gated-char-context-v5");
 assert.equal(result.neuralVocabularyLimit,8192);
 assert.equal(result.neuralVocabularySize,neural.vocabulary.length);
 assert.ok(neural.vocabulary.length<=result.neuralVocabularyLimit);
 assert.equal(neural.contextWindowSize,8);
 assert.equal(neural.languageEmbeddings.length,neural.languageTags.length*neural.embeddingSize);
 assert.equal(neural.positionEmbeddings.length,neural.contextWindowSize*neural.embeddingSize);
 assert.equal(neural.languageTags.length,30);
 assert.equal(neural.sourceIds.length,registry.sources.length-32);
 assert.ok(neural.training.examples>0);
 const specialist=JSON.parse(await readFile(specialistPath,"utf8"));
 assert.equal(specialist.languagesTrained,30);
 assert.equal(specialist.documentsTrained,result.specialistDocumentsTrained);
 assert.ok(Number.isSafeInteger(result.specialistDuplicateSegmentsSkipped)&&result.specialistDuplicateSegmentsSkipped>=0);
 assert.equal(specialist.layersTrained.length,9);
 assert.equal(specialist.privacy.rawTextStored,false);
 assert.equal(specialist.privacy.literalFeaturesStored,false);
 assert.ok(specialist.languages.every(language=>Object.values(language.layers).length===9&&Object.values(language.layers).every(layer=>layer.observations>0&&layer.retainedFeatureCount>0)));
 const profile=JSON.parse(await readFile(outputPath,"utf8"));
 const report=JSON.parse(await readFile(reportPath,"utf8"));
 assert.equal(report.prePostHoldoutEvaluation.statistical.after.languagesEvaluated,30);
 assert.equal(report.prePostHoldoutEvaluation.statistical.after.perLanguage.length,30);
 assert.ok(report.prePostHoldoutEvaluation.statistical.after.perLanguage.every(row=>
  Number.isFinite(row.expectedLanguageScore)&&Number.isFinite(row.expectedLanguageScoreGap)
 ),"independent statistical holdout must expose each expected-language profile score and target-vs-best-alternative gap");
 assert.equal(profile.languageCount,30);
 assert.equal(profile.languages.length,30);
 assert.ok(profile.languages.every(item=>item.recordCount>=3));
 const distinctWorkLicenseSources=registry.sources.filter(source=>
  typeof source.workLicense==="string"&&source.collectionLicense&&source.collectionLicense!==source.workLicense
 );
 assert.ok(distinctWorkLicenseSources.length>0,"fixture must include collection/work license distinctions");
 const trainingSourceIds=new Set(report.sources.filter(row=>row.independentHoldout!==true).map(row=>row.sourceId));
 const independentHoldoutSourceIds=new Set(report.sources.filter(row=>row.independentHoldout===true).map(row=>row.sourceId));
 assert.equal(independentHoldoutSourceIds.size,30);
 assert.equal(trainingSourceIds.size,registry.sources.length-32);
 for(const source of distinctWorkLicenseSources.filter(item=>trainingSourceIds.has(item.sourceId))){
  const languageProfile=profile.languages.find(item=>item.languageBase===source.languageBase);
  assert.ok(languageProfile?.licenses?.[source.workLicense]>0,
   source.sourceId+": statistical provenance must retain the exact per-work license, not substitute the collection license");
 }
 const bundleForLicenseAudit=JSON.parse(await readFile(bundlePath,"utf8"));
 const bundledSourceIds=new Set(bundleForLicenseAudit.sourceLedger.map(item=>item.sourceId));
 assert.deepEqual(bundledSourceIds,trainingSourceIds);
 for(const sourceId of independentHoldoutSourceIds)assert.equal(bundledSourceIds.has(sourceId),false);
 for(const source of distinctWorkLicenseSources.filter(item=>trainingSourceIds.has(item.sourceId))){
  const ledgerRow=bundleForLicenseAudit.sourceLedger.find(item=>item.sourceId===source.sourceId);
  assert.equal(ledgerRow?.license,source.workLicense,source.sourceId);
 }
 assert.ok(bundleForLicenseAudit.sourceLedger.every(item=>typeof item.acquiredAtUtc==="string"&&Number.isFinite(Date.parse(item.acquiredAtUtc))));
 assert.ok(bundleForLicenseAudit.sourceLedger.every(item=>typeof item.sourceVersion==="string"&&item.sourceVersion.length>0));
 assert.ok(bundleForLicenseAudit.sourceLedger.every(item=>/^[0-9a-f]{64}$/u.test(item.rawSourceSha256)));
 assert.equal(profile.privacy.rawSentencesStored,false);
 assert.equal(profile.privacy.ngramStringsStored,false);
 assert.equal(profile.privacy.outputMustRemainPrivate,true);
 assert.equal(report.schemaVersion,"runtime30-authorized-literature-training-report/1.27.0");
  const pragmaticsCoverage=report.ownPragmaticsPackageCoverage;
  assert.ok(pragmaticsCoverage);
  assert.equal(pragmaticsCoverage.cataloguedLanguageCount,30);
  assert.equal(pragmaticsCoverage.loadedLanguageCount,30);
  assert.equal(pragmaticsCoverage.loadedEntryCount,60);
  assert.equal(pragmaticsCoverage.aiInternalLanguageCount,30);
  assert.equal(pragmaticsCoverage.humanDoubleLanguageCount,0);
  assert.equal(pragmaticsCoverage.resourceIntegrityCount,30);
  assert.equal(pragmaticsCoverage.perLanguage.length,30);
  assert.ok(pragmaticsCoverage.perLanguage.every(item=>
   item.status==="loaded"&&item.reviewMode==="ai-internal"&&item.entryCount===2&&
   /^[0-9a-f]{64}$/u.test(item.sha256)&&Number.isSafeInteger(item.byteLength)&&item.byteLength>0
  ));
  assert.deepEqual(result.ownPragmaticsPackageCoverage,pragmaticsCoverage);
  assert.ok(report.limitations.some(item=>item.includes("exactly two AI-internally reviewed speech-act patterns per base language")));
 assert.equal(report.sourceVersionIdPolicy,"runtime30-source-version/2");
 assert.equal(report.neuralReplayCompatibleBaseline,false);
 assert.equal(report.neuralReplayedSourceCount,0);
 assert.equal(report.neuralTrainingExamplesReplayedThisCycle,0);
 assert.equal(report.neuralTrainingSamplingPolicy.startsWith("balanced-by-language-then-source"),true);
 assert.equal(report.neuralTrainingLanguageCount,30);
 assert.equal(report.neuralTrainingByLanguage.length,30);
 assert.equal(report.neuralTrainingByLanguage.filter(item=>item.codePoints>0).length,30);
 assert.equal(Object.keys(report.trainingCodePointsByLanguage).length,30);
 assert.ok(Object.values(report.trainingCodePointsByLanguage).every(value=>Number.isSafeInteger(value)&&value>0));
 assert.equal(Object.values(report.trainingCodePointsByLanguage).reduce((sum,value)=>sum+value,0),
  report.holdoutSplit.trainingCodePoints);
 assert.deepEqual(report.neuralTrainingByLanguage.map(item=>item.languageTag),
  [...report.neuralTrainingByLanguage.map(item=>item.languageTag)].sort());
 assert.ok(report.neuralTrainingByLanguage.every(item=>
  item.sourceCount>0&&item.documentCount>0&&item.codePoints>0&&item.letterCodePoints>0&&
  item.expectedScripts.length>0&&item.expectedScriptCodePoints>=0&&
  item.expectedScriptRatio>=0&&item.expectedScriptRatio<=1&&
  Object.keys(item.observedScripts).length>0
 ));
 assert.equal(report.neuralTrainingByLanguage.reduce((sum,item)=>sum+item.codePoints,0),
  report.neuralTrainingCodePointsUsed);
 assert.equal(Object.keys(report.neuralTrainingBudgetByLanguage).length,30);
 assert.equal(Object.values(report.neuralTrainingBudgetByLanguage).reduce((sum,value)=>sum+value,0),report.neuralTrainingCodePointBudget);
 assert.ok(report.neuralTrainingBudgetByLanguage.ja>report.neuralTrainingBudgetByLanguage.en);
 assert.ok(report.neuralTrainingBudgetByLanguage.th>report.neuralTrainingBudgetByLanguage.en);
 assert.ok(report.neuralTrainingBudgetByLanguage.zh>report.neuralTrainingBudgetByLanguage.en);
 assert.ok(report.neuralTrainingBudgetByLanguage.tr>report.neuralTrainingBudgetByLanguage.en);
 // Integer remainder distribution may differ by one between equally weighted languages.
 assert.ok(Math.abs(report.neuralTrainingBudgetByLanguage.ko-report.neuralTrainingBudgetByLanguage.en)<=1);
 assert.ok(report.sourceLocaleDeclaredLabels.Danish>0);
 assert.ok(report.sourceLocaleDeclaredLabels.Dutch>0);
 assert.equal(report.sourceLocaleCoverage.Danish,undefined);
 assert.equal(report.sourceLocaleCoverage.Dutch,undefined);
 assert.ok(report.sourceLocaleCoverage.da>0);
 assert.ok(report.sourceLocaleCoverage.nl>0);
 assert.deepEqual(result.sourceLocaleDeclaredLabels,report.sourceLocaleDeclaredLabels);
 assert.ok(report.sourceLocaleUnmappedLabels.Danish>0);
 assert.ok(report.sourceLocaleUnmappedLabels.Dutch>0);
 assert.deepEqual(result.sourceLocaleUnmappedLabels,report.sourceLocaleUnmappedLabels);
 assert.ok(report.sourceLocaleCoverage["en-AU"]>0);
 assert.ok(report.sourceLocaleCoverage["en-US"]>0);
 assert.ok(report.sourceLocaleTags.includes("zh-Hant"));
 assert.ok(report.variantSourceLocaleTags.includes("en-AU"));
 assert.match(report.variantTrainingStatus,/regional neural training covers 18 exact catalogued locales.*18 neural locale tags.*exact-locale held-out probes/u);
 assert.equal(report.variantNeuralTrainingSummary.languagesTrained,18);
 assert.equal(report.variantNeuralTrainingSummary.languageTags.length,18);
 assert.equal(report.variantNeuralTrainingSummary.holdoutLanguageTags.length,18);
 assert.deepEqual(report.variantNeuralTrainingSummary.holdoutLanguageTags,report.variantNeuralTrainingSummary.languageTags);
 assert.ok(report.variantNeuralTrainingSummary.trainingExamples>0);
 assert.ok(report.variantNeuralTrainingSummary.holdoutExamples>0);
 assert.ok(Number.isFinite(report.variantNeuralTrainingSummary.holdoutNll));
 assert.ok(Number.isFinite(report.variantNeuralTrainingSummary.holdoutVocabularyCoverage));
 assert.equal(report.variantNeuralTrainingSummary.holdoutByLocale.length,18);
 assert.deepEqual(report.variantNeuralTrainingSummary.holdoutByLocale.map(item=>item.languageTag),report.variantNeuralTrainingSummary.languageTags);
 assert.ok(report.variantNeuralTrainingSummary.holdoutByLocale.every(item=>item.examples>0&&Number.isFinite(item.meanNegativeLogLikelihood)&&Number.isFinite(item.nextCodePointTop1Accuracy)&&Number.isFinite(item.codePointCoverage)&&Number.isFinite(item.distinctCodePointCoverage)));

 assert.equal(report.variantTrainingMatrixSummary.neuralVariantsPretrained,18);
 assert.equal(report.variantTrainingMatrixSummary.neuralVariantHoldoutEvaluations,18);
 assert.equal(report.variantNeuralTrainingSummary.runtimeIntegrated,true);
 assert.equal(report.variantSpecialistTrainingSummary.runtimeIntegrated,true);
 assert.equal(report.variantSpecialistTrainingSummary.runtimeIntegratedLanguages,18);
 assert.equal(report.variantSpecialistTrainingSummary.holdoutProbedLanguages,18);
 assert.equal(report.runtimeVariantSpecialistRoutingIntegrated,true);
 assert.equal(report.exactLocaleAcquisitionLanguages,18);
 assert.equal(report.exactLocaleAcquisitionSummaryRows.length,18);
 assert.ok(report.exactLocaleAcquisitionSummaryRows.every(item=>item.sourceCount>0&&item.sampledCodePoints===item.trainingCodePoints+item.holdoutCodePoints&&item.trainingCodePoints>0&&item.holdoutCodePoints>0));
 assert.ok(report.variantTrainingMatrix.filter(item=>!item.isBaseLanguage&&item.exactLocaleAcquired).every(item=>item.exactLocaleSourceCount>0&&item.exactLocaleTrainingCodePoints>0&&item.exactLocaleHoldoutCodePoints>0));
 assert.equal(report.runtimeVariantSpecialistLanguagesVerified,18);
 assert.equal(report.runtimeVariantSpecialistChecks.length,18);
 assert.ok(report.runtimeVariantSpecialistChecks.every(item=>item.profileResolution==="exact-locale"&&item.profileLanguageTags.length===1&&item.profileLanguageTags[0]===item.languageTag&&item.layersVerified.length===9&&item.holdoutProbeCodePoints>0));
 assert.equal(report.variantNeuralTrainingSummary.runtimeIntegratedLanguages,18);
 assert.equal(report.runtimeVariantNeuralRoutingIntegrated,true);
 assert.equal(report.runtimeVariantNeuralLanguagesVerified,18);
 assert.equal(report.runtimeVariantNeuralChecks.length,18);
 assert.ok(report.runtimeVariantNeuralChecks.every(item=>item.languageResolution==="exact-training-locale"&&item.selectedModelLanguageTag===item.languageTag));
 assert.equal(report.variantNeuralTrainingSummary.independentlyEvaluated,false);
 assert.ok(report.variantNeuralCheckpointBytes>0);
 assert.match(report.variantNeuralCheckpointSha256,/^[a-f0-9]{64}$/u);
 assert.equal(report.variantTrainingMatrix.length,97);
 assert.equal(new Set(report.variantTrainingMatrix.map(item=>item.languageTag)).size,97);
 assert.equal(report.variantTrainingMatrixSummary.cataloguedTags,97);
 assert.equal(report.variantTrainingMatrixSummary.baseLanguageModelsTrained,30);
 assert.equal(report.variantTrainingMatrixSummary.variantsTrainedSeparately,0);
 assert.equal(report.variantTrainingMatrixSummary.specialistDistributionalVariantsPretrained,18);
 assert.equal(report.variantTrainingMatrixSummary.independentVariantEvaluations,0);
 assert.ok(report.variantTrainingMatrix.every(item=>item.independentlyEvaluated===false));
 assert.ok(report.variantTrainingMatrix.filter(item=>item.isBaseLanguage).every(item=>item.trainingStatus==="trained-in-base-language-model"));
 assert.ok(report.variantTrainingMatrix.filter(item=>!item.isBaseLanguage).every(item=>["variant-neural-pretrained-holdout-evaluated-and-runtime-integrated","specialist-distributional-pretrained-holdout-probed-and-runtime-integrated","specialist-distributional-pretrained-not-integrated-or-evaluated","locale-data-available-not-trained-separately","no-locale-specific-source"].includes(item.trainingStatus)));
 assert.equal(report.variantTrainingMatrixSummary.specialistDistributionalVariantHoldoutProbes,18);
 assert.ok(report.variantTrainingMatrix.filter(item=>item.specialistDistributionalPretrained&&!item.isBaseLanguage).every(item=>item.specialistDistributionalHoldoutProbed));
 assert.ok(report.variantTrainingMatrix.filter(item=>item.specialistDistributionalPretrained&&!item.neuralVariantPretrained&&!item.isBaseLanguage).every(item=>item.trainingStatus==="specialist-distributional-pretrained-holdout-probed-and-runtime-integrated"));
 assert.ok(report.variantTrainingMatrix.filter(item=>item.neuralVariantPretrained&&!item.isBaseLanguage).every(item=>item.trainingStatus==="variant-neural-pretrained-holdout-evaluated-and-runtime-integrated"&&item.neuralVariantHoldoutEvaluated));
 assert.ok(report.variantTrainingMatrix.some(item=>item.languageTag==="en-AU"&&item.exactLocaleSourceCount>0));
 assert.ok(report.variantTrainingMatrix.some(item=>item.languageTag==="zh-Hant"&&item.exactLocaleSourceCount>0));
 assert.ok(report.variantTrainingMatrix.some(item=>item.languageTag==="zh-Hans-CN"&&item.exactLocaleSourceCount===0));
 assert.equal(result.variantTrainingStatus,report.variantTrainingStatus);
 assert.deepEqual(result.variantSpecialistTrainingSummary,report.variantSpecialistTrainingSummary);
 assert.equal(result.runtimeVariantSpecialistRoutingIntegrated,true);
 assert.equal(result.runtimeVariantSpecialistLanguagesVerified,18);
 assert.deepEqual(result.variantNeuralTrainingSummary,report.variantNeuralTrainingSummary);
 assert.equal(result.variantNeuralCheckpointPath,report.variantNeuralCheckpointPath);
 assert.equal(result.variantSpecialistCheckpointPath,report.variantSpecialistCheckpointPath);
 assert.deepEqual(result.variantTrainingMatrix,report.variantTrainingMatrix);
 assert.deepEqual(result.variantTrainingMatrixSummary,report.variantTrainingMatrixSummary);
 assert.deepEqual(result.sourceLocaleCoverage,report.sourceLocaleCoverage);
 assert.equal(report.specialistCorpusPretrainingTrained,true);
 assert.equal(report.specialistCorpusPretraining.languagesTrained,30);
 assert.equal(report.specialistCorpusPretraining.layersTrained.length,9);
 assert.equal(report.specialistCorpusPretraining.perLanguage.length,30);
 assert.equal(report.variantSpecialistTrainingSummary.languagesTrained,18);
 assert.ok(report.variantSpecialistTrainingSummary.documentsTrained>0);
 assert.equal(report.variantSpecialistTrainingSummary.exactVariantTags.length,18);
 assert.equal(report.variantSpecialistTrainingSummary.layersTrained.length,9);
 assert.equal(report.variantSpecialistTrainingSummary.localeCoverage.length,18);
 assert.deepEqual(report.variantSpecialistTrainingSummary.localeCoverage.map(item=>item.languageTag),report.variantSpecialistTrainingSummary.exactVariantTags);
 assert.ok(report.variantSpecialistTrainingSummary.localeCoverage.every(item=>
  item.sourceCount>0&&item.documentCount>0&&item.codePointCount>0&&item.tokenCount>0&&item.sentenceCount>0&&
  Object.keys(item.layers).length===9&&Object.values(item.layers).every(layer=>
   Number.isSafeInteger(layer.observations)&&layer.observations>=0&&
   Number.isSafeInteger(layer.distinctFeatureCount)&&layer.distinctFeatureCount>=0&&
   Number.isSafeInteger(layer.retainedFeatureCount)&&layer.retainedFeatureCount>=0&&
   typeof layer.featureCapacityReached==="boolean"&&Number.isSafeInteger(layer.truncatedFeatureObservations)
  )
 ));

 assert.ok(report.variantSpecialistCheckpointBytes>0);
 assert.match(report.variantSpecialistCheckpointSha256,/^[a-f0-9]{64}$/u);
 assert.equal(report.specialistRuntimeProfileLanguages,30+report.variantSpecialistTrainingSummary.languagesTrained);
 assert.match(report.specialistRuntimeCheckpointSha256,/^[a-f0-9]{64}$/u);
 const variantNeural=JSON.parse(await readFile(result.variantNeuralCheckpointPath,"utf8"));
 assert.equal(variantNeural.languageTags.length,18);
 assert.equal(variantNeural.training.examples,report.variantNeuralTrainingSummary.trainingExamples);
 const variantSpecialist=JSON.parse(await readFile(result.variantSpecialistCheckpointPath,"utf8"));
 assert.equal(variantSpecialist.languagesTrained,18);
 assert.equal(variantSpecialist.layersTrained.length,9);
 assert.equal(result.specialistRuntimeProfileLanguages,30+report.variantSpecialistTrainingSummary.languagesTrained);
 assert.match(result.specialistRuntimeCheckpointSha256,/^[a-f0-9]{64}$/u);
 assert.ok(variantSpecialist.languages.every(language=>Object.values(language.layers).every(layer=>layer.observations>0)));
 assert.ok(report.specialistCorpusPretraining.perLanguage.every(language=>Object.values(language.layerObservations).length===9&&Object.values(language.layerObservations).every(count=>count>0)));
 assert.ok(report.specialistCorpusPretraining.perLanguage.every(language=>
  typeof language.tokenizationStrategy==="string"&&language.tokenCount>0&&language.sentenceCount>0));
 assert.equal(report.acquisitionExecuted,true);
 assert.equal(report.trainingPipelineExecuted,true);
 assert.equal(report.trainingExecuted,true);
 assert.equal(report.allEngineCheckpointsReused,false);
 assert.deepEqual(report.engineTrainingExecuted,{statistical:true,neural:true,specialist:true});
 assert.equal(report.worksAcquiredAndValidated,registry.sources.length-2);
 assert.equal(report.worksTrained,registry.sources.length-32);
 assert.ok(report.statisticalRecordsAddedThisCycle>0);
 assert.ok(report.neuralTrainingExamplesAddedThisCycle>0);
 assert.equal(result.neuralTrainingExamplesRetainedThisCycle,report.neuralTrainingExamplesRetainedThisCycle);
 assert.equal(result.neuralTrainingExamplesRolledBackThisCycle,report.neuralTrainingExamplesRolledBackThisCycle);
 assert.equal(result.neuralTrainingExamplesUnchangedThisCycle,report.neuralTrainingExamplesUnchangedThisCycle);
 assert.deepEqual(result.neuralAdapterRollbackSummary,report.neuralAdapterRollbackSummary);
 assert.ok(report.specialistTrainingDocumentsUsedThisCycle>0);
 assert.equal(report.holdoutSplit.strategy,"deterministic-complete-source-reservation-plus-within-source-internal-diagnostic");
 assert.equal(report.holdoutSplit.independentSourceHoldoutCount,30);
 assert.equal(report.holdoutSplit.independentSourceHoldoutLanguages,30);
 assert.deepEqual(report.holdoutSplit.independentSourceHoldoutMissingLanguages,[]);
 assert.equal(report.holdoutSplit.trainingSourceCount,registry.sources.length-32);
 assert.equal(report.holdoutSplit.totalAcquiredSourceCount,registry.sources.length-2);
 assert.equal(report.independentSourceHoldoutSelection.completeLanguageCoverage,true);
 assert.equal(report.independentSourceHoldoutEvaluation.completeLanguageCoverage,true);
 assert.equal(report.independentSourceHoldoutEvaluation.languagesEvaluated,30);
 assert.ok(report.independentSourceHoldoutEvaluation.perLanguage.every(item=>item.sourceId&&item.codePoints>0&&item.rankOfExpectedLanguage>=1&&item.rankOfExpectedLanguage<=30));
 assert.equal(report.neuralModel.independentSourceHoldoutEvaluation.holdoutScope,"independent-sources");
 assert.equal(report.neuralModel.independentSourceHoldoutEvaluation.trainingSourceOverlapCount,0);
 assert.equal(report.neuralModel.independentSourceHoldoutEvaluation.languagesEvaluated,30);
 assert.deepEqual(report.neuralModel.independentSourceHoldoutEvaluation.missingLanguages,[]);
 assert.equal(report.neuralModelTrained,true);
 assert.equal(report.neuralModel.languageCount,30);
 assert.ok(report.neuralModel.trainingExamples>0);
 assert.equal(report.neuralModel.checkpointMustRemainPrivate,true);
 assert.equal(report.neuralModel.holdoutEvaluation.languagesEvaluated,30);
 assert.ok(report.neuralModel.holdoutEvaluation.examples>0);
 assert.ok(Number.isFinite(report.neuralModel.holdoutEvaluation.meanNegativeLogLikelihood));
 assert.equal(neural.manifestSha256,report.provenanceSha256);
 assert.equal(report.languagesTrained,30);
 assert.equal(report.runtimeProfileLanguagesVerified,30);
 assert.equal(report.runtimeEngineBundleChecks.length,30);
 assert.equal(report.runtimeEngineBundleLanguagesVerified,30);
 assert.equal(report.allThreeEnginesExecutedPerLanguage,true);
 assert.ok(report.runtimeEngineBundleChecks.every(item=>item.allThreeEnginesExecuted&&item.failureCount===0));
 assert.ok(report.runtimeEngineBundleChecks.every(item=>{
  const statuses=item.specialistLayerStatuses.idioms;
  const allowedStatuses=["supported","candidate","contradicted","abstained","unavailable"];
  const total=Object.values(statuses??{}).reduce((sum,count)=>sum+count,0);
  const invalid=Object.entries(statuses??{}).some(([status,count])=>
   !allowedStatuses.includes(status)||!Number.isSafeInteger(count)||count<0);
  return statuses&&total>=1&&!invalid;
 }),"every emitted idiom evidence item must use an explicit runtime status; never silently upgrade it to verified");
 assert.ok(report.runtimeEngineBundleChecks.every(item=>{
  const statuses=item.specialistLayerStatuses["cultural-pragmatics"];
  return statuses&&Object.values(statuses).reduce((sum,count)=>sum+count,0)>=1&&
   Object.keys(statuses).every(status=>["abstained","unavailable"].includes(status));
 }),"cultural-pragmatics must abstain or remain unavailable without its own reviewed cultural notes");
 assert.equal(report.withinWorkHoldoutEvaluation.method,"interleaved-16-contiguous-blocks-reserving-every-fourth-block-with-boundary-preservation");
 assert.equal(report.withinWorkHoldoutEvaluation.scope,"same-source interleaved internal holdout; training-only model selection diagnostic, not independent release gold");
 assert.match(report.neuralModel.holdoutScope,/whole-work or auxiliary sentence-domain/u);
 assert.equal(report.withinWorkHoldoutEvaluation.status,"complete");
 assert.ok(report.limitations.some(item=>item.includes("every fourth block across 16 contiguous blocks")));
 assert.ok(report.limitations.every(item=>!item.includes("final 25%")));
 assert.equal(report.withinWorkHoldoutEvaluation.recordsEvaluated,30);
 assert.equal(report.withinWorkHoldoutEvaluation.languagesEvaluated,30);
 assert.ok(report.withinWorkHoldoutEvaluation.perLanguage.every(item=>item.rankOfExpectedLanguage>=1&&item.rankOfExpectedLanguage<=30));
 assert.equal(report.withinWorkHoldoutEvaluation.confusionPairs.reduce((sum,item)=>sum+item.count,0),30);
 assert.equal(report.withinWorkHoldoutEvaluation.confusionPairs.length<=30,true);
 assert.ok(Number.isFinite(report.withinWorkHoldoutEvaluation.meanTop1ScoreMargin));
 assert.equal(report.withinWorkHoldoutEvaluation.scoreInterpretation,"expected-language log-likelihood gap is expected profile score minus the strongest alternative; positive means the expected profile is preferred");
 assert.ok(report.withinWorkHoldoutEvaluation.perLanguage.every(item=>
  Number.isFinite(item.top1Score)&&Number.isFinite(item.runnerUpScore)&&
  Number.isFinite(item.top1ScoreMargin)&&item.top1ScoreMargin>=0&&
  Number.isFinite(item.expectedLanguageScore)&&Number.isFinite(item.expectedLanguageScoreGap)
 ));

 assert.equal(report.withinWorkHoldoutEvaluation.independentGoldValidation,false);
 assert.equal(report.withinWorkHoldoutEvaluation.rawTextStored,false);
 assert.equal(report.sources.length,registry.sources.length-2);
 assert.equal(report.authorizedSourceCount,registry.sources.length);
 assert.equal(report.worksTrained,registry.sources.length-32);
 assert.ok(report.sourcesPerLanguage.en>1);
 const languageTotals=new Map();
 for(const row of report.sources){
  const current=languageTotals.get(row.languageBase)??{training:0,withinWorkHoldout:0,independentWorkHoldout:0};
  if(row.independentHoldout===true)current.independentWorkHoldout+=row.holdoutCodePoints;
  else{
   current.training+=row.trainingCodePoints;
   current.withinWorkHoldout+=row.holdoutCodePoints;
  }
  languageTotals.set(row.languageBase,current);
 }
 assert.equal(languageTotals.size,30);
 assert.ok([...languageTotals.values()].every(total=>
  total.training+total.withinWorkHoldout>=4000&&
  total.training>total.withinWorkHoldout*2&&
  total.independentWorkHoldout>0
 ));
 assert.ok(report.sources.some(row=>row.trainingCodePoints<3000),"short individual works must contribute to the combined language training set");
 assert.equal(report.independentGoldValidation,false);
 assert.ok(report.limitations.some(item=>item.includes("multiple works per base language")));
 assert.ok(!report.limitations.some(item=>item.startsWith("One literary work per language")));
 assert.ok(report.limitations.some(item=>item.includes("exact canonical locale tags")&&item.includes("not independently validated")));
 assert.ok(report.variantNeuralTrainingSummary.runtimeIntegrated===true);
 assert.equal(report.productIncorporation,false);
 assert.equal(report.rawTextPersisted,false);
 assert.equal(report.rawTextPrinted,false);
 assert.equal(report.rawTextUploaded,false);
 assert.equal(report.rawTextCommitted,false);
 assert.equal(report.literalNgramStringsStored,false);
 assert.ok(report.sources.every(row=>/^[a-f0-9]{64}$/u.test(row.sampleSha256)));
 const serialized=JSON.stringify({profile,report,neural});
 assert.equal(serialized.includes("Proyecto propio de prueba"),false);
 assert.equal(serialized.includes("語言"),false);
 assert.equal(serialized.includes("ngram"),true);
 assert.ok(result.profileBytes>0);
 // The 1.8.0 specialist checkpoint is the direct predecessor of 1.9.0.
 // Keep it loadable so a source expansion can rebuild it instead of blocking
 // the entire private training cycle.
 const legacyCompatibleBundle=JSON.parse(await readFile(bundlePath,"utf8"));
 legacyCompatibleBundle.specialistCheckpoint.schema="runtime30-specialist-corpus-pretraining/1.9.0";
 await writeFile(bundlePath,JSON.stringify(legacyCompatibleBundle));
 const secondOutput=path.join(root,"runtime30-resumed-profile.json");
 const resumedProgress=[];
 const resumed=await trainApprovedLiteratureRuntime30({
  outputPath:secondOutput,
  reportPath:secondOutput.replace(/\.json$/u,".report.json"),
  resumeCheckpointBundlePath:bundlePath,
  maxCodePoints:12000,
  overwrite:false
 },{
  validateImpl:fakeValidation,
  onProgress:event=>resumedProgress.push(event)
 });
 const resumedNeural=JSON.parse(await readFile(secondOutput.replace(/\.json$/u,".neural-checkpoint.json"),"utf8"));
 const legacyBundleAfterResume=JSON.parse(await readFile(bundlePath,"utf8"));
 assert.equal(legacyBundleAfterResume.specialistCheckpoint.schema,"runtime30-specialist-corpus-pretraining/1.9.0",
  "the input checkpoint remains immutable while the resumed output is written separately");
 const resumedBundlePath=secondOutput.replace(/\.json$/u,".checkpoint-bundle.json");
 const bundle=JSON.parse(await readFile(resumedBundlePath,"utf8"));
 assert.equal(bundle.schema,"runtime30-private-checkpoint-bundle/1");
 assert.equal(bundle.sourceLedger.length,registry.sources.length-32);

 const authorizedTurkishStories=registry.sources.filter(source=>source.sourceId.startsWith("mcm-tr-story-"));
 const reportStoryRows=report.sources.filter(source=>source.sourceId.startsWith("mcm-tr-story-"));
 assert.equal(reportStoryRows.length,5);
 for(const source of authorizedTurkishStories){
  const row=reportStoryRows.find(item=>item.sourceId===source.sourceId);
  assert.ok(row,source.sourceId);
  assert.equal(row.segmentTitle,source.segmentTitle);
  assert.equal(row.firstPublicationDate,source.firstPublicationDate);
  assert.equal(row.publicationProofUrl,source.publicationProofUrl);
  assert.equal(row.authorDeathYear,source.authorDeathYear);
 }
 for(const row of bundle.sourceLedger.filter(item=>item.sourceId.startsWith("mcm-tr-story-"))){
  const source=authorizedTurkishStories.find(item=>item.sourceId===row.sourceId);
  assert.ok(source,row.sourceId);
  assert.equal(row.repositoryBookTitle,source.repositoryBookTitle);
  assert.equal(row.segmentTitle,source.segmentTitle);
  assert.equal(row.firstPublication,source.firstPublication);
  assert.equal(row.firstPublicationDate,source.firstPublicationDate);
  assert.equal(row.publicationProofUrl,source.publicationProofUrl);
  assert.equal(row.authorDeathYear,source.authorDeathYear);
  assert.equal(row.sourceVariety,source.sourceVariety);
 }
 const sourceVersionIds=bundle.sourceLedger.map(item=>item.sourceVersionId);
 assert.deepEqual(sourceVersionIds,[...sourceVersionIds].sort((a,b)=>a<b?-1:a>b?1:0));
 assert.equal(bundle.statisticalProfile.languageCount,30);
 assert.equal(bundle.specialistCheckpoint.languagesTrained,30);
 assert.equal(bundle.variantSpecialistCheckpoint.languagesTrained,18);
 assert.equal(resumedNeural.epochs,neural.epochs,"unchanged source versions must not be trained twice");
 assert.equal(resumedNeural.training.examples,neural.training.examples);
 assert.deepEqual(resumedNeural.sourceIds,neural.sourceIds);
 assert.equal(resumed.status,"trained-and-runtime-verified");
 assert.equal(bundle.specialistCheckpoint.schema,"runtime30-specialist-corpus-pretraining/1.10.0");
 assert.equal(resumed.acquisitionExecuted,true);
 assert.equal(resumed.trainingPipelineExecuted,true);
 assert.equal(resumed.trainingExecuted,true);
 assert.equal(resumed.allEngineCheckpointsReused,false);
 assert.deepEqual(resumed.engineTrainingExecuted,{statistical:false,neural:false,specialist:true});
 assert.equal(resumed.worksAcquiredAndValidated,registry.sources.length-2);
 assert.equal(resumed.worksTrained,registry.sources.length-32,"total trained-work coverage includes baseline and eligible training works");
 assert.equal(resumed.worksTrainedThisCycle,registry.sources.length-62,"new specialist learning excludes the 30 bootstrap baseline works");
 assert.equal(resumed.statisticalRecordsAddedThisCycle,0);
 assert.equal(resumed.neuralTrainingExamplesAddedThisCycle,0);
 assert.ok(resumed.specialistTrainingDocumentsUsedThisCycle>0);
 assert.equal(resumed.statisticalTrainingMode,"reused-unchanged-checkpoint");
 assert.equal(resumed.neuralTrainingMode,"reused-unchanged-checkpoint");
 const reuseEvent=resumedProgress.find(event=>event.event==="neural-training-reused");
 assert.equal(reuseEvent?.languageCount,30);
 assert.equal(reuseEvent?.sourceCount,neural.sourceIds.length);
 assert.equal(reuseEvent?.trainingExamples,neural.training.examples);
 assert.equal(reuseEvent?.reason,"no-new-approved-source-versions");
 assert.equal(resumedProgress.some(event=>event.event==="neural-training-started"),false);
 assert.equal(resumedProgress.some(event=>event.event==="neural-training-sample-selected"),false);
 assert.equal(resumedProgress.some(event=>event.event==="neural-training-completed"),false);
 assert.equal(resumedProgress.some(event=>event.event==="neural-checkpoint-diagnostic-completed"),true);
 assert.equal(resumedProgress.some(event=>event.event==="specialist-corpus-training-completed"),true);
 assert.equal(resumedProgress.find(event=>event.event==="specialist-corpus-checkpoint-ready")?.trainingMode,"full-corpus-rebuild-after-specialist-schema-change");
 assert.equal(resumed.specialistTrainingMode,"full-corpus-rebuild-after-specialist-schema-change");
 assert.equal(resumed.specialistCorpusPretrainingTrained,true);
 assert.equal(resumed.specialistCorpusCheckpointReused,false);
 assert.equal(resumed.recordsUsedForTraining,result.recordsUsedForTraining);
 assert.equal(resumed.neuralLanguagesTrained,30);

 // A forced neural-only retrain must initialize fresh neural weights while
 // retaining the previous checkpoint solely for independent pre/post scoring.
 // Also downgrade only the neural schema to the supported v4 predecessor: this
 // must not invalidate the compatible statistical or specialist checkpoints.
 const neuralOnlyResumeBundlePath=path.join(root,"runtime30-neural-v4-resume-bundle.json");
 const neuralOnlyResumeBundle=JSON.parse(await readFile(resumedBundlePath,"utf8"));
 neuralOnlyResumeBundle.neuralCheckpoint.schema="runtime30-position-aware-char-context-v4";
 await writeFile(neuralOnlyResumeBundlePath,JSON.stringify(neuralOnlyResumeBundle));
 const neuralOnlyOutput=path.join(root,"runtime30-forced-neural-only-retrain.json");
 const neuralOnlyProgress=[];
 const neuralOnly=await trainApprovedLiteratureRuntime30({
  outputPath:neuralOnlyOutput,
  reportPath:neuralOnlyOutput.slice(0,-5)+".report.json",
  resumeCheckpointBundlePath:neuralOnlyResumeBundlePath,
  maxCodePoints:12000,
  overwrite:false,
  forceNeuralRetrain:true
 },{
  validateImpl:fakeValidation,
  onProgress:event=>neuralOnlyProgress.push(event)
 });
 assert.equal(neuralOnly.status,"trained-and-runtime-verified");
 assert.deepEqual(neuralOnly.engineTrainingExecuted,{statistical:false,neural:true,specialist:false},
  "a legacy neural schema must rebuild only neural weights, not invalidate unchanged engines");
 assert.equal(neuralOnly.statisticalTrainingMode,"reused-unchanged-checkpoint");
 assert.equal(neuralOnly.specialistTrainingMode,"reused-unchanged-checkpoint");
 const schemaRebuild=neuralOnlyProgress.find(event=>event.event==="neural-legacy-schema-forced-neural-rebuild");
 assert.ok(schemaRebuild,"legacy neural schema migration must be reported explicitly");
 assert.equal(schemaRebuild?.statisticalCheckpointPreserved,true);
 assert.equal(schemaRebuild?.specialistCheckpointPreserved,true);
 assert.equal(neuralOnlyProgress.some(event=>event.event==="specialist-checkpoint-invalidated-for-full-retrain"),false,
  "neural-only schema migration must not invalidate the specialist checkpoint");
 assert.equal(neuralOnly.neuralFullCorpusRebuild,true);
 assert.equal(neuralOnly.neuralReplayCompatibleBaseline,false);
 assert.equal(neuralOnly.neuralTrainingCheckpointResumed,false);
 assert.equal(neuralOnly.neuralBaselinePreservedForEvaluation,true);
 assert.equal(neuralOnly.neuralTrainingMode,"full-neural-rebuild-from-approved-sources");
 assert.equal(neuralOnly.neuralTrainingExamplesReplayedThisCycle,0);
 assert.ok(neuralOnly.neuralTrainingExamplesAddedThisCycle>0);
 const neuralInvalidated=neuralOnlyProgress.find(event=>event.event==="neural-checkpoint-invalidated-for-neural-retrain");
 assert.ok(neuralInvalidated,"neural-only retrain must separate training weights from the evaluation baseline");
 assert.equal(neuralInvalidated.scope,"neural-only");
 assert.equal(neuralInvalidated.baselinePreservedForEvaluation,true);
 assert.equal(neuralInvalidated.trainingWeightsResumed,false);
 const neuralOnlyStarted=neuralOnlyProgress.find(event=>event.event==="neural-training-started");
 assert.equal(neuralOnlyStarted?.trainingMode,"full-approved-corpus-neural-rebuild");
 assert.equal(neuralOnlyStarted?.incrementalUpdateScope,"all-parameters");
 assert.equal(neuralOnlyStarted?.trainingCheckpointResumed,false);
 assert.equal(neuralOnlyStarted?.evaluationBaselinePreserved,true);
 assert.equal(neuralOnlyStarted?.sharedTensorsFrozen,false);
 const neuralOnlyCompleted=neuralOnlyProgress.find(event=>event.event==="neural-training-completed");
 assert.equal(neuralOnlyCompleted?.trainingMode,"full-neural-rebuild-from-approved-sources");
 assert.equal(neuralOnlyCompleted?.incrementalUpdateScope,"all-parameters");
 assert.equal(neuralOnlyProgress.some(event=>event.event==="neural-baseline-preserved-for-adapter-update"),false);

 // Force a full three-engine recovery. The old bundle is retained only for pre/post comparison.
 // This exercises the persisted base learning-rate contract that previously
 // caused the private worker to abort before updating neural parameters.
 const forcedOutput=path.join(root,"runtime30-forced-full-retrain.json");
 const forcedProgress=[];
 const forced=await trainApprovedLiteratureRuntime30({
  outputPath:forcedOutput,
  reportPath:forcedOutput.replace(/\.json$/u,".report.json"),
  resumeCheckpointBundlePath:resumedBundlePath,
  maxCodePoints:12000,
  overwrite:false,
  forceFullRetrain:true
 },{
  validateImpl:fakeValidation,
  onProgress:event=>forcedProgress.push(event)
 });
 assert.equal(forced.status,"trained-and-runtime-verified");
 assert.equal(forced.neuralEmbeddingSize,RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE);
 assert.equal(RUNTIME30_NEURAL_MAX_VOCABULARY,8192);
 assert.equal(forced.neuralFullCorpusRebuild,true);
 assert.equal(forced.neuralReplayCompatibleBaseline,false,
  "a full rebuild must not replay or resume the previous neural weights");
 assert.equal(forced.neuralTrainingCheckpointResumed,false);
 assert.equal(forced.neuralBaselinePreservedForEvaluation,true,
  "the previous compatible checkpoint must remain available only for comparable pre/post evaluation");
 assert.equal(forced.neuralTrainingMode,"full-corpus-rebuild-from-approved-sources");
 assert.equal(forced.engineTrainingExecuted.neural,true);
 assert.equal(forced.engineTrainingExecuted.statistical,true);
 assert.equal(forced.engineTrainingExecuted.specialist,true,
  "a forced full rebuild must execute the specialist engine as well as statistical and neural engines");
 assert.equal(forced.specialistTrainingMode,"initial-full-corpus-rebuild");
 assert.equal(forced.specialistCorpusPretrainingTrained,true);
 assert.equal(forced.specialistCorpusCheckpointReused,false);
 assert.ok(forced.specialistTrainingDocumentsUsedThisCycle>0,
  "the specialist engine must consume the authorized training partition during a full rebuild");
 assert.ok(forcedProgress.some(event=>event.event==="specialist-corpus-training-started"),
  "a full rebuild must start specialist corpus training");
 assert.ok(forcedProgress.some(event=>event.event==="specialist-corpus-training-completed"),
  "a full rebuild must complete specialist corpus training");
 const specialistInvalidated=forcedProgress.find(event=>event.event==="specialist-checkpoint-invalidated-for-full-retrain");
 assert.ok(specialistInvalidated,"a full rebuild must explicitly invalidate the previous specialist checkpoint");
 assert.equal(specialistInvalidated?.checkpointReused,false);
 assert.ok(forced.neuralNewSourceCount>0,
  "the rebuilt checkpoint must establish its own authorized training-source ledger");
 assert.equal(forced.neuralTrainingExamplesReplayedThisCycle,0,
  "the full rebuild starts a new checkpoint ledger rather than counting old-weight replay");
 assert.ok(forced.neuralTrainingExamplesAddedThisCycle>0,
  "the newly initialized neural checkpoint must contain examples learned in this cycle");
 const invalidated=forcedProgress.find(event=>event.event==="neural-checkpoint-invalidated-for-full-retrain");
 assert.ok(invalidated,"full rebuild must explicitly invalidate the previous neural training checkpoint");
 assert.equal(invalidated?.baselinePreservedForEvaluation,true);
 assert.equal(invalidated?.trainingWeightsResumed,false);
 const forcedNeuralCompleted=forcedProgress.find(event=>event.event==="neural-training-completed");
 assert.ok(forcedNeuralCompleted,"full neural rebuild must emit a completed training event");
 assert.equal(forcedNeuralCompleted.trainingMode,"full-corpus-rebuild-from-approved-sources");
 assert.equal(forcedNeuralCompleted.incrementalUpdateScope,"all-parameters");
 assert.equal(forcedNeuralCompleted.embeddingSize,RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE);
 assert.equal(forcedNeuralCompleted.vocabularyLimit,RUNTIME30_NEURAL_MAX_VOCABULARY);
 assert.ok(forcedNeuralCompleted.vocabularySize<=RUNTIME30_NEURAL_MAX_VOCABULARY);
 assert.equal(forcedNeuralCompleted.checkpointBaseLearningRate,RUNTIME30_NEURAL_INITIAL_LEARNING_RATE);
 assert.equal(forcedNeuralCompleted.adapterLearningRateScale,1);
 const forcedNeuralStarted=forcedProgress.find(event=>event.event==="neural-training-started");
 assert.equal(forcedNeuralStarted?.embeddingSize,RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE);
 assert.equal(forcedNeuralStarted?.checkpointBaseLearningRate,RUNTIME30_NEURAL_INITIAL_LEARNING_RATE);
 assert.equal(forcedNeuralStarted?.adapterLearningRateScale,1);
 assert.equal(forcedNeuralStarted?.effectiveLearningRate,RUNTIME30_NEURAL_INITIAL_LEARNING_RATE);
 assert.equal(forcedNeuralStarted?.trainingCheckpointResumed,false);
 assert.equal(forcedNeuralStarted?.evaluationBaselinePreserved,true);
 assert.equal(forcedNeuralStarted?.sharedTensorsFrozen,false);
 assert.equal(forcedNeuralStarted?.trainingMode,"full-approved-corpus-rebuild");
 assert.equal(forcedProgress.some(event=>event.event==="neural-baseline-preserved-for-adapter-update"),false,
  "a full rebuild must not announce an adapter-only checkpoint resume");
});

test("controlled full neural rebuild uses the configured 32 dimensions and an 8192-entry vocabulary",()=>{
 assert.equal(RUNTIME30_NEURAL_INITIAL_LEARNING_RATE,0.00125);
 assert.equal(RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE,32);
 assert.equal(RUNTIME30_NEURAL_MAX_VOCABULARY,8192);
});

test("adapter-only recovery increases the step after the half-rate replay retained no adapters",()=>{
 assert.equal(RUNTIME30_NEURAL_ADAPTER_LEARNING_RATE_SCALE,1);
});

test("only exact owner-listed sources enter the trainer",async()=>{
 const root=await temporaryDirectory();
 await assert.rejects(()=>trainApprovedLiteratureRuntime30({
  outputPath:path.join(root,"bad-profile.json"),
  reportPath:path.join(root,"bad-profile.report.json"),
  maxCodePoints:4000
 },{
  validateImpl:async(_options,dependencies)=>{
   const sample="x".repeat(4000);
   const outside={...registry.sources[0],sourceId:"not-authorized",languageBase:"en"};
   await dependencies.onAcquiredSample(outside,sample,{
    rawSha256:"a".repeat(64),textSha256:"b".repeat(64),rawBytes:4000,
    license:"CC0-1.0",sourceUrl:"https://example.invalid/source",
    proofUrl:"https://example.invalid/rights",sampledCodePoints:4000
   });
   return {languagesRuntimeValidated:30,languagesWithTemporaryText:30,trainingPerformed:false};
  }
 }),{code:"SOURCE_NOT_ALLOWLISTED"});
});
test("accepts OCR timeouts only for allowlisted public-domain scans in their exact languages",()=>{
 const allowed=new Map(registry.sources.map(source=>[source.sourceId,source]));
 const scans=[
  registry.sources.find(source=>source.sourceType==="commons-public-domain-scan"&&source.languageBase==="id"),
  registry.sources.find(source=>source.sourceType==="commons-hindi-public-domain-scan"&&source.languageBase==="hi"),
  registry.sources.find(source=>source.sourceType==="commons-urdu-public-domain-scan"&&source.languageBase==="ur"),
  registry.sources.find(source=>source.sourceType==="commons-arabic-public-domain-scan"&&source.languageBase==="ar"),
  registry.sources.find(source=>source.sourceType==="commons-thai-public-domain-scan"&&source.languageBase==="th"),
  registry.sources.find(source=>source.sourceType==="commons-vietnamese-public-domain-scan"&&source.languageBase==="vi"),
  registry.sources.find(source=>source.sourceType==="commons-tamil-public-domain-scan"&&source.languageBase==="ta"),
  registry.sources.find(source=>source.sourceType==="commons-ukrainian-public-domain-scan"&&source.languageBase==="uk"),
  registry.sources.find(source=>source.sourceType==="commons-farsi-public-domain-scan"&&source.languageBase==="fa")
 ];
 const text=registry.sources.find(source=>!["commons-public-domain-scan","commons-hindi-public-domain-scan","commons-urdu-public-domain-scan","commons-arabic-public-domain-scan","commons-thai-public-domain-scan","commons-vietnamese-public-domain-scan","commons-tamil-public-domain-scan","commons-ukrainian-public-domain-scan","commons-farsi-public-domain-scan"].includes(source.sourceType));
 assert.ok(scans.every(Boolean));assert.ok(text);
 for(const scan of scans){
  assert.equal(isApprovedTransientSourceFailure({sourceId:scan.sourceId,languageBase:scan.languageBase,errorCode:"SOURCE_OCR_TIMEOUT"},allowed),true);
  assert.equal(isApprovedTransientSourceFailure({sourceId:scan.sourceId,languageBase:"en",errorCode:"SOURCE_OCR_TIMEOUT"},allowed),false);
 }
 const arabic=scans.find(source=>source.languageBase==="ar");
 assert.ok(arabic);
 for(const errorCode of ["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"]){
  assert.equal(isApprovedTransientSourceFailure({sourceId:arabic.sourceId,languageBase:"ar",errorCode},allowed),true,errorCode+" is source-local for the exact Arabic scan");
  assert.equal(isApprovedTransientSourceFailure({sourceId:arabic.sourceId,languageBase:"en",errorCode},allowed),false,errorCode+" cannot cross language identity");
 }
 const ukrainian=scans.find(source=>source.languageBase==="uk");
 assert.ok(ukrainian);
 for(const errorCode of ["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"]){
  assert.equal(isApprovedTransientSourceFailure({sourceId:ukrainian.sourceId,languageBase:"uk",errorCode},allowed),true,errorCode+" is source-local for the exact Ukrainian scan");
  assert.equal(isApprovedTransientSourceFailure({sourceId:ukrainian.sourceId,languageBase:"en",errorCode},allowed),false,errorCode+" cannot cross language identity");
 }
 assert.equal(isApprovedTransientSourceFailure({sourceId:text.sourceId,languageBase:text.languageBase,errorCode:"SOURCE_OCR_TIMEOUT"},allowed),false);
 assert.equal(isApprovedTransientSourceFailure({sourceId:text.sourceId,languageBase:text.languageBase,errorCode:"SOURCE_LANGUAGE_MISMATCH"},allowed),false);
});

test("all Commons scanned editions share one statistical source-family key",()=>{
 const commonsScans=registry.sources.filter(source=>source.sourceType.startsWith("commons-"));
 assert.ok(commonsScans.length>=10);
 assert.deepEqual([...new Set(commonsScans.map(resolveRuntime30TrainingSourceFamilyKey))],["wikimedia-commons"]);
});

test("quarantines only the exact Turkish MaCoCu source when strict filters leave no minimum sample",()=>{
 const allowed=new Map(registry.sources.map(source=>[source.sourceId,source]));
 const macocu=registry.sources.find(source=>source.sourceId===RUNTIME30_TURKISH_FILTERED_EMPTY_MACOCU_SOURCE_ID);
 const greek=registry.sources.find(source=>source.sourceId==="macocu-el-en-10");
 const ukrainian=registry.sources.find(source=>source.sourceId==="macocu-uk-en-10");
 assert.ok(macocu&&macocu.sourceType==="macocu-parallel-sentence-tsv"&&macocu.languageBase==="tr");
 assert.ok(greek&&greek.sourceType==="macocu-parallel-sentence-tsv"&&greek.languageBase==="el");
 assert.ok(ukrainian&&ukrainian.sourceType==="macocu-parallel-sentence-tsv"&&ukrainian.languageBase==="uk");
 const failure={sourceId:macocu.sourceId,languageBase:"tr",errorCode:"SOURCE_TEXT_TOO_SHORT"};
 assert.equal(isApprovedTransientSourceFailure(failure,allowed),true);
 assert.equal(validateAcquisitionFailureReport([failure],allowed,[]),true,
  "only the exact pinned Turkish MaCoCu source may be quarantined after its strict filters leave fewer than the minimum sample");
 assert.equal(validateAcquisitionFailureReport([failure],allowed,[macocu.sourceId]),false,
  "a source cannot be both acquired and quarantined");
 assert.equal(validateAcquisitionFailureReport([failure,failure],allowed,[]),false,
  "duplicate quarantine events remain invalid");
 assert.equal(isApprovedTransientSourceFailure({...failure,languageBase:"el"},allowed),false,
  "the Turkish event cannot be reassigned to another language");
 assert.equal(isApprovedTransientSourceFailure({...failure,sourceId:greek.sourceId,languageBase:"el"},allowed),false,
  "other MaCoCu sources cannot use this exact-source exception");
 assert.equal(isApprovedTransientSourceFailure({...failure,sourceId:ukrainian.sourceId,languageBase:"uk"},allowed),false,
  "the Ukrainian source cannot use the Turkish filtered-empty exception");
 assert.equal(isApprovedTransientSourceFailure({...failure,errorCode:"SOURCE_FORMAT_INVALID"},allowed),false,
  "generic format failures remain fatal");
 assert.equal(isApprovedTransientSourceFailure({...failure,errorCode:"SOURCE_HASH_MISMATCH"},allowed),false,
  "source integrity failures remain fatal");
});
test("quarantines only checksum-verified MaCoCu malformed-row ceiling failures per exact source",()=>{
 const allowed=new Map(registry.sources.map(source=>[source.sourceId,source]));
 const macocu=registry.sources.find(source=>source.sourceId==="macocu-uk-en-10");
 const commonVoice=registry.sources.find(source=>source.sourceId==="common-voice-sentence-collector-uk");
 assert.ok(macocu&&macocu.sourceType==="macocu-parallel-sentence-tsv");
 assert.ok(commonVoice&&commonVoice.sourceType==="common-voice-sentence-collector");
 const failure={sourceId:macocu.sourceId,languageBase:"uk",errorCode:"SOURCE_QUARANTINE_LIMIT_EXCEEDED"};
 assert.equal(isApprovedTransientSourceFailure(failure,allowed),true);
 assert.equal(validateAcquisitionFailureReport([failure],allowed,[]),true,
  "the parser drains the object and verifies its pinned MD5 before this source-local code is returned");
 assert.equal(validateAcquisitionFailureReport([failure],allowed,[macocu.sourceId]),false,
  "a source cannot be both acquired and quarantined");
 assert.equal(isApprovedTransientSourceFailure({...failure,languageBase:"tr"},allowed),false);
 assert.equal(isApprovedTransientSourceFailure({
  ...failure,sourceId:commonVoice.sourceId
 },allowed),false,"the MaCoCu-specific code cannot quarantine another source type");
 assert.equal(isApprovedTransientSourceFailure({
  ...failure,errorCode:"SOURCE_FORMAT_INVALID"
 },allowed),false,"generic format failures remain fatal");
 assert.equal(validateAcquisitionFailureReport([failure,failure],allowed,[]),false,
  "duplicate quarantine events remain invalid");
});
test("quarantines only MCM works with an explicit editorial review marker",()=>{
 const allowed=new Map(registry.sources.map(source=>[source.sourceId,source]));
 const heldSources=registry.sources.filter(source=>
  source.sourceRepo==="tideswellgroup/multilingual-classics-markdown"&&
  source.textQuality&&/unproofread|review-required|needs-review|pending-review/iu.test(source.textQuality)
 );
 assert.deepEqual(heldSources.map(source=>source.sourceId).sort(),[
  "mcm-add-es-486a12c2",
  "mcm-add-ko-0734b2bc"
 ]);
 for(const source of heldSources){
  const failure={sourceId:source.sourceId,languageBase:source.languageBase,errorCode:"SOURCE_QUALITY_REVIEW_REQUIRED"};
  assert.equal(isApprovedTransientSourceFailure(failure,allowed),true);
  assert.equal(validateAcquisitionFailureReport([failure],allowed,[]),true);
  assert.equal(validateAcquisitionFailureReport([failure],allowed,[source.sourceId]),false,
   "a quarantined MCM work must never enter the acquired training set");
  assert.equal(isApprovedTransientSourceFailure({...failure,languageBase:"en"},allowed),false);
  assert.equal(isApprovedTransientSourceFailure({...failure,errorCode:"SOURCE_FORMAT_INVALID"},allowed),false,
   "editorial quarantine cannot mask a malformed or integrity-failed source");
 }
 const nonMcm=registry.sources.find(source=>
  source.sourceType==="common-voice-sentence-collector"
 );
 assert.ok(nonMcm);
 assert.equal(isApprovedTransientSourceFailure({
  sourceId:nonMcm.sourceId,languageBase:nonMcm.languageBase,errorCode:"SOURCE_QUALITY_REVIEW_REQUIRED"
 },allowed),false,"the MCM-specific exception cannot quarantine unrelated sources");
});

test("rejects permanent source failures even when the source ID is allowlisted",async()=>{
 const root=await temporaryDirectory();
 await assert.rejects(()=>trainApprovedLiteratureRuntime30({
  outputPath:path.join(root,"invalid-failure-profile.json"),
  reportPath:path.join(root,"invalid-failure-profile.report.json"),
  maxCodePoints:4000
 },{
  validateImpl:async(options,dependencies)=>({
   ...await fakeValidation(options,dependencies),
   sourceFailures:[{sourceId:registry.sources[0].sourceId,languageBase:registry.sources[0].languageBase,errorCode:"SOURCE_HTTP_400"}]
  })
 }),error=>{
   assert.equal(error.code,"RUNTIME30_SOURCE_FAILURE_REPORT_INVALID");
   assert.match(error.message,/SOURCE_HTTP_400/u,"the failure report should identify the exact rejected source error code");
   assert.ok(error.message.includes(registry.sources[0].sourceId),"the failure report should identify the exact rejected source");
   return true;
  });
});
test("refuses to overwrite an existing private profile without an explicit flag",async()=>{
 const root=await temporaryDirectory();
 const outputPath=path.join(root,"existing-profile.json");
 const reportPath=path.join(root,"existing-profile.report.json");
 await writeFile(outputPath,"keep-existing-profile");
 await assert.rejects(()=>trainApprovedLiteratureRuntime30({
  outputPath,reportPath,maxCodePoints:12000,overwrite:false
 },{
  validateImpl:fakeValidation
 }),{code:"OUTPUT_ALREADY_EXISTS"});
 assert.equal(await readFile(outputPath,"utf8"),"keep-existing-profile");
});
test("cleanup removes temporary files generated by this test suite",async()=>{
 for(const directory of tempRoots)await rm(directory,{recursive:true,force:true});
 assert.ok(true);
});


test("interleaved holdout samples all regions without losing or duplicating code points",()=>{
 const points=Array.from({length:4000},(_,index)=>String.fromCodePoint(0x1000+index));
 const split=splitRuntime30TrainingHoldout(points);
 assert.equal(split.trainingCodePoints+split.holdoutCodePoints,points.length);
 assert.equal(split.graphemeCount,segmentExtendedGraphemes(points.join(""),points.length).graphemeCount);
 assert.equal(split.blockCount,16);
 assert.equal(split.holdoutEvery,4);
 assert.equal(split.trainingSegments.length,12);
 assert.equal(split.holdoutSegments.length,4);
 assert.deepEqual(split.trainingSegments.flat(),split.training);
 assert.deepEqual(split.holdoutSegments.flat(),split.holdout);
 for(const segment of [...split.trainingSegments,...split.holdoutSegments]){
  const start=points.indexOf(segment[0]);
  assert.ok(start>=0);
  assert.deepEqual(segment,points.slice(start,start+segment.length),"each segment must remain one contiguous source span");
 }
 assert.equal(split.training.length+split.holdout.length,points.length);
 assert.equal(new Set([...split.training,...split.holdout]).size,points.length);
 const holdoutStarts=split.holdoutSegments.map(segment=>points.indexOf(segment[0]));
 assert.ok(holdoutStarts[0]<1000,"holdout must include an early source region");
 assert.ok(holdoutStarts.at(-1)>=3000,"holdout must include a late source region");
});

test("interleaved holdout rejects malformed configuration and tiny inputs",()=>{
 assert.throws(()=>splitRuntime30TrainingHoldout(["a","b","c"]),{code:"RUNTIME_HOLDOUT_SPLIT_INVALID"});
 assert.throws(()=>splitRuntime30TrainingHoldout(["a","b","c","d"],1,16),{code:"RUNTIME_HOLDOUT_SPLIT_INVALID"});
 assert.throws(()=>splitRuntime30TrainingHoldout(["a","b","c","d"],4,15),{code:"RUNTIME_HOLDOUT_SPLIT_INVALID"});
});

test("large Unicode corpus sampling keeps exact code-point budget and eight separated windows",()=>{
 const source="A🙂漢字—".repeat(12000);
 const sample=sampleTextEvenly(source,4000);
 assert.equal(Array.from(sample).length,4000);
 assert.equal(sample.split("\n").length,8);
 assert.ok(sample.includes("🙂"));
 assert.ok(sample.includes("漢"));
});

test("neural epoch budget defaults to three and rejects unsafe overrides",()=>{
 assert.equal(resolveRuntime30NeuralEpochs(undefined),6);
 assert.equal(resolveRuntime30NeuralEpochs(""),6);
 assert.equal(resolveRuntime30NeuralEpochs("1"),1);
 assert.equal(resolveRuntime30NeuralEpochs("4"),4);
 assert.equal(resolveRuntime30NeuralEpochs("20"),20);
 for(const invalid of ["0","21","1.5","NaN","-1","many"]){
  assert.throws(()=>resolveRuntime30NeuralEpochs(invalid),{code:"INVALID_NEURAL_EPOCHS"});
 }
});
test("rejects duplicate, acquired-and-failed, or language-mismatched quarantine entries",()=>{
 const allowed=new Map(registry.sources.map(source=>[source.sourceId,source]));
 const source=registry.sources[0],other=registry.sources[1];
 const valid={sourceId:source.sourceId,languageBase:source.languageBase,errorCode:"SOURCE_HTTP_429"};
 assert.equal(validateAcquisitionFailureReport([valid],allowed,[]),true);
 assert.equal(validateAcquisitionFailureReport([valid,valid],allowed,[]),false);
 assert.equal(validateAcquisitionFailureReport([valid],allowed,[source.sourceId]),false);
 assert.equal(validateAcquisitionFailureReport([{...valid,languageBase:"xx"}],allowed,[]),false);
 assert.equal(validateAcquisitionFailureReport([{sourceId:other.sourceId,languageBase:other.languageBase,errorCode:"SOURCE_HTTP_400"}],allowed,[]),false);
 const gutenberg=registry.sources.find(item=>item.sourceType==="project-gutenberg");
 assert.ok(gutenberg,"fixture must include an approved Gutenberg work");
 for(const errorCode of ["SOURCE_FORMAT_INVALID","SOURCE_METADATA_MISMATCH"]){
  const quarantined={sourceId:gutenberg.sourceId,languageBase:gutenberg.languageBase,errorCode};
  assert.equal(validateAcquisitionFailureReport([quarantined],allowed,[]),true,
   "all official mirrors may fail source validation without invalidating unrelated authorized works");
  assert.equal(validateAcquisitionFailureReport([quarantined],allowed,[gutenberg.sourceId]),false,
   "a source cannot be both acquired and quarantined");
 }
 const commonVoice=registry.sources.find(item=>item.sourceType==="common-voice-sentence-collector");
 assert.ok(commonVoice);
 assert.equal(validateAcquisitionFailureReport([{
  sourceId:commonVoice.sourceId,languageBase:commonVoice.languageBase,errorCode:"SOURCE_METADATA_MISMATCH"
 }],allowed,[]),false,"Gutenberg-specific quarantine codes must not apply to other source types");
});


test("private output transaction restores every previous checkpoint when a later commit rename fails",async()=>{
 const root=await temporaryDirectory();
 const first=path.join(root,"profile.json"),second=path.join(root,"checkpoint.json");
 await writeFile(first,"old-profile");await writeFile(second,"old-checkpoint");
 let renameCalls=0;
 await assert.rejects(()=>writePrivateFilesTransaction([
  {target:first,content:"new-profile"},{target:second,content:"new-checkpoint"}
 ],true,{renameImpl:async(from,to)=>{
  renameCalls++;
  if(renameCalls===4)throw Object.assign(new Error("simulated commit failure"),{code:"EIO"});
  const fs=await import("node:fs/promises");return fs.rename(from,to);
 }}),/simulated commit failure/u);
 assert.equal(await readFile(first,"utf8"),"old-profile");
 assert.equal(await readFile(second,"utf8"),"old-checkpoint");
});
test("private output transaction rejects duplicate targets before writing",async()=>{
 const root=await temporaryDirectory(),target=path.join(root,"same.json");
 await assert.rejects(()=>writePrivateFilesTransaction([
  {target,content:"one"},{target,content:"two"}
 ]),{code:"OUTPUT_PATH_COLLISION"});
});

test("rejects acquired text when its per-work license differs from the owner allowlist",async()=>{
 const root=await temporaryDirectory();
 const target=registry.sources.find(source=>source.sourceType==="cc0-repository-file"&&!registry.sources.slice(0,2).some(failed=>failed.sourceId===source.sourceId));
 assert.ok(target);
 await assert.rejects(()=>trainApprovedLiteratureRuntime30({
  outputPath:path.join(root,"license-mismatch.json"),
  reportPath:path.join(root,"license-mismatch.report.json"),
  maxCodePoints:4000
 },{
  validateImpl:async(options,dependencies)=>fakeValidation(options,{
   ...dependencies,
   onAcquiredSample:async(source,sample,acquired)=>dependencies.onAcquiredSample(
    source,sample,
    source.sourceId===target.sourceId?{...acquired,license:"CC0-1.0"}:acquired
   )
  })
 }),{code:"SOURCE_ACQUIRED_LICENSE_MISMATCH"});
});

test("enforces the exact per-work license for every authorized corpus family",async()=>{
 const families=[...new Set(registry.sources.map(source=>source.sourceType))];
 assert.deepEqual(families.sort(),[
  "cc0-bengali-rabichaya-work",
  "cc0-repository-file",
  "cc0-thai-oldbooks-work",
  "commons-hindi-public-domain-scan",
  "commons-public-domain-scan",
  "commons-urdu-public-domain-scan",
  "commons-vietnamese-public-domain-scan",
  "commons-tamil-public-domain-scan",
  "commons-arabic-public-domain-scan",
  "commons-thai-public-domain-scan",
  "commons-ukrainian-public-domain-scan",
  "commons-farsi-public-domain-scan",
  "common-voice-sentence-collector",
  "korean-expired-work-plaintext",
  "macocu-parallel-sentence-tsv",
  "project-gutenberg",
  "soranoha-public-domain-plaintext"
 ].sort());
 for(const family of families){
  const root=await temporaryDirectory();
  const target=registry.sources.find(source=>source.sourceType===family&&!registry.sources.slice(0,2).some(failed=>failed.sourceId===source.sourceId));
  assert.ok(target);
  await assert.rejects(()=>trainApprovedLiteratureRuntime30({
   outputPath:path.join(root,"license-mismatch-"+family+".json"),
   reportPath:path.join(root,"license-mismatch-"+family+".report.json"),
   maxCodePoints:4000
  },{
   validateImpl:async(options,dependencies)=>fakeValidation(options,{
    ...dependencies,
    onAcquiredSample:async(source,sample,acquired)=>dependencies.onAcquiredSample(
     source,sample,
     source.sourceId===target.sourceId?{...acquired,license:"UNAUTHORIZED-LICENSE-MISMATCH"}:acquired
    )
   })
  }),{code:"SOURCE_ACQUIRED_LICENSE_MISMATCH"});
 }
});

test("rejects identical normalized samples across different works of the same language",async()=>{
 const root=await temporaryDirectory();
 const source=registry.sources.find(item=>item.languageBase==="en");
 const duplicateSource=registry.sources.find(item=>item.languageBase===source.languageBase&&item.sourceId!==source.sourceId);
 assert.ok(duplicateSource);
 const sample="Distinct test sample for duplicate detection. ".repeat(4);
 await assert.rejects(()=>trainApprovedLiteratureRuntime30({
  outputPath:path.join(root,"duplicate-profile.json"),
  reportPath:path.join(root,"duplicate-profile.report.json"),
  maxCodePoints:4000,overwrite:false
 },{
  validateImpl:async(_options,dependencies)=>{
   const acquisitionFor=(item)=>{
    const rawSha256=hash("raw duplicate:"+item.sourceId);
    const sourceVersion=typeof item.sourceCommit==="string"&&item.sourceCommit.length>0&&
     typeof item.path==="string"&&item.path.length>0
      ?"git:"+item.sourceCommit+":"+item.path
      :Number.isSafeInteger(item.ebookId)&&item.ebookId>0
       ?"project-gutenberg:"+item.ebookId+":"+(item.lastUpdateDate??item.releaseDate??"release-date-unknown")
       :"sha256:"+rawSha256;
    return {
     rawSha256,textSha256:hash(sample),rawBytes:sample.length,
     license:item.workLicense,sourceUrl:"https://example.invalid/"+item.sourceId,
     proofUrl:"https://example.invalid/rights/"+item.sourceId,
     acquiredAtUtc:"2026-12-09T00:00:00.000Z",sourceVersion,
     sourceCommit:item.sourceCommit??null,sourcePath:item.path??null,
     sourceEbookId:item.ebookId??null,sourceBlobSha1:item.blobSha??null,
     sourceBlobSha256:item.blobSha256??null,
     sampledCodePoints:Array.from(sample).length
    };
   };
   await dependencies.onAcquiredSample(source,sample,acquisitionFor(source));
   await dependencies.onAcquiredSample(duplicateSource,sample,acquisitionFor(duplicateSource));
   throw new Error("duplicate sample should have been rejected before this point");
  }
 }),{code:"SOURCE_DUPLICATE_SAMPLE"});
});


test("incremental neural adapter selection rolls back only languages whose independent holdout regresses",()=>{
 const baseline={
  schema:"runtime30-position-gated-char-context-v5",embeddingSize:2,contextWindowSize:8,
  languageTags:["en","es","fr"],vocabulary:["a","b"],
  languageEmbeddings:[0.1,0.2,0.3,0.4,0.5,0.6],
  embeddings:[1,2,3,4],positionEmbeddings:[5,6],outputWeights:[7,8,9,10],outputBias:[11,12]
 };
 const candidate={...baseline,sourceIds:["approved-en","approved-es","approved-fr"],languageEmbeddings:[0.9,0.8,0.7,0.6,0.8,0.7]};
 const before=[
  {languageTag:"en",meanNegativeLogLikelihood:2,nextCodePointTop1Accuracy:0.2},
  {languageTag:"es",meanNegativeLogLikelihood:3,nextCodePointTop1Accuracy:0.3},
  {languageTag:"fr",meanNegativeLogLikelihood:4,nextCodePointTop1Accuracy:0.4}
 ];
 const after=[
  {languageTag:"en",meanNegativeLogLikelihood:2.1,nextCodePointTop1Accuracy:0.21},
  {languageTag:"es",meanNegativeLogLikelihood:2.9,nextCodePointTop1Accuracy:0.29},
  {languageTag:"fr",meanNegativeLogLikelihood:3.8,nextCodePointTop1Accuracy:0.42}
 ];
 const selected=selectRuntime30NeuralAdaptersWithoutHoldoutRegression(candidate,baseline,["en","es","fr"],before,after);
 assert.deepEqual(selected.rolledBackLanguageTags,["en","es"]);
 assert.deepEqual(selected.retainedLanguageTags,["fr"]);
 assert.deepEqual(selected.unchangedLanguageTags,[]);
 assert.deepEqual(selected.checkpoint.languageEmbeddings.slice(0,2),baseline.languageEmbeddings.slice(0,2));
 assert.deepEqual(selected.checkpoint.languageEmbeddings.slice(2,4),baseline.languageEmbeddings.slice(2,4));
 assert.deepEqual(selected.checkpoint.languageEmbeddings.slice(4,6),candidate.languageEmbeddings.slice(4,6));
 for(const key of ["embeddings","positionEmbeddings","outputWeights","outputBias"]){
  assert.deepEqual(selected.checkpoint[key],baseline[key]);
 }
});


test("adapter selection requires meaningful internal gains on both metrics, not merely absence of regression",()=>{
 const baseline={
  schema:"runtime30-position-gated-char-context-v5",embeddingSize:2,contextWindowSize:8,
  languageTags:["en","es","fr"],vocabulary:["a","b"],
  languageEmbeddings:[0.1,0.2,0.3,0.4,0.5,0.6],
  embeddings:[1,2,3,4],positionEmbeddings:[5,6],outputWeights:[7,8,9,10],outputBias:[11,12]
 };
 const candidate={...baseline,languageEmbeddings:[0.9,0.8,0.7,0.6,0.8,0.7]};
 const before=[
  {languageTag:"en",meanNegativeLogLikelihood:2,nextCodePointTop1Accuracy:0.2},
  {languageTag:"es",meanNegativeLogLikelihood:3,nextCodePointTop1Accuracy:0.3},
  {languageTag:"fr",meanNegativeLogLikelihood:4,nextCodePointTop1Accuracy:0.4}
 ];
 const after=[
  {languageTag:"en",meanNegativeLogLikelihood:1.98,nextCodePointTop1Accuracy:0.201},
  {languageTag:"es",meanNegativeLogLikelihood:2.98,nextCodePointTop1Accuracy:0.31},
  {languageTag:"fr",meanNegativeLogLikelihood:3.98,nextCodePointTop1Accuracy:0.402}
 ];
 const selectionPolicy={minimumNllImprovement:0.01,minimumTop1Improvement:0.002};
 const selected=selectRuntime30NeuralAdaptersWithoutHoldoutRegression(
  candidate,baseline,["fr","en","es"],before,after,selectionPolicy
 );
 assert.deepEqual(selected.updatedLanguageTags,["en","es","fr"],
  "language selection metadata must be sorted deterministically regardless of input order");
 assert.deepEqual(selected.selectionMetrics.map(row=>row.languageTag),["en","es","fr"],
  "selection metrics must use the same deterministic ordinal order");
 assert.deepEqual(selected.rolledBackLanguageTags,["en"]);
 assert.deepEqual(selected.retainedLanguageTags,["es","fr"]);
 assert.deepEqual(selected.unchangedLanguageTags,[]);
 assert.deepEqual(selected.selectionPolicy,selectionPolicy);
 assert.deepEqual(selected.selectionMetrics.map(row=>row.languageTag),["en","es","fr"]);
 const enMetrics=selected.selectionMetrics.find(row=>row.languageTag==="en");
 const esMetrics=selected.selectionMetrics.find(row=>row.languageTag==="es");
 const frMetrics=selected.selectionMetrics.find(row=>row.languageTag==="fr");
 assert.equal(enMetrics.decision,"rolled-back");
 assert.equal(enMetrics.nllFloorPassed,true);
 assert.equal(enMetrics.top1FloorPassed,false);
 assert.equal(esMetrics.decision,"retained");
 assert.equal(esMetrics.nllFloorPassed,true);
 assert.equal(esMetrics.top1FloorPassed,true);
 assert.equal(frMetrics.decision,"retained");
 assert.ok(Math.abs(frMetrics.top1Improvement-0.002)<1e-12);
 assert.deepEqual(selected.checkpoint.languageEmbeddings.slice(0,2),baseline.languageEmbeddings.slice(0,2),
  "English changes below the Top-1 improvement floor must be rolled back");
 assert.deepEqual(selected.checkpoint.languageEmbeddings.slice(2,4),candidate.languageEmbeddings.slice(2,4));
 assert.deepEqual(selected.checkpoint.languageEmbeddings.slice(4,6),candidate.languageEmbeddings.slice(4,6));
 assert.throws(()=>selectRuntime30NeuralAdaptersWithoutHoldoutRegression(
  candidate,baseline,["en","es","fr"],before,after,{minimumNllImprovement:-0.1,minimumTop1Improvement:0.002}
 ),{code:"NEURAL_ADAPTER_QUALITY_SELECTION_INVALID"});
});

test("adapter calibration holdout uses only new-source internal blocks for updated languages",()=>{
 const documents=[
  {sourceId:"old-en",languageTag:"en",text:"previously trained english work"},
  {sourceId:"new-en",languageTag:"en",text:"new english work holdout"},
  {sourceId:"old-es",languageTag:"es",text:"previously trained spanish work"},
  {sourceId:"new-es",languageTag:"es",text:"new spanish work holdout"}
 ];
 const selected=selectRuntime30AdapterCalibrationHoldoutDocuments(documents,new Set(["old-en","old-es"]),["en"]);
 assert.deepEqual(selected,[documents[1]]);
 assert.ok(selected.every(document=>!new Set(["old-en","old-es"]).has(document.sourceId)));
 assert.throws(()=>selectRuntime30AdapterCalibrationHoldoutDocuments(
  documents,new Set(["old-en","new-en","old-es","new-es"]),["en"]
 ),{code:"NEURAL_ADAPTER_HOLDOUT_NEW_SOURCE_MISSING"});
 assert.throws(()=>selectRuntime30AdapterCalibrationHoldoutDocuments(
  documents,new Set(["old-en"]),["en","fr"]
 ),{code:"NEURAL_ADAPTER_HOLDOUT_NEW_SOURCE_MISSING"});
});

test("adapter selection applies conservative improvement margins and requires two independent training works per language",()=>{
 const baseline={
  schema:"runtime30-position-gated-char-context-v5",embeddingSize:2,contextWindowSize:8,
  languageTags:["en","es","fr"],vocabulary:["a","b"],
  languageEmbeddings:[0.1,0.2,0.3,0.4,0.5,0.6],
  embeddings:[1,2,3,4],positionEmbeddings:[5,6],outputWeights:[7,8,9,10],outputBias:[11,12]
 };
 const candidate={...baseline,languageEmbeddings:[0.9,0.8,0.7,0.6,0.8,0.7]};
 const before=[
  {languageTag:"en",meanNegativeLogLikelihood:2,nextCodePointTop1Accuracy:0.2},
  {languageTag:"es",meanNegativeLogLikelihood:3,nextCodePointTop1Accuracy:0.3},
  {languageTag:"fr",meanNegativeLogLikelihood:4,nextCodePointTop1Accuracy:0.4}
 ];
 const after=[
  {languageTag:"en",meanNegativeLogLikelihood:1.94,nextCodePointTop1Accuracy:0.212},
  {languageTag:"es",meanNegativeLogLikelihood:2.93,nextCodePointTop1Accuracy:0.312},
  {languageTag:"fr",meanNegativeLogLikelihood:3.96,nextCodePointTop1Accuracy:0.415}
 ];
 const selected=selectRuntime30NeuralAdaptersWithoutHoldoutRegression(
  candidate,baseline,["en","es","fr"],before,after,
  {minimumNllImprovement:0.05,minimumTop1Improvement:0.01,minimumTrainingSourceCount:2},
  [{languageTag:"en",sourceCount:2},{languageTag:"es",sourceCount:1},{languageTag:"fr",sourceCount:3}]
 );
 assert.deepEqual(selected.retainedLanguageTags,["en"]);
 assert.deepEqual(selected.rolledBackLanguageTags,["es","fr"]);
 assert.deepEqual(selected.insufficientSourceDiversityTags,["es"]);
 assert.deepEqual(selected.checkpoint.languageEmbeddings.slice(0,2),candidate.languageEmbeddings.slice(0,2));
 assert.deepEqual(selected.checkpoint.languageEmbeddings.slice(2,4),baseline.languageEmbeddings.slice(2,4));
 assert.deepEqual(selected.checkpoint.languageEmbeddings.slice(4,6),baseline.languageEmbeddings.slice(4,6));
 const es=selected.selectionMetrics.find(row=>row.languageTag==="es");
 const fr=selected.selectionMetrics.find(row=>row.languageTag==="fr");
 assert.equal(es.decision,"rolled-back-insufficient-source-diversity");
 assert.equal(es.trainingSourceCount,1);
 assert.equal(fr.decision,"rolled-back");
 assert.equal(fr.nllFloorPassed,false);
 assert.equal(fr.top1FloorPassed,true);
 assert.deepEqual(selected.selectionPolicy,{minimumNllImprovement:0.05,minimumTop1Improvement:0.01,minimumTrainingSourceCount:2});
 assert.throws(()=>selectRuntime30NeuralAdaptersWithoutHoldoutRegression(
  candidate,baseline,["en","es","fr"],before,after,
  {minimumNllImprovement:0.05,minimumTop1Improvement:0.01,minimumTrainingSourceCount:2}
 ),{code:"NEURAL_ADAPTER_QUALITY_SELECTION_INVALID"});
});

test("neural adapter selection uses leave-one-source-work-out folds and rejects per-work regression",()=>{
 const baseline={schema:"runtime30-position-gated-char-context-v5",embeddingSize:2,contextWindowSize:8,
  languageTags:["en","es","fr"],vocabulary:["a","b"],languageEmbeddings:[0.1,0.2,0.3,0.4,0.5,0.6],
  embeddings:[1,2],positionEmbeddings:[3,4],outputWeights:[5,6,7,8],outputBias:[9,10]};
 const candidate={...baseline,languageEmbeddings:[0.1,0.2,0.9,0.8,0.5,0.6]};
 const folds=[
  {languageTag:"es",sourceId:"work-a",baselineNll:3.2,candidateNll:3.0,baselineTop1:0.20,candidateTop1:0.21,trainingSourceCount:2},
  {languageTag:"es",sourceId:"work-b",baselineNll:3.4,candidateNll:3.2,baselineTop1:0.18,candidateTop1:0.19,trainingSourceCount:2},
  {languageTag:"es",sourceId:"work-c",baselineNll:3.1,candidateNll:3.0,baselineTop1:0.19,candidateTop1:0.20,trainingSourceCount:2}
 ];
 const policy={minimumNllImprovement:0.05,minimumTop1Improvement:0,minimumTrainingSourceCount:2};
 const accepted=selectRuntime30NeuralAdaptersUsingCrossWorkHoldout(candidate,baseline,["es"],folds,policy);
 assert.deepEqual(accepted.retainedLanguageTags,["es"]);assert.deepEqual(accepted.rolledBackLanguageTags,[]);
 assert.equal(accepted.selectionScope,"leave-one-source-work-out-cross-validation");
 assert.equal(accepted.independentHoldoutUsedForSelection,false);
 assert.equal(accepted.selectionMetrics[0].sourceHoldoutsCompared,3);
 assert.ok(accepted.selectionMetrics[0].meanNllImprovement>=0.05);
 assert.deepEqual(accepted.checkpoint.languageEmbeddings.slice(0,2),baseline.languageEmbeddings.slice(0,2));
 assert.deepEqual(accepted.checkpoint.languageEmbeddings.slice(4,6),baseline.languageEmbeddings.slice(4,6));
 const regressed=selectRuntime30NeuralAdaptersUsingCrossWorkHoldout(candidate,baseline,["es"],[
  ...folds.slice(0,2),{...folds[2],candidateNll:3.25,candidateTop1:0.17}],policy);
 assert.deepEqual(regressed.rolledBackLanguageTags,["es"]);
 assert.deepEqual(regressed.checkpoint.languageEmbeddings.slice(2,4),baseline.languageEmbeddings.slice(2,4));
 assert.equal(regressed.selectionMetrics[0].noPerWorkRegression,false);
 const insufficient=selectRuntime30NeuralAdaptersUsingCrossWorkHoldout(candidate,baseline,["es"],folds.slice(0,2),policy);
 assert.deepEqual(insufficient.rolledBackLanguageTags,["es"]);
 assert.deepEqual(insufficient.insufficientSourceDiversityTags,["es"]);
});

test("incremental adapter selection accepts sparse holdout metrics only for updated languages",()=>{
 const baseline={
  schema:"runtime30-position-gated-char-context-v5",embeddingSize:2,contextWindowSize:8,
  languageTags:["en","es"],vocabulary:["a"],
  languageEmbeddings:[0.1,0.2,0.3,0.4],
  embeddings:[1,2],positionEmbeddings:[3,4],outputWeights:[5,6],outputBias:[7]
 };
 const candidate={...baseline,languageEmbeddings:[0.2,0.3,0.3,0.4]};
 const before=[{languageTag:"en",meanNegativeLogLikelihood:1,nextCodePointTop1Accuracy:0.5}];
 const after=[{languageTag:"en",meanNegativeLogLikelihood:0.8,nextCodePointTop1Accuracy:0.6}];
 const selected=selectRuntime30NeuralAdaptersWithoutHoldoutRegression(candidate,baseline,["en"],before,after);
 assert.deepEqual(selected.retainedLanguageTags,["en"]);
 assert.deepEqual(selected.rolledBackLanguageTags,[]);
 assert.deepEqual(selected.checkpoint.languageEmbeddings.slice(2),baseline.languageEmbeddings.slice(2),
  "languages without new-source updates remain byte-for-byte unchanged");
 assert.throws(()=>selectRuntime30NeuralAdaptersWithoutHoldoutRegression(candidate,baseline,["en"],[],after),
  {code:"NEURAL_ADAPTER_QUALITY_SELECTION_INVALID"});
});

test("incremental neural adapter selection rejects incomplete metrics, shared-weight movement and changes to untouched adapters",()=>{
 const baseline={
  schema:"runtime30-position-gated-char-context-v5",embeddingSize:2,contextWindowSize:8,
  languageTags:["en","es"],vocabulary:["a"],languageEmbeddings:[0.1,0.2,0.3,0.4],
  embeddings:[1,2],positionEmbeddings:[3,4],outputWeights:[5,6],outputBias:[7]
 };
 const candidate={...baseline,languageEmbeddings:[0.2,0.3,0.4,0.5]};
 const rows=["en","es"].map(languageTag=>({languageTag,meanNegativeLogLikelihood:1,nextCodePointTop1Accuracy:0.5}));
 assert.throws(()=>selectRuntime30NeuralAdaptersWithoutHoldoutRegression(candidate,baseline,["en"],rows,rows.slice(0,1)),{code:"NEURAL_ADAPTER_QUALITY_SELECTION_INVALID"});
 assert.throws(()=>selectRuntime30NeuralAdaptersWithoutHoldoutRegression({...candidate,outputBias:[7,8]},baseline,["en"],rows,rows),{code:"NEURAL_ADAPTER_QUALITY_SELECTION_INVALID"});
 assert.throws(()=>selectRuntime30NeuralAdaptersWithoutHoldoutRegression({...candidate,languageEmbeddings:[0.2,0.3,0.8,0.9]},baseline,["en"],rows,rows),{code:"NEURAL_ADAPTER_QUALITY_SELECTION_INVALID"});
});

test("statistical cross-work selection rejects a single source family before fitting",()=>{
 const selection=selectRuntime30StatisticalCrossWorkUpdateWithoutHoldoutRegression({
  languageBase:"es",sourceIds:["work-a","work-b","work-c"],
  sourceFamilyKeys:["project-gutenberg","project-gutenberg","project-gutenberg"],minimumSourceFamilies:2,
  baselineProfile:{id:"baseline"},
  buildCandidateProfile:()=>{throw new Error("single-family candidates must not be fitted");},
  evaluateHoldout:()=>{throw new Error("single-family candidates must not be evaluated");}
 });
 assert.equal(selection.accepted,false);assert.equal(selection.reason,"insufficient-cross-source-family-diversity");
 assert.equal(selection.sourceFamilyCount,1);assert.equal(selection.minimumSourceFamilies,2);
});

test("all nine Commons scan families qualify as complete works in single-family statistical diversity checks",()=>{
 const sourceTypes=[
  "commons-public-domain-scan",
  "commons-hindi-public-domain-scan",
  "commons-urdu-public-domain-scan",
  "commons-vietnamese-public-domain-scan",
  "commons-tamil-public-domain-scan",
  "commons-arabic-public-domain-scan",
  "commons-thai-public-domain-scan",
  "commons-ukrainian-public-domain-scan",
  "commons-farsi-public-domain-scan"
 ];
 const sources=sourceTypes.map(sourceType=>registry.sources.find(source=>source.sourceType===sourceType));
 assert.ok(sources.every(Boolean));
 const sourceIds=sources.map(source=>source.sourceId+"@commons-family-test");
 const policy=resolveRuntime30StatisticalSourceDiversityPolicy({
  sourceIds,
  sourceFamilyKeys:sources.map(()=>"wikimedia-commons"),
  sourceMetadata:sources
 });
 assert.equal(policy.accepted,true);
 assert.equal(policy.sourceFamilyCount,1);
 assert.equal(policy.distinctAuthorCount,9);
 assert.equal(policy.minimumDistinctAuthors,5);
 assert.equal(policy.policy,"single-family-multi-author-whole-work-cross-validation");
});

test("single-family batches qualify only with five independent public-domain works by five named authors",()=>{
 const sourceIds=["work-a@v1","work-b@v1","work-c@v1","work-d@v1","work-e@v1","work-f@v1"];
 const authors=["Author Alpha","Author Beta","Author Gamma","Author Delta","Author Epsilon","Author Beta"];
 const sourceMetadata=sourceIds.map((sourceVersionId,index)=>({
  sourceId:sourceVersionId.split("@",1)[0],
  sourceType:"project-gutenberg",
  author:authors[index],
  workLicense:"Public domain in the USA",
  rightsProofUrl:"https://www.gutenberg.org/ebooks/"+(1000+index)
 }));
 const sourceFamilyKeys=sourceIds.map(()=>"project-gutenberg");
 const policy=resolveRuntime30StatisticalSourceDiversityPolicy({sourceIds,sourceFamilyKeys,sourceMetadata});
 assert.equal(policy.accepted,true);
 assert.equal(policy.policy,"single-family-multi-author-whole-work-cross-validation");
 assert.equal(policy.sourceFamilyCount,1);
 assert.equal(policy.distinctAuthorCount,5);
 assert.equal(policy.minimumDistinctAuthors,5);
 assert.equal(policy.minimumTrainingSources,4);
});

test("single-family fallback rejects too few works, repeated authors, anonymous works and non-public-domain material",()=>{
 const sourceIds=["work-a@v1","work-b@v1","work-c@v1","work-d@v1","work-e@v1","work-f@v1"];
 const sourceFamilyKeys=sourceIds.map(()=>"project-gutenberg");
 const base=sourceIds.map((sourceVersionId,index)=>({
  sourceId:sourceVersionId.split("@",1)[0],
  sourceType:"project-gutenberg",
  author:["Author A","Author B","Author C","Author D","Author E","Author B"][index],
  workLicense:"Public domain in the USA",
  rightsProofUrl:"https://www.gutenberg.org/ebooks/"+(2000+index)
 }));
 const repeatedAuthors=base.map(source=>({...source,author:"Author A"}));
 const anonymous=base.map((source,index)=>index===5?{...source,author:"Anonymous"}:source);
 const restricted=base.map((source,index)=>index===5?{...source,workLicense:"CC-BY-SA-4.0"}:source);
 const tooFew=sourceIds.slice(0,4);
 for(const result of [
  resolveRuntime30StatisticalSourceDiversityPolicy({sourceIds:tooFew,sourceFamilyKeys:sourceFamilyKeys.slice(0,4),sourceMetadata:base.slice(0,4)}),
  resolveRuntime30StatisticalSourceDiversityPolicy({sourceIds,sourceFamilyKeys,sourceMetadata:repeatedAuthors}),
  resolveRuntime30StatisticalSourceDiversityPolicy({sourceIds,sourceFamilyKeys,sourceMetadata:anonymous}),
  resolveRuntime30StatisticalSourceDiversityPolicy({sourceIds,sourceFamilyKeys,sourceMetadata:restricted})
 ]){
  assert.equal(result.accepted,false);
  assert.equal(result.minimumSourceFamilies,2);
 }
});

test("single-family multi-author fallback still cross-validates every work and requires four other training works",()=>{
 const sourceIds=["work-a@v1","work-b@v1","work-c@v1","work-d@v1","work-e@v1","work-f@v1"];
 const sourceFamilyKeys=sourceIds.map(()=>"project-gutenberg");
 const authors=["Author Alpha","Author Beta","Author Gamma","Author Delta","Author Epsilon","Author Beta"];
 const sourceMetadata=sourceIds.map((sourceVersionId,index)=>({
  sourceId:sourceVersionId.split("@",1)[0],sourceType:"project-gutenberg",author:authors[index],
  workLicense:"Public domain in the USA",rightsProofUrl:"https://www.gutenberg.org/ebooks/"+(3000+index)
 }));
 const policy=resolveRuntime30StatisticalSourceDiversityPolicy({sourceIds,sourceFamilyKeys,sourceMetadata});
 const foldSizes=[];
 const selection=selectRuntime30StatisticalCrossWorkUpdateWithoutHoldoutRegression({
  languageBase:"es",sourceIds,sourceFamilyKeys,
  minimumSourceFamilies:policy.sourceFamilyCount,
  minimumTrainingSources:policy.minimumTrainingSources,
  baselineProfile:{kind:"baseline"},
  buildCandidateProfile:(trainingIds,heldOutSourceId)=>{
   assert.equal(trainingIds.includes(heldOutSourceId),false);
   foldSizes.push(trainingIds.length);
   return {kind:"candidate"};
  },
  evaluateHoldout:(profile,sourceId)=>[{
   languageBase:"es",sourceId,correctTop1:true,correctTop3:true,
   top1ScoreMargin:profile.kind==="candidate"?0.31:0.30,
   expectedLanguageScore:profile.kind==="candidate"?-4.9:-5.0,
   expectedLanguageScoreGap:profile.kind==="candidate"?0.21:0.20
  }]
 });
 assert.equal(selection.accepted,true);
 assert.equal(selection.sourceHoldoutsCompared,6);
 assert.equal(selection.regressions.length,0);
 assert.deepEqual(foldSizes,[5,5,5,5,5,5]);
});

test("single-family multi-author fallback rejects even one work-level metric regression",()=>{
 const sourceIds=["work-a@v1","work-b@v1","work-c@v1","work-d@v1","work-e@v1","work-f@v1"];
 const sourceFamilyKeys=sourceIds.map(()=>"project-gutenberg");
 const authors=["Author Alpha","Author Beta","Author Gamma","Author Delta","Author Epsilon","Author Beta"];
 const sourceMetadata=sourceIds.map((sourceVersionId,index)=>({
  sourceId:sourceVersionId.split("@",1)[0],sourceType:"project-gutenberg",author:authors[index],
  workLicense:"Public domain in the USA",rightsProofUrl:"https://www.gutenberg.org/ebooks/"+(4000+index)
 }));
 const policy=resolveRuntime30StatisticalSourceDiversityPolicy({sourceIds,sourceFamilyKeys,sourceMetadata});
 const selection=selectRuntime30StatisticalCrossWorkUpdateWithoutHoldoutRegression({
  languageBase:"es",sourceIds,sourceFamilyKeys,
  minimumSourceFamilies:policy.sourceFamilyCount,
  minimumTrainingSources:policy.minimumTrainingSources,
  baselineProfile:{kind:"baseline"},
  buildCandidateProfile:()=>({kind:"candidate"}),
  evaluateHoldout:(profile,sourceId)=>[{
   languageBase:"es",sourceId,correctTop1:true,correctTop3:true,
   top1ScoreMargin:profile.kind==="candidate"&&sourceId==="work-f@v1"?0.29:0.31,
   expectedLanguageScore:profile.kind==="candidate"?-4.9:-5.0,
   expectedLanguageScoreGap:profile.kind==="candidate"?0.21:0.20
  }]
 });
 assert.equal(selection.accepted,false);
 assert.equal(selection.reason,"internal-holdout-regression");
 assert.ok(selection.regressions.some(row=>row.sourceId==="work-f@v1"));
});


test("pre/post holdout comparison reports balanced per-language improvements and regressions",()=>{
 const before=[
  {languageBase:"en",correctTop1:true,meanNegativeLogLikelihood:1.2},
  {languageBase:"es",correctTop1:false,meanNegativeLogLikelihood:0.9},
  {languageBase:"zh",correctTop1:true,meanNegativeLogLikelihood:1.4}
 ];
 const after=[
  {languageBase:"en",correctTop1:true,meanNegativeLogLikelihood:1.0},
  {languageBase:"es",correctTop1:true,meanNegativeLogLikelihood:1.1},
  {languageBase:"zh",correctTop1:false,meanNegativeLogLikelihood:1.4}
 ];
 const accuracy=compareRuntime30PerLanguageMetrics(before,after,"correctTop1","higher");
 assert.equal(accuracy.languagesCompared,3);
 assert.equal(accuracy.meanBefore,2/3);
 assert.equal(accuracy.meanAfter,2/3);
 assert.equal(accuracy.improvedLanguages,1);
 assert.equal(accuracy.degradedLanguages,1);
 assert.equal(accuracy.unchangedLanguages,1);
 assert.equal(accuracy.perLanguage.find(row=>row.languageTag==="es")?.trend,"improved");
 const loss=compareRuntime30PerLanguageMetrics(before,after,"meanNegativeLogLikelihood","lower");
 assert.equal(loss.improvedLanguages,1);
 assert.equal(loss.degradedLanguages,1);
 assert.equal(loss.unchangedLanguages,1);
 assert.ok(loss.meanDelta!==null&&Math.abs(loss.meanDelta)<1e-12);
});
test("pre/post holdout comparison rejects duplicate, missing and invalid metric rows",()=>{
 assert.throws(()=>compareRuntime30PerLanguageMetrics(
  [{languageTag:"en",score:1},{languageTag:"en",score:2}],
  [{languageTag:"en",score:3}],"score"
 ),/duplicate|missing|non-numeric/);
 assert.throws(()=>compareRuntime30PerLanguageMetrics(
  [{languageTag:"en",score:"bad"}],[{languageTag:"en",score:1}],"score"
 ),/duplicate|missing|non-numeric/);
 assert.throws(()=>compareRuntime30PerLanguageMetrics([],[],"score","sideways"),/valid direction/);
});

const { selectRuntime30StatisticalLanguageUpdateWithoutHoldoutRegression } =
  await import("../scripts/runtime30-statistical-adapter-selection.mjs");

test("statistical incremental update selection retains only internal-holdout improvements without regressions", () => {
  const baseline = { perLanguage: [
    { languageBase: "es", correctTop1: true, correctTop3: true, top1ScoreMargin: 0.4,
      expectedLanguageScore: -5, expectedLanguageScoreGap: 0.3 },
    { languageBase: "pt", correctTop1: true, correctTop3: true, top1ScoreMargin: 0.2,
      expectedLanguageScore: -4, expectedLanguageScoreGap: 0.1 },
  ] };
  const candidate = { perLanguage: [
    { languageBase: "es", correctTop1: true, correctTop3: true, top1ScoreMargin: 0.42,
      expectedLanguageScore: -4.9, expectedLanguageScoreGap: 0.32 },
    { languageBase: "pt", correctTop1: true, correctTop3: true, top1ScoreMargin: 0.2,
      expectedLanguageScore: -4, expectedLanguageScoreGap: 0.1 },
  ] };
  const selected = selectRuntime30StatisticalLanguageUpdateWithoutHoldoutRegression(baseline, candidate);
  assert.equal(selected.accepted, true);
  assert.equal(selected.reason, "internal-holdout-improved-without-regression");
  assert.equal(selected.regressions.length, 0);
  assert.ok(selected.improvedMetrics > 0);
});

test("statistical incremental update selection rejects score regressions even when Top-1 is unchanged", () => {
  const baseline = { perLanguage: [
    { languageBase: "es", correctTop1: true, correctTop3: true, top1ScoreMargin: 0.4,
      expectedLanguageScore: -5, expectedLanguageScoreGap: 0.3 },
    { languageBase: "pt", correctTop1: true, correctTop3: true, top1ScoreMargin: 0.2,
      expectedLanguageScore: -4, expectedLanguageScoreGap: 0.1 },
  ] };
  const candidate = { perLanguage: [
    { languageBase: "es", correctTop1: true, correctTop3: true, top1ScoreMargin: 0.35,
      expectedLanguageScore: -5.1, expectedLanguageScoreGap: 0.25 },
    { languageBase: "pt", correctTop1: true, correctTop3: true, top1ScoreMargin: 0.2,
      expectedLanguageScore: -4, expectedLanguageScoreGap: 0.1 },
  ] };
  const selected = selectRuntime30StatisticalLanguageUpdateWithoutHoldoutRegression(baseline, candidate);
  assert.equal(selected.accepted, false);
  assert.equal(selected.reason, "internal-holdout-regression");
  assert.ok(selected.regressions.length >= 1);
});

test("statistical incremental update selection rejects a flat candidate instead of counting parameter changes as learning", () => {
  const rows = [{ languageBase: "en", correctTop1: true, correctTop3: true,
    top1ScoreMargin: 0.2, expectedLanguageScore: -4, expectedLanguageScoreGap: 0.1 }];
  const selected = selectRuntime30StatisticalLanguageUpdateWithoutHoldoutRegression(
    { perLanguage: rows }, { perLanguage: rows.map(row => ({ ...row })) });
  assert.equal(selected.accepted, false);
  assert.equal(selected.reason, "no-measurable-internal-holdout-improvement");
});

test("statistical incremental selection rejects a work-level regression hidden by another work's improvement", () => {
  const base = {
    languageBase: "es",
    correctTop1: true,
    correctTop3: true,
    top1ScoreMargin: 0.4,
    expectedLanguageScore: -5,
    expectedLanguageScoreGap: 0.3
  };
  const baseline = { perLanguage: [
    { ...base, sourceId: "es-work-a" },
    { ...base, sourceId: "es-work-b" }
  ] };
  const candidate = { perLanguage: [
    { ...base, sourceId: "es-work-a", top1ScoreMargin: 0.45, expectedLanguageScore: -4.9, expectedLanguageScoreGap: 0.35 },
    { ...base, sourceId: "es-work-b", top1ScoreMargin: 0.3, expectedLanguageScore: -5.1, expectedLanguageScoreGap: 0.2 }
  ] };
  const selected = selectRuntime30StatisticalLanguageUpdateWithoutHoldoutRegression(baseline, candidate);
  assert.equal(selected.accepted, false);
  assert.equal(selected.languagesCompared, 1);
  assert.equal(selected.sourceHoldoutsCompared, 2);
  assert.equal(selected.reason, "internal-holdout-regression");
  assert.ok(selected.regressions.some(row => row.languageBase === "es" && row.sourceId === "es-work-b"));
});

test("statistical incremental selection rejects duplicate work-level holdout identifiers", () => {
  const row = { languageBase: "es", sourceId: "es-work-a", correctTop1: true, correctTop3: true,
    top1ScoreMargin: 0.2, expectedLanguageScore: -4, expectedLanguageScoreGap: 0.1 };
  assert.throws(
    () => selectRuntime30StatisticalLanguageUpdateWithoutHoldoutRegression(
      { perLanguage: [row, { ...row }] }, { perLanguage: [row, { ...row }] }),
    { code: "STATISTICAL_ADAPTER_SELECTION_INVALID" });
});

test("statistical incremental update selection rejects mismatched or malformed holdout comparisons", () => {
  const row = { languageBase: "en", correctTop1: true, correctTop3: true,
    top1ScoreMargin: 0.2, expectedLanguageScore: -4, expectedLanguageScoreGap: 0.1 };
  assert.throws(
    () => selectRuntime30StatisticalLanguageUpdateWithoutHoldoutRegression(
      { perLanguage: [row] }, { perLanguage: [{ ...row, languageBase: "es" }] }),
    { code: "STATISTICAL_ADAPTER_SELECTION_INVALID" });
  assert.throws(
    () => selectRuntime30StatisticalLanguageUpdateWithoutHoldoutRegression(
      { perLanguage: [row] }, { perLanguage: [{ ...row, expectedLanguageScore: NaN }] }),
    { code: "STATISTICAL_ADAPTER_SELECTION_INVALID" });
});


test("statistical incremental selection uses leave-one-work-out folds with no same-work training leakage", () => {
  const sourceIds = ["work-es-a", "work-es-b", "work-es-c"];
  const fittedFolds = [];
  const baselineProfile = { baseline: true };
  const metricRow = (sourceId, delta = 0) => ({
    languageBase: "es",
    sourceId,
    correctTop1: true,
    correctTop3: true,
    top1ScoreMargin: 0.2 + delta,
    expectedLanguageScore: -4 + delta,
    expectedLanguageScoreGap: 0.1 + delta,
  });
  const selection = selectRuntime30StatisticalCrossWorkUpdateWithoutHoldoutRegression({
    languageBase: "es",
    sourceIds,
    baselineProfile,
    minimumTrainingSources: 1,
    buildCandidateProfile(trainingSourceIds, heldOutSourceId) {
      assert.equal(trainingSourceIds.includes(heldOutSourceId), false);
      fittedFolds.push({ heldOutSourceId, trainingSourceIds: [...trainingSourceIds] });
      return { trainingSourceIds };
    },
    evaluateHoldout(profile, sourceId) {
      return [metricRow(sourceId, profile.baseline ? 0 : 0.02)];
    },
  });
  assert.equal(selection.accepted, true);
  assert.equal(selection.sourceHoldoutsCompared, 3);
  assert.equal(selection.selectionScope, "leave-one-source-work-out-cross-validation");
  assert.deepEqual(fittedFolds.map(fold => fold.heldOutSourceId), [...sourceIds].sort());
  for (const fold of fittedFolds) {
    assert.equal(fold.trainingSourceIds.length, 2);
    assert.equal(fold.trainingSourceIds.includes(fold.heldOutSourceId), false);
  }
});

test("statistical cross-work selection rejects any held-out-work regression", () => {
  const sourceIds = ["work-es-a", "work-es-b", "work-es-c"];
  const baselineProfile = { baseline: true };
  const metricRow = (sourceId, delta = 0) => ({
    languageBase: "es",
    sourceId,
    correctTop1: true,
    correctTop3: true,
    top1ScoreMargin: 0.2 + delta,
    expectedLanguageScore: -4 + delta,
    expectedLanguageScoreGap: 0.1 + delta,
  });
  const selection = selectRuntime30StatisticalCrossWorkUpdateWithoutHoldoutRegression({
    languageBase: "es",
    sourceIds,
    baselineProfile,
    minimumTrainingSources: 1,
    buildCandidateProfile: trainingSourceIds => ({ trainingSourceIds }),
    evaluateHoldout(profile, sourceId) {
      if (profile.baseline) return [metricRow(sourceId)];
      return [metricRow(sourceId, sourceId === "work-es-c" ? -0.02 : 0.02)];
    },
  });
  assert.equal(selection.accepted, false);
  assert.equal(selection.reason, "internal-holdout-regression");
  assert.ok(selection.regressions.length > 0);
});

test("statistical cross-work selection refuses a single-work update", () => {
  let buildCount = 0;
  const selection = selectRuntime30StatisticalCrossWorkUpdateWithoutHoldoutRegression({
    languageBase: "es",
    sourceIds: ["work-es-only"],
    baselineProfile: { baseline: true },
    buildCandidateProfile() {
      buildCount += 1;
      return {};
    },
    evaluateHoldout() {
      return [];
    },
  });
  assert.equal(selection.accepted, false);
  assert.equal(selection.reason, "insufficient-cross-work-training-source-diversity");
  assert.equal(buildCount, 0);
});


test("Thai Old Books works preserve title-level source identity and qualify only with distinct acquired authors",()=>{
 assert.equal(RUNTIME30_THAI_OLDBOOK_WORKS.length,75);
 const works=RUNTIME30_THAI_OLDBOOK_WORKS.slice(0,6);
 const sources=works.map((work,index)=>({
  ...work,author:"Thai author "+(index+1),
  sourceRepo:"pythainlp/thai-oldbooks",
  workLicense:"Public domain in Thailand",
  rightsProofUrl:"https://www.wipo.int/wipolex/en/legislation/details/3801",
  licenseProofUrl:"https://huggingface.co/datasets/pythainlp/thai-oldbooks"
 }));
 assert.equal(resolveRuntime30TrainingSourceFamilyKey(sources[0]),"pythainlp-thai-oldbooks-vajirayana");
 const ids=sources.map(source=>source.sourceId+"@"+String(source.sourceId.length));
 const family=resolveRuntime30TrainingSourceFamilyKey(sources[0]);
 const policy=resolveRuntime30StatisticalSourceDiversityPolicy({
  sourceIds:ids,sourceFamilyKeys:sources.map(()=>family),sourceMetadata:sources
 });
 assert.equal(policy.accepted,true);
 assert.equal(policy.policy,"single-family-multi-author-whole-work-cross-validation");
 assert.equal(policy.minimumTrainingSources,4);
 assert.equal(policy.distinctAuthorCount,6);
 const repeated=sources.map(source=>({...source,author:"One author"}));
 const rejected=resolveRuntime30StatisticalSourceDiversityPolicy({
  sourceIds:ids,sourceFamilyKeys:sources.map(()=>family),sourceMetadata:repeated
 });
 assert.equal(rejected.accepted,false);
 assert.equal(rejected.reason,"insufficient-single-family-author-and-work-diversity");
});

test("bootstrap statistical selection rebuilds both sides without the held-out work", () => {
  const sourceIds=["work-es-a@v1","work-es-b@v1","work-es-c@v1","work-es-d@v1"];
  const sourceMetadata=sourceIds.map((id,index)=>({
    sourceId:id.split("@")[0],
    sourceType:index%2===0?"project-gutenberg":"cc0-repository-file",
    author:"Author "+index,
    workLicense:"Public domain in the United States",
    rightsProofUrl:"https://example.invalid/rights"
  }));
  const sourceFamilyKeys=sourceIds.map((_,index)=>index%2===0?"gutenberg":"commons");
  const holdoutSourceIds=[sourceIds[0],sourceIds[1]];
  const foldRuns=[];
  const row=(sourceId,delta)=>({
    languageBase:"es",sourceId,correctTop1:true,correctTop3:true,
    top1ScoreMargin:0.2+delta,expectedLanguageScore:-4+delta,
    expectedLanguageScoreGap:0.1+delta
  });
  const selection=selectRuntime30StatisticalBootstrapProfileUsingCrossWorkHoldout({
    languageBase:"es",sourceIds,holdoutSourceIds,sourceFamilyKeys,sourceMetadata,
    buildBaselineProfile(trainingIds,heldOut){
      assert.equal(trainingIds.includes(heldOut),false);
      foldRuns.push({kind:"baseline",heldOut,trainingIds:[...trainingIds]});
      return {candidate:false,languages:[{languageBase:"es",sources:[...trainingIds]}]};
    },
    buildCandidateProfile(trainingIds,heldOut){
      assert.equal(trainingIds.includes(heldOut),false);
      foldRuns.push({kind:"candidate",heldOut,trainingIds:[...trainingIds]});
      return {candidate:true,languages:[{languageBase:"es",sources:[...trainingIds]}]};
    },
    evaluateHoldout(profile,sourceId){
      assert.equal(profile.languages[0].sources.includes(sourceId),false,
        "neither side may include the work it is tested on");
      return [row(sourceId,profile.candidate?0.05:0)];
    }
  });
  assert.equal(selection.accepted,true);
  assert.equal(selection.selectionScope,"bootstrap-language-mean-leave-one-source-work-out-training-only");
  assert.equal(selection.independentWholeWorkHoldoutUsedForSelection,false);
  assert.deepEqual(selection.holdoutSourceIds,[...holdoutSourceIds].sort());
  assert.equal(selection.sourceHoldoutsCompared,2);
  assert.equal(foldRuns.length,4);
  for(const fold of foldRuns){
    assert.equal(fold.trainingIds.length,3);
    assert.equal(fold.trainingIds.includes(fold.heldOut),false);
  }
});

test("bootstrap statistical selection accepts offsetting work variation only when language means improve without regression", () => {
  const sourceIds=["work-es-a@v1","work-es-b@v1","work-es-c@v1","work-es-d@v1"];
  const sourceMetadata=sourceIds.map((id,index)=>({
    sourceId:id.split("@")[0],sourceType:"project-gutenberg",author:"Author "+index,
    workLicense:"Public domain in the United States",rightsProofUrl:"https://example.invalid/rights"
  }));
  const metric=(sourceId,delta)=>({
    languageBase:"es",sourceId,correctTop1:true,correctTop3:true,
    top1ScoreMargin:0.2+delta,expectedLanguageScore:-4+delta,
    expectedLanguageScoreGap:0.1+delta
  });
  const selection=selectRuntime30StatisticalBootstrapProfileUsingCrossWorkHoldout({
    languageBase:"es",sourceIds,holdoutSourceIds:[sourceIds[0],sourceIds[1]],
    sourceFamilyKeys:sourceIds.map((_,index)=>index%2===0?"gutenberg":"commons"),sourceMetadata,
    buildBaselineProfile:trainingIds=>({candidate:false,languages:[{languageBase:"es",sources:[...trainingIds]}]}),
    buildCandidateProfile:trainingIds=>({candidate:true,languages:[{languageBase:"es",sources:[...trainingIds]}]}),
    evaluateHoldout(profile,sourceId){
      if(!profile.candidate)return [metric(sourceId,0)];
      return [metric(sourceId,sourceId===sourceIds[0]?0.05:-0.02)];
    }
  });
  assert.equal(selection.accepted,true);
  assert.equal(selection.reason,"language-mean-improved-without-regression");
  assert.equal(selection.regressions.length,0);
  assert.ok(selection.improvements.some(row=>row.metric==="top1ScoreMargin"));
  assert.ok(selection.improvements.some(row=>row.metric==="expectedLanguageScore"));
  assert.equal(selection.sourceHoldoutsCompared,2);
});

test("bootstrap statistical selection refuses a fold profile that contains its held-out work", () => {
  const sourceIds=["work-es-a@v1","work-es-b@v1","work-es-c@v1"];
  const sourceMetadata=sourceIds.map((id,index)=>({
    sourceId:id.split("@")[0],sourceType:"project-gutenberg",author:"Author "+index,
    workLicense:"Public domain in the United States",rightsProofUrl:"https://example.invalid/rights"
  }));
  assert.throws(()=>selectRuntime30StatisticalBootstrapProfileUsingCrossWorkHoldout({
    languageBase:"es",sourceIds,holdoutSourceIds:[sourceIds[0]],
    sourceFamilyKeys:["gutenberg","commons","gutenberg"],sourceMetadata,
    buildBaselineProfile:()=>({languages:[{languageBase:"es",sources:sourceIds}]}),
    buildCandidateProfile:trainingIds=>({languages:[{languageBase:"es",sources:[...trainingIds]}]}),
    evaluateHoldout:()=>[]
  }),{code:"STATISTICAL_BOOTSTRAP_CROSS_WORK_SELECTION_INVALID"});
});

test("neural adapter selection accepts an NLL gain with positive Top-1 gain below the old arbitrary floor", () => {
  const baseline = {
    schema: "runtime30-position-gated-char-context-v5",
    embeddingSize: 1,
    contextWindowSize: 8,
    languageTags: ["es"],
    vocabulary: ["a"],
    languageEmbeddings: [0.1],
    embeddings: [1],
    positionEmbeddings: [1],
    outputWeights: [1],
    outputBias: [1],
  };
  const candidate = { ...baseline, languageEmbeddings: [0.2] };
  const before = [{ languageTag: "es", meanNegativeLogLikelihood: 3.562081995614001,
    nextCodePointTop1Accuracy: 0.17881944444444445 }];
  const after = [{ languageTag: "es", meanNegativeLogLikelihood: 3.4164531837874907,
    nextCodePointTop1Accuracy: 0.18055555555555555 }];
  const sourceCounts = [{ languageTag: "es", sourceCount: 6 }];
  const policy = { minimumNllImprovement: 0.05, minimumTop1Improvement: 0,
    minimumTrainingSourceCount: 2 };
  const accepted = selectRuntime30NeuralAdaptersWithoutHoldoutRegression(
    candidate, baseline, ["es"], before, after, policy, sourceCounts);
  assert.deepEqual(accepted.retainedLanguageTags, ["es"]);
  assert.ok(accepted.selectionMetrics[0].nllImprovement >= 0.05);
  assert.ok(accepted.selectionMetrics[0].top1Improvement > 0);

  const regressed = selectRuntime30NeuralAdaptersWithoutHoldoutRegression(
    candidate, baseline, ["es"], before,
    [{ ...after[0], nextCodePointTop1Accuracy: before[0].nextCodePointTop1Accuracy - 0.001 }],
    policy, sourceCounts);
  assert.deepEqual(regressed.rolledBackLanguageTags, ["es"]);
});


test("novel vocabulary discovery does not destructively rebuild a compatible neural checkpoint",()=>{
 assert.equal(shouldForceRuntime30NeuralRetrain({
  automaticVocabularyExpansionRequired:true
 }),false,"new code points alone must not discard the accepted multilingual weights");
 assert.equal(shouldForceRuntime30NeuralRetrain({
  automaticVocabularyExpansionRequired:true,forceNeuralRetrain:true
 }),true,"an explicit neural rebuild remains effective");
 assert.equal(shouldForceRuntime30NeuralRetrain({
  neuralSchemaRequiresFullRebuild:true
 }),true,"an incompatible checkpoint schema still requires a rebuild");
 assert.equal(shouldForceRuntime30NeuralRetrain({
  forceFullRetrain:true
 }),true,"an explicit full rebuild remains effective");
});

test("novel approved training characters trigger bounded neural vocabulary expansion for weak CJK scripts",()=>{
 const report=inspectRuntime30NovelNeuralVocabulary({
  existingVocabulary:["<unk>","a","b"],
  trainingDocuments:[{
   sourceId:"new-zh-work@v1",languageTag:"zh",
   text:"汉字通用语境学习表现理解能力"
  }],
  maxVocabulary:8192
 });
 assert.equal(report.required,true);
 assert.deepEqual(report.focusLanguageTags,["zh"]);
 assert.ok(report.totalNovelDistinctCodePoints>=8);
 assert.equal(report.reason,"new-training-source-inventory-requires-vocabulary-expansion");
});

test("neural vocabulary expansion counts distinct training code points, not repeated frequency",()=>{
 const report=inspectRuntime30NovelNeuralVocabulary({
  existingVocabulary:["<unk>","a"],
  trainingDocuments:[
   {sourceId:"new-ja-a@v1",languageTag:"ja",text:"漢字漢字漢字"},
   {sourceId:"new-ja-b@v1",languageTag:"ja",text:"漢字漢字漢字"}
  ],
  maxVocabulary:8192
 });
 assert.equal(report.perLanguage.find(row=>row.languageTag==="ja")?.novelDistinctCodePoints,2);
 assert.equal(report.required,false);
});

test("neural vocabulary expansion does not request a rebuild when the bounded vocabulary is full",()=>{
 const report=inspectRuntime30NovelNeuralVocabulary({
  existingVocabulary:["<unk>","a","b","c"],
  trainingDocuments:[{sourceId:"new-ko@v1",languageTag:"ko",text:"한글문자학습표현이해능력"}],
  maxVocabulary:4
 });
 assert.equal(report.required,false);
 assert.equal(report.reason,"vocabulary-capacity-already-full");
 assert.equal(report.remainingVocabularySlots,0);
});

test("neural vocabulary expansion rejects malformed or non-base-language documents",()=>{
 assert.throws(()=>inspectRuntime30NovelNeuralVocabulary({
  existingVocabulary:["<unk>","a"],
  trainingDocuments:[{sourceId:"bad",languageTag:"ja-JP",text:"漢字"}]
 }),{code:"NEURAL_VOCABULARY_EXPANSION_AUDIT_INVALID"});
});


test("neural vocabulary novelty uses exact source versions, not only stable work IDs",()=>{
 const documents=[
  {sourceId:"project-gutenberg-zh-work@old-hash",languageTag:"zh",text:"已训练字符"},
  {sourceId:"project-gutenberg-zh-work@new-hash",languageTag:"zh",text:"新版本增加了汉字"},
  {sourceId:"new-japanese-work@v1",languageTag:"ja",text:"新しい漢字"}
 ];
 const unseen=selectRuntime30UnseenNeuralTrainingDocuments(documents,
  new Set(["project-gutenberg-zh-work@old-hash"]));
 assert.deepEqual(unseen.map(document=>document.sourceId),[
  "project-gutenberg-zh-work@new-hash",
  "new-japanese-work@v1"
 ]);
});

test("neural vocabulary novelty excludes exact checkpoint source versions",()=>{
 const documents=[
  {sourceId:"old-source@same-version",languageTag:"es",text:"material repetido"},
  {sourceId:"new-source@v1",languageTag:"es",text:"material nuevo"}
 ];
 const unseen=selectRuntime30UnseenNeuralTrainingDocuments(documents,
  new Set(["old-source@same-version"]));
 assert.deepEqual(unseen.map(document=>document.sourceId),["new-source@v1"]);
});

test("statistical source rejection does not erase the same source from neural or specialist partitions",()=>{
 const sourceRows=["statistical-only","neural-shared","specialist-shared"].map((sourceId,index)=>({
  sourceId,languageBase:"en",locale:"en",sourceType:"cc0-repository-file",
  sourceVersion:"immutable-"+sourceId,normalizedTextSha256:String(index+1).repeat(64),
  workLicense:"CC0-1.0",jurisdiction:"worldwide"
 }));
 const versions=sourceRows.map(createRuntime30TrainingSourceVersionId);
 const document=sourceId=>({sourceId,languageTag:"en",text:"authorized training fixture"});
 const partition=buildRuntime30EngineSourcePartition({
  sourceRows,
  statisticalDocuments:[document(versions[0])],
  neuralDocuments:[document(versions[0]),document(versions[1])],
  specialistDocuments:[document(versions[0]),document(versions[1]),document(versions[2])],
  independentHoldoutSourceVersions:new Set()
 });
 assert.deepEqual(partition.statisticalSourceVersionIds,[versions[0]]);
 assert.deepEqual(partition.neuralSourceVersionIds,[versions[0],versions[1]].sort());
 assert.deepEqual(partition.specialistSourceVersionIds,[...versions].sort());
 assert.equal(partition.trainingSourceRows.length,3);
 assert.deepEqual(partition.sourceVersionIds,[...versions].sort());
 assert.equal(partition.engineTrainingSourceSetsIdentical,false);
 assert.equal(partition.engineTrainingSourceSetsIndependent,true);
 assert.throws(()=>buildRuntime30EngineSourcePartition({
  sourceRows,
  statisticalDocuments:[document(versions[0])],
  neuralDocuments:[document(versions[0]),document(versions[1])],
  specialistDocuments:[document(versions[0]),document(versions[1]),document(versions[2])],
  independentHoldoutSourceVersions:new Set([versions[2]])
 }),{code:"INDEPENDENT_HOLDOUT_TRAINING_LEAKAGE"});
 assert.throws(()=>buildRuntime30EngineSourcePartition({
  sourceRows:sourceRows.slice(0,2),
  statisticalDocuments:[document(versions[0])],
  neuralDocuments:[document(versions[0]),document(versions[1])],
  specialistDocuments:[document(versions[0]),document(versions[1]),document(versions[2])],
  independentHoldoutSourceVersions:new Set()
 }),{code:"RUNTIME30_ENGINE_SOURCE_PARTITION_MISMATCH"});
});

test("engine partitions reject documents whose language tag does not match their authorized source base",()=>{
 const sourceRows=[{
  sourceId:"authorized-spanish-work",languageBase:"es",locale:"es-MX",
  sourceType:"cc0-repository-file",sourceVersion:"immutable-spanish",
  normalizedTextSha256:"a".repeat(64),workLicense:"CC0-1.0",jurisdiction:"worldwide"
 }];
 const sourceVersion=createRuntime30TrainingSourceVersionId(sourceRows[0]);
 const doc=(languageTag)=>({sourceId:sourceVersion,languageTag,text:"texto de prueba"});
 const valid=buildRuntime30EngineSourcePartition({
  sourceRows,
  statisticalDocuments:[doc("es")],
  neuralDocuments:[doc("es")],
  specialistDocuments:[doc("es")],
  variantNeuralDocuments:[doc("es-MX")],
  variantSpecialistDocuments:[doc("es-MX")],
  independentHoldoutSourceVersions:new Set()
 });
 assert.deepEqual(valid.sourceVersionIds,[sourceVersion]);
 assert.equal(valid.engineTrainingSourceSetsIdentical,true);
 assert.throws(()=>buildRuntime30EngineSourcePartition({
  sourceRows,
  statisticalDocuments:[doc("en")],
  neuralDocuments:[doc("es")],
  specialistDocuments:[doc("es")],
  independentHoldoutSourceVersions:new Set()
 }),{code:"RUNTIME30_ENGINE_SOURCE_LANGUAGE_MISMATCH"});
 assert.throws(()=>buildRuntime30EngineSourcePartition({
  sourceRows,
  statisticalDocuments:[doc("es")],
  neuralDocuments:[doc("es-XX")],
  specialistDocuments:[doc("es")],
  independentHoldoutSourceVersions:new Set()
 }),{code:"RUNTIME30_ENGINE_SOURCE_LANGUAGE_MISMATCH"});
});


test("statistical full-profile selection rolls back only target or competing languages on training-only holdout regressions",()=>{
 const tags=["en","ja","no"];
 const makeProfile=(manifestSha256,recordCount)=>({
  schemaVersion:"test-character-ngram-profile/1",
  modelType:"test-character-ngram",
  normalization:"NFC-test",
  tokenization:"unicode-code-point",
  smoothing:{method:"additive",alpha:0.1},
  ngramOrders:[1,2,3],
  totalRecords:recordCount*tags.length,
  languageCount:tags.length,
  manifestSha256,
  languages:tags.map(languageBase=>({
   languageBase,recordCount,totalCodePoints:recordCount*100,
   sourceLanguageCodes:["eng"],sources:["source-"+languageBase],
   orders:{
    "1":{order:1,totalNgrams:recordCount*100,vocabularySize:10,countsBySha256:{}},
    "2":{order:2,totalNgrams:recordCount*99,vocabularySize:20,countsBySha256:{}},
    "3":{order:3,totalNgrams:recordCount*98,vocabularySize:30,countsBySha256:{}}
   }
  }))
 });
 const baseline=makeProfile("a".repeat(64),3);
 const candidate=makeProfile("b".repeat(64),6);
 const baselineRows=[
  {languageBase:"en",predictedTop1:"en",correctTop1:true,correctTop3:true,top1ScoreMargin:0.3,expectedLanguageScore:-2,expectedLanguageScoreGap:0.5},
  {languageBase:"ja",predictedTop1:"ja",correctTop1:true,correctTop3:true,top1ScoreMargin:0.2,expectedLanguageScore:-3,expectedLanguageScoreGap:0.4},
  {languageBase:"no",predictedTop1:"no",correctTop1:true,correctTop3:true,top1ScoreMargin:0.1,expectedLanguageScore:-4,expectedLanguageScoreGap:0.1}
 ];
 const candidateRows=[
  {...baselineRows[0],top1ScoreMargin:0.4,expectedLanguageScore:-1.9,expectedLanguageScoreGap:0.6},
  {...baselineRows[1],top1ScoreMargin:0.25,expectedLanguageScore:-3.2,expectedLanguageScoreGap:0.35},
  {...baselineRows[2],predictedTop1:"ja",correctTop1:false,correctTop3:true,top1ScoreMargin:0.2,expectedLanguageScore:-4,expectedLanguageScoreGap:0.05}
 ];
 const evaluateProfile=profile=>{
  const ja=profile.languages.find(row=>row.languageBase==="ja");
  if(ja.recordCount===3){
   return {perLanguage:[
    candidateRows[0],
    baselineRows[1],
    baselineRows[2]
   ]};
  }
  return {perLanguage:candidateRows};
 };
 const selected=selectRuntime30StatisticalProfileUsingInternalHoldout({
  candidateProfile:candidate,
  baselineProfile:baseline,
  baselineEvaluation:{perLanguage:baselineRows},
  candidateEvaluation:{perLanguage:candidateRows},
  evaluateProfile,
  manifestSha256For:tagsToRollback=>hash("selected-profile:"+tagsToRollback.join("|"))
 });
 assert.equal(selected.accepted,true);
 assert.equal(selected.status,"candidate-selected-with-language-rollback");
 assert.deepEqual(selected.rolledBackLanguageTags,["ja"],
  "the target-score regression for Japanese and the Norwegian competitor regression should both be addressed by restoring the Japanese profile");
 assert.deepEqual(selected.retainedCandidateLanguageTags,["en","no"]);
 assert.equal(selected.profile.languages.find(row=>row.languageBase==="ja").recordCount,3);
 assert.equal(selected.profile.languages.find(row=>row.languageBase==="en").recordCount,6);
 assert.equal(selected.profile.totalRecords,15);
 assert.equal(selected.evaluation.perLanguage.find(row=>row.languageBase==="no").expectedLanguageScoreGap,0.1);
 assert.equal(selected.independentWholeWorkHoldoutUsedForSelection,false);
 assert.equal(selected.selectionScope,"same-source-interleaved-internal-holdout-only");
});

test("statistical alpha calibration uses only the internal holdout and rejects any per-language regression",()=>{
 const tags=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 const profile={
  smoothing:{method:"additive",alpha:0.1},
  languages:tags.map(languageBase=>({languageBase}))
 };
 const baselineEvaluation={
  scoringAlpha:0.1,
  perLanguage:tags.map(languageBase=>({
   languageBase,predictedTop1:languageBase,correctTop1:true,correctTop3:true,
   top1ScoreMargin:0.2,expectedLanguageScore:-5,expectedLanguageScoreGap:0.2
  }))
 };
 const evaluateAlpha=alpha=>({
  scoringAlpha:alpha,
  perLanguage:baselineEvaluation.perLanguage.map(row=>{
   if(alpha===0.3)return {
    ...row,top1ScoreMargin:row.top1ScoreMargin+0.01,
    expectedLanguageScore:row.expectedLanguageScore+0.02,
    expectedLanguageScoreGap:row.expectedLanguageScoreGap+0.015
   };
   if(alpha===1)return {
    ...row,top1ScoreMargin:row.top1ScoreMargin-0.01,
    expectedLanguageScore:row.expectedLanguageScore+0.1,
    expectedLanguageScoreGap:row.expectedLanguageScoreGap-0.02
   };
   return {...row};
  })
 });
 const selected=selectRuntime30StatisticalScoringAlphaUsingInternalHoldout({
  profile,baselineEvaluation,candidateAlphas:[0.03,0.3,1],evaluateAlpha
 });
 assert.equal(selected.status,"alternative-alpha-selected-without-internal-regression");
 assert.equal(selected.selectedAlpha,0.3);
 assert.equal(selected.baselineAlpha,0.1);
 assert.equal(selected.changed,true);
 assert.equal(selected.languagesCompared,30);
 assert.equal(selected.independentWholeWorkHoldoutUsedForSelection,false);
 assert.equal(selected.selectionScope,"same-source-interleaved-internal-holdout-only");
 assert.equal(selected.candidateResults.find(row=>row.alpha===1)?.eligible,false,
  "a higher mean expected score must not override language-level margin/gap regressions");
 assert.ok(selected.candidateResults.find(row=>row.alpha===1)?.regressionCount>0);
 assert.equal(selected.evaluation.scoringAlpha,0.3);
});

test("statistical alpha calibration retains the stored value when no candidate improves without regressions",()=>{
 const tags=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 const profile={smoothing:{method:"additive",alpha:0.1},languages:tags.map(languageBase=>({languageBase}))};
 const baselineEvaluation={scoringAlpha:0.1,perLanguage:tags.map(languageBase=>({
  languageBase,predictedTop1:languageBase,correctTop1:true,correctTop3:true,
  top1ScoreMargin:0.2,expectedLanguageScore:-5,expectedLanguageScoreGap:0.2
 }))};
 const selected=selectRuntime30StatisticalScoringAlphaUsingInternalHoldout({
  profile,baselineEvaluation,candidateAlphas:[0.01,0.3],
  evaluateAlpha:alpha=>({
   scoringAlpha:alpha,
   perLanguage:baselineEvaluation.perLanguage.map(row=>alpha===0.3
    ?{...row,top1ScoreMargin:row.top1ScoreMargin-0.01}
    :{...row})
  })
 });
 assert.equal(selected.changed,false);
 assert.equal(selected.selectedAlpha,0.1);
 assert.equal(selected.status,"baseline-alpha-retained");
});

test("within-work statistical holdout reports expected-language score minus the strongest alternative",()=>{
 const tags=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 const textByLanguage=new Map(tags.map(tag=>[tag,(" "+tag.toUpperCase()+" "+tag+" ").repeat(80)]));
 const accumulator=createCharacterNgramAccumulator();
 for(const languageBase of tags){
  addCharacterNgramRecord(accumulator,{
   languageBase,
   sourceLanguageCode:languageBase+"x",
   text:textByLanguage.get(languageBase),
   source:"training-"+languageBase,
   license:"CC0-1.0"
  });
 }
 const profile=finalizeCharacterNgramModel(accumulator,{manifestSha256:hash("internal-holdout-profile")});
 const holdoutSamples=new Map(tags.map(languageBase=>[
  languageBase,
  Array.from({length:4},()=>({
   sourceId:"internal-work-"+languageBase,
   text:languageBase==="en"?textByLanguage.get("ja"):textByLanguage.get(languageBase)
  }))
 ]));
 const evaluation=evaluateRuntime30StatisticalWithinWorkHoldout(profile,holdoutSamples);
 assert.equal(evaluation.languagesEvaluated,30);
 const english=evaluation.perLanguage.find(row=>row.languageBase==="en");
 const ranked=scoreTextWithCharacterNgramProfiles(profile,textByLanguage.get("ja"))
  .filter(candidate=>Number.isFinite(candidate.score))
  .sort((left,right)=>right.score-left.score||left.languageBase.localeCompare(right.languageBase));
 const expected=ranked.find(candidate=>candidate.languageBase==="en");
 const alternative=ranked.find(candidate=>candidate.languageBase!=="en");
 assert.equal(english.predictedTop1,"ja");
 assert.equal(english.rankedTop1,"ja");
 assert.equal(english.expectedLanguageScoreGap,Number((expected.score-alternative.score).toFixed(8)));
 assert.ok(english.expectedLanguageScoreGap<0,
  "a sample more likely under another language must have a negative expected-language gap");
 assert.equal(evaluation.independentGoldValidation,false);
 assert.equal(evaluation.languageAssignmentCount,0);
});
