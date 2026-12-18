#!/usr/bin/env node
import {createHash} from "node:crypto";
import {access,mkdir,readFile,rename,rm,writeFile} from "node:fs/promises";
import path from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath,pathToFileURL} from "node:url";
import {LANGUAGE_CATALOG,processLanguageDocument,trainRuntime30NeuralModelInWorker,evaluateRuntime30NeuralModel,evaluateRuntime30NeuralVocabularyCoverage,parseRuntime30NeuralCheckpoint,serializeRuntime30NeuralCheckpoint,RUNTIME30_NEURAL_SCHEMA,RUNTIME30_SPECIALIST_CORPUS_SCHEMA,trainRuntime30SpecialistCorpusProfilesInWorker,createRuntime30EngineBundle,analyzeWithRuntime30Engines,createRuntime30EngineRequest,resolveLanguageTag,normalizeUnicodeCanonical} from "../dist/index.js";
import {segmentExtendedGraphemes} from "../dist/unicode-grapheme-segmentation.js";
import {
  createCharacterNgramAccumulator,
  addCharacterNgramRecord,
  finalizeCharacterNgramModel,
  mergeCharacterNgramModels,
  scoreTextWithCharacterNgramProfiles
} from "./train-character-ngram-profiles.mjs";
import {
  assertApprovedTrainingSource,
  EXTERNAL_CORPUS_POLICY_ID
} from "./external-corpus-policy.mjs";
import {
  validateApprovedLiteratureRuntime30,
  resolveRuntime30SourceVersion,
  isRuntime30McmEditorialQualityBlocked
} from "./acquire-train-approved-literature-runtime30.mjs";
import {
  countRuntime30TrainingSourcesPerLanguage,
  assertRuntime30TrainingSourceCountsPerLanguage,
  RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE
} from "./runtime30-training-source-diversity.mjs";
import { auditRuntime30AuthorizedRegistry, RUNTIME30_AUTHORIZED_REGISTRY_ID, RUNTIME30_AUTHORIZED_SOURCE_COUNT } from "./audit-runtime30-authorized-registry.mjs";
import { loadRuntime30OwnApprovedLexiconPackages } from "./load-runtime30-own-approved-lexicon-packages.mjs";
import { loadRuntime30OwnSemanticContextPackages } from "./load-runtime30-own-approved-lexicon-packages.mjs";
import { loadRuntime30OwnApprovedPragmaticsPackages } from "./load-runtime30-own-approved-lexicon-packages.mjs";
import { selectRuntime30NeuralAdaptersUsingCrossWorkHoldout } from "./runtime30-neural-adapter-selection.mjs";
import { resolveRuntime30StatisticalSourceDiversityPolicy, selectRuntime30StatisticalCrossWorkUpdateWithoutHoldoutRegression, selectRuntime30StatisticalBootstrapProfileUsingCrossWorkHoldout, selectRuntime30StatisticalProfileUsingInternalHoldout } from "./runtime30-statistical-adapter-selection.mjs";
import {
 evaluateRuntime30SpecialistDistributionalHoldout,
 selectRuntime30SpecialistSingleSourceBaselineDocuments,
 selectRuntime30SpecialistProfilesUsingInternalHoldout
} from "./runtime30-specialist-distributional-evaluation.mjs";
import {
 measureRuntime30NeuralParameterDelta,
 measureRuntime30StatisticalParameterDelta,
 measureRuntime30SpecialistParameterDelta,
 summarizeRuntime30AcceptedLearning
} from "./runtime30-parameter-delta.mjs";

const AREA=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const REPOSITORY_ROOT=path.resolve(AREA,"..");
const OWNER_ALLOWLIST=path.join(AREA,"data","external-corpus","authorized-literature-sources-v1.json");
const DEFAULT_OUTPUT=path.join(process.env.RUNNER_TEMP??tmpdir(),"runtime30-approved-training","runtime30-character-ngram-profile.json");
const EXPECTED_LANGUAGES=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
export const RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES = Object.freeze({
  schema: "runtime30-independent-holdout-source-types/1",
  wholeWork: Object.freeze([
    "cc0-thai-oldbooks-work",
    "cc0-bengali-rabichaya-work",
    "cc0-repository-file",
    "project-gutenberg",
    "commons-public-domain-scan",
    "commons-hindi-public-domain-scan",
    "commons-urdu-public-domain-scan",
    "commons-vietnamese-public-domain-scan",
    "commons-tamil-public-domain-scan",
    "commons-arabic-public-domain-scan",
    "commons-thai-public-domain-scan",
    "commons-ukrainian-public-domain-scan",
    "commons-farsi-public-domain-scan",
    "soranoha-public-domain-plaintext",
    "korean-expired-work-plaintext"
  ]),
  auxiliary: Object.freeze([
    "common-voice-sentence-collector",
    "macocu-parallel-sentence-tsv"
  ])
});
const RUNTIME30_HOLDOUT_WHOLE_WORK_TYPES = new Set(RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES.wholeWork);
const RUNTIME30_HOLDOUT_AUXILIARY_TYPES = new Set(RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES.auxiliary);

export const RUNTIME30_TURKISH_FILTERED_EMPTY_MACOCU_SOURCE_ID="macocu-tr-en-20";
const RUNTIME30_COMMONS_SCAN_LANGUAGE_BY_SOURCE_TYPE=new Map([
 ["commons-public-domain-scan","id"],
 ["commons-hindi-public-domain-scan","hi"],
 ["commons-urdu-public-domain-scan","ur"],
 ["commons-vietnamese-public-domain-scan","vi"],
 ["commons-tamil-public-domain-scan","ta"],
 ["commons-arabic-public-domain-scan","ar"],
 ["commons-thai-public-domain-scan","th"],
 ["commons-ukrainian-public-domain-scan","uk"],
 ["commons-farsi-public-domain-scan","fa"]
]);
function specialistResourcesForExactLocale(lexiconPackages,semanticContextPackages,pragmaticsPackages,languageTag){
 const resources={};
 const lexiconEntries=lexiconPackages.entriesByLanguage.get(languageTag);
 // Preserve the WeakSet-backed immutable collection from the verified
 // package loader. The specialist's exact-locale selector filters and
 // re-registers the exact-language slice without losing verification state.
 const semanticEntries=semanticContextPackages.entries;
 const pragmaticsEntries=pragmaticsPackages.entriesByLanguage.get(languageTag);
 if(Array.isArray(lexiconEntries)&&lexiconEntries.length>0)resources.approvedLexiconEntries=lexiconEntries;
 if(Array.isArray(semanticEntries)&&semanticEntries.length>0)resources.approvedSemanticContextEntries=semanticEntries;
 if(Array.isArray(pragmaticsEntries)&&pragmaticsEntries.length>0)resources.approvedPragmaticsEntries=pragmaticsEntries;
 return Object.keys(resources).length>0?{specialist:{resources}}:{};
}
const SPECIALIST_DIAGNOSTIC_LAYERS=["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","cultural-pragmatics","idioms","ambiguity"];
// RUNTIME30-UNBLOCK-STALE-RUN RUNTIME30-FULL-RETRAIN-120K: supersede pre-positional-header v5 runners; rebuild v5 from zero with token-position gates and accumulated repeated-token gradients, preserve v4 only for legacy pre/post scoring, and pass current order, gradient, checkpoint and positional-MaCoCu checksum acquisition gates before corpus.
const DEFAULT_MAX_CODE_POINTS=24000;
// Larger source-disjoint specialist probes reduce variance in the hashed feature-coverage comparison.
export const RUNTIME30_SPECIALIST_HOLDOUT_CODE_POINT_BUDGET=4096;
// RUNTIME30-FULL-RETRAIN-120K: queue a serialized maximum-budget rebuild after the active source-segmentation cycle; do not cancel the running acquisition.
const MAX_TRAINING_CODE_POINTS=120000;
const RECORD_CHUNK_CODE_POINTS=1000;
const MIN_CODE_POINTS=4000;
const MIN_SOURCE_CODE_POINTS=16;
const NEURAL_MAX_CUMULATIVE_EXAMPLES=2_000_000;
// Six guarded epochs let the same-source selector test further convergence; independent per-language acceptance remains mandatory.
const DEFAULT_NEURAL_EPOCHS=6;
export const RUNTIME30_BOOTSTRAP_STATISTICAL_BASELINE_FRACTION=0.5;
export const RUNTIME30_STATISTICAL_ALPHA_CANDIDATES=Object.freeze([0.01,0.03,0.1,0.3,1]);
export const RUNTIME30_BOOTSTRAP_NEURAL_BASELINE_EPOCHS=1;
// RUNTIME30-FULL-RETRAIN-120K: run a complete-parameter rebuild for the controlled
// learning-rate experiment. Adapter-only replay freezes shared tensors and cannot
// test full-model rate selection; if every candidate adapter is rolled back, no
// numerical parameter change is accepted as learning.
// A complete parameter rebuild starts conservatively; accepted legacy checkpoints
// keep their stored base rate so exact-resume compatibility is never weakened.
// The 0.0025 full rebuild improved next-codepoint Top-1 but regressed macro NLL and 20/30 languages.
// Run a controlled half-rate trial; the independent per-language acceptance gate remains unchanged.
export const RUNTIME30_NEURAL_INITIAL_LEARNING_RATE=0.00125;
// A bounded higher-rate candidate is selected only on same-source internal holdout.
// The full-work independent holdout remains untouched and is the final acceptance gate.
export const RUNTIME30_NEURAL_FULL_REBUILD_LR_TRIAL_MULTIPLIER=1.5;
export const RUNTIME30_NEURAL_FULL_REBUILD_LR_MIN_MEAN_NLL_IMPROVEMENT=0.01;
export const RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE=32;
export const RUNTIME30_VARIANT_NEURAL_EMBEDDING_SIZE=8;
// Recovery/full-retrain runs rebuild the base model at 32 dimensions and regional models at 8;
// RUNTIME30-RETRAIN-NEURAL-120K: owner-authorized full rebuilds must start from fresh base weights.
// incremental runs preserve the accepted checkpoint's exact dimension until a full rebuild passes holdout.
export function resolveRuntime30NeuralEmbeddingSize(forceFullRetrain,previousEmbeddingSize){
 if(typeof forceFullRetrain!=="boolean")fail("forceFullRetrain must be a boolean when resolving neural capacity.","INVALID_FORCE_FULL_RETRAIN");
 if(previousEmbeddingSize!==undefined&&(!Number.isInteger(previousEmbeddingSize)||previousEmbeddingSize<2||previousEmbeddingSize>128)){
  fail("Previous neural embedding size is outside the supported 2..128 range.","INVALID_NEURAL_EMBEDDING_SIZE");
 }
 // Full rebuilds upgrade legacy 8-dimensional checkpoints. Incremental
 // continuations preserve the exact compatible dimension to avoid tensor mismatch.
 return forceFullRetrain?RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE:
  previousEmbeddingSize??RUNTIME30_NEURAL_DEFAULT_EMBEDDING_SIZE;
}
export function resolveRuntime30NeuralEpochs(rawValue=process.env.RUNTIME30_NEURAL_EPOCHS){
 if(rawValue===undefined||rawValue===null||rawValue==="")return DEFAULT_NEURAL_EPOCHS;
 const epochs=Number(rawValue);
 if(!Number.isInteger(epochs)||epochs<1||epochs>20)fail("RUNTIME30_NEURAL_EPOCHS must be an integer between 1 and 20.","INVALID_NEURAL_EPOCHS");
 return epochs;
}
export function resolveRuntime30ForceNeuralRetrain(rawValue=process.env.RUNTIME30_FORCE_NEURAL_RETRAIN){
 if(rawValue===undefined||rawValue===null||rawValue===""||rawValue===false||rawValue==="false"||rawValue==="0")return false;
 if(rawValue===true||rawValue==="true"||rawValue==="1")return true;
 fail("RUNTIME30_FORCE_NEURAL_RETRAIN must be true/false or 1/0.","INVALID_FORCE_NEURAL_RETRAIN");
}
export function resolveRuntime30ForceFullRetrain(rawValue=process.env.RUNTIME30_FORCE_FULL_RETRAIN){
 if(rawValue===undefined||rawValue===null||rawValue===""||rawValue===false||rawValue==="false"||rawValue==="0")return false;
 if(rawValue===true||rawValue==="true"||rawValue==="1")return true;
 fail("RUNTIME30_FORCE_FULL_RETRAIN must be true/false or 1/0.","INVALID_FORCE_FULL_RETRAIN");
}
export const RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET=2_000_000;
export const RUNTIME30_NEURAL_PREPOST_COMPARISON_MAX_CODE_POINTS=24_000;
export function resolveRuntime30NeuralPrePostHoldoutBudget(independentHoldoutBudget){
 if(!Number.isSafeInteger(independentHoldoutBudget)||independentHoldoutBudget<1){
  fail("Independent neural holdout budget must be a positive safe integer.","NEURAL_PREPOST_HOLDOUT_BUDGET_INVALID");
 }
 // Compare the full available independent holdout, up to the same 24k budget used by its evaluator.
 // Do not silently reduce it to one quarter: equal per-language sampling is enforced downstream.
 return Math.min(independentHoldoutBudget,RUNTIME30_NEURAL_PREPOST_COMPARISON_MAX_CODE_POINTS);
}
// Use the engine's full 2m-example capacity for approved corpus exposure, balanced
// across all 30 languages and weighted toward the four weakest prior predictors
// (ja, th, zh, tr); each language still receives a positive, source-disjoint share.
// The project-owned 8,192-entry vocabulary and strict per-language holdout gates remain.
// Every acquired, validated, non-holdout source is eligible; the sampler reserves
// equal language budgets and then distributes each language's share across its
// source works and contiguous blocks. Complete-work holdouts remain disjoint.
// This is still next-codepoint prediction, not semantic-comprehension certification.
export const RUNTIME30_NEURAL_MAX_VOCABULARY=8192;
export const RUNTIME30_NEURAL_VOCABULARY_EXPANSION_FOCUS_LANGUAGES=Object.freeze(["zh","ja","ko"]);
/**
 * Inspect only newly approved training-partition documents for code points
 * absent from the accepted checkpoint vocabulary. A bounded trigger can request
 * a neural-only rebuild while keeping the previous checkpoint as evaluation baseline.
 * Holdout documents are deliberately not accepted by this function.
 */
/**
 * Retain only source versions absent from the accepted baseline ledger.
 * Source identity is version-specific: a changed content hash is new material
 * even when its stable sourceId base is unchanged.
 */
export function selectRuntime30UnseenNeuralTrainingDocuments(trainingDocuments,baselineSourceVersions){
 const invalid=message=>fail(message,"NEURAL_VOCABULARY_EXPANSION_AUDIT_INVALID");
 if(!Array.isArray(trainingDocuments)||!(baselineSourceVersions instanceof Set)||
    [...baselineSourceVersions].some(value=>typeof value!=="string"||value.trim().length===0)){
  invalid("Neural vocabulary expansion requires a training-document array and exact baseline source-version set.");
 }
 for(const document of trainingDocuments){
  if(!document||typeof document.sourceId!=="string"||document.sourceId.trim().length===0){
   invalid("Neural vocabulary expansion training documents require exact source-version identifiers.");
  }
 }
 return trainingDocuments.filter(document=>!baselineSourceVersions.has(document.sourceId));
}

export function inspectRuntime30NovelNeuralVocabulary({
 existingVocabulary,
 trainingDocuments,
 maxVocabulary=RUNTIME30_NEURAL_MAX_VOCABULARY,
 minimumNovelCodePointsPerFocusLanguage=8,
 minimumNovelCodePointsTotal=32
}={}) {
 const invalid=message=>fail(message,"NEURAL_VOCABULARY_EXPANSION_AUDIT_INVALID");
 if(!Array.isArray(existingVocabulary)||existingVocabulary.some(token=>typeof token!=="string"||token.length===0)||
    new Set(existingVocabulary).size!==existingVocabulary.length){
  invalid("Neural vocabulary expansion requires a unique, non-empty checkpoint vocabulary.");
 }
 if(!Array.isArray(trainingDocuments)||
    !Number.isSafeInteger(maxVocabulary)||maxVocabulary<existingVocabulary.length||maxVocabulary>RUNTIME30_NEURAL_MAX_VOCABULARY||
    !Number.isSafeInteger(minimumNovelCodePointsPerFocusLanguage)||minimumNovelCodePointsPerFocusLanguage<1||
    !Number.isSafeInteger(minimumNovelCodePointsTotal)||minimumNovelCodePointsTotal<1){
  invalid("Neural vocabulary expansion audit has invalid training documents or bounded thresholds.");
 }
 const known=new Set(existingVocabulary.filter(token=>token!=="<unk>"));
 const novelByLanguage=new Map(EXPECTED_LANGUAGES.map(tag=>[tag,new Set()]));
 for(const document of trainingDocuments){
  if(!document||typeof document.sourceId!=="string"||document.sourceId.trim().length===0||
     !EXPECTED_LANGUAGES.includes(document.languageTag)||typeof document.text!=="string"||document.text.length===0){
   invalid("Neural vocabulary expansion may inspect only identified, non-empty base-language training documents.");
  }
  for(const point of normalizeUnicodeCanonical(document.text)){
   if(!known.has(point))novelByLanguage.get(document.languageTag).add(point);
  }
 }
 const perLanguage=Object.freeze(EXPECTED_LANGUAGES.map(languageTag=>Object.freeze({
  languageTag,
  novelDistinctCodePoints:novelByLanguage.get(languageTag).size,
  expansionFocus:RUNTIME30_NEURAL_VOCABULARY_EXPANSION_FOCUS_LANGUAGES.includes(languageTag)
 })));
 const totalNovelDistinctCodePoints=perLanguage.reduce((sum,row)=>sum+row.novelDistinctCodePoints,0);
 const focusLanguageTags=perLanguage.filter(row=>
  row.expansionFocus&&row.novelDistinctCodePoints>=minimumNovelCodePointsPerFocusLanguage
 ).map(row=>row.languageTag);
 const capacityAvailable=existingVocabulary.length<maxVocabulary;
 const thresholdReached=totalNovelDistinctCodePoints>=minimumNovelCodePointsTotal||focusLanguageTags.length>0;
 const required=capacityAvailable&&thresholdReached;
 return Object.freeze({
  required,
  reason:!capacityAvailable?"vocabulary-capacity-already-full":
   required?"new-training-source-inventory-requires-vocabulary-expansion":
   "insufficient-novel-training-codepoints",
  existingVocabularySize:existingVocabulary.length,
  maxVocabulary,
  remainingVocabularySlots:Math.max(0,maxVocabulary-existingVocabulary.length),
  totalNovelDistinctCodePoints,
  minimumNovelCodePointsTotal,
  minimumNovelCodePointsPerFocusLanguage,
  focusLanguageTags:Object.freeze(focusLanguageTags),
  perLanguage
 });
}

// This full-retrain cycle supersedes the old full-softmax pass: each target updates
// its positive class plus 256 deterministic uniform negatives; holdouts stay exact.
const NEURAL_NEGATIVE_SAMPLES=256;
// Controlled capacity rebuild, triggered by RUNTIME30-FULL-RETRAIN-120K:
// start fresh neural and statistical/specialist parameters from the exact acquired
// training partition after reserving one complete authorized work per language. With
// all 200 allowlisted sources acquired, up to 170 source rows remain for training; actual
// counts are determined by acquisition success and the 1,000-code-point diversity gate.
// Use 32-dimensional embeddings and an 8,192-entry vocabulary. Keep the prior checkpoint only for pre/post
// comparison. The 30 complete-work holdouts and all per-language no-regression
// gates remain unchanged; no candidate is persisted unless those gates pass.
// Controlled adapter replay on 2026-12-11 at scale 0.5 executed three added epochs,
// but none of the 30 adapters met BOTH unchanged internal gates (NLL improvement >= 0.05
// and Top-1 improvement >= 0.01); every candidate was rolled back. The next isolated
// trial uses the full checkpoint-decayed adapter step. Shared tensors remain frozen,
// source-diversity and internal-selection thresholds are unchanged, and the independent
// complete-work holdout remains the final acceptance gate.
// RUNTIME30-RETRAIN-NEURAL-120K explicitly replays the exact owner-approved source versions.
export const RUNTIME30_NEURAL_ADAPTER_LEARNING_RATE_SCALE=1;

/**
 * A novel-codepoint inventory is not sufficient evidence to discard learned
 * multilingual weights. Until vocabulary-row migration can preserve the old
 * tensors, only an explicit rebuild request or an incompatible neural schema
 * may force initialization from scratch.
 */
export function shouldForceRuntime30NeuralRetrain({
 forceFullRetrain=false,
 forceNeuralRetrain=false,
 neuralSchemaRequiresFullRebuild=false,
 automaticVocabularyExpansionRequired=false
}={}){
 for(const [key,value] of Object.entries({
  forceFullRetrain,forceNeuralRetrain,neuralSchemaRequiresFullRebuild,automaticVocabularyExpansionRequired
 })){
  if(typeof value!=="boolean")throw Object.assign(
   new Error(key+" must be boolean."),
   {code:"INVALID_NEURAL_REBUILD_DECISION"}
  );
 }
 return forceFullRetrain||forceNeuralRetrain||neuralSchemaRequiresFullRebuild;
}
// Adapter selection requires a clear NLL gain and no Top-1 regression on same-source
// holdout. Final promotion still requires independent complete-work non-regression;
// at least two distinct training works per language remain mandatory.
// RUNTIME30-RETRAIN-NEURAL-120K: the recovery workflow replays approved source versions against the accepted baseline.
const NEURAL_ADAPTER_SELECTION_POLICY=Object.freeze({
 minimumNllImprovement:0.05,
 minimumTop1Improvement:0,
 minimumTrainingSourceCount:2
});
const VARIANT_NEURAL_MAX_VOCABULARY=4096;
const NEURAL_HOLDOUT_CODE_POINT_BUDGET=24_000;
const VARIANT_NEURAL_HOLDOUT_CODE_POINT_BUDGET=8_000;
const sha256=value=>createHash("sha256").update(value).digest("hex");

/**
 * Reserve one complete authorized work per base language for cross-work
 * evaluation. The selection is deterministic and prefers a base-locale source
 * so exact regional training is preserved whenever possible. Languages with
 * only one acquired source remain trainable but are marked as lacking an
 * independent-work holdout; they are never silently counted as evaluated.
 */
export function selectRuntime30IndependentHoldoutSources(sources,previouslyTrainedSourceVersions=new Set(),previouslyTrainedContentHashes=new Set()){
 if(!Array.isArray(sources)||sources.length===0||
    (!(previouslyTrainedSourceVersions instanceof Set)&&!Array.isArray(previouslyTrainedSourceVersions))||
    (!(previouslyTrainedContentHashes instanceof Set)&&!Array.isArray(previouslyTrainedContentHashes)))
  fail("Independent holdout selection requires acquired source metadata and optional prior source versions.","INDEPENDENT_HOLDOUT_SOURCE_INVALID");
 const prior=[...previouslyTrainedSourceVersions];
 if(prior.some(x=>typeof x!=="string"||!x.trim()))fail("Prior source versions must be non-empty strings.","INDEPENDENT_HOLDOUT_SOURCE_INVALID");
 const priorIds=new Set(prior.map(x=>x.split("@",1)[0]));
 const priorHashes=[...previouslyTrainedContentHashes];
 if(priorHashes.some(x=>typeof x!=="string"||!/^[a-f0-9]{64}$/iu.test(x)))fail("Prior content hashes must be SHA-256 digests.","INDEPENDENT_HOLDOUT_SOURCE_INVALID");
 const priorContent=new Set(priorHashes.map(x=>x.toLowerCase()));
 const baseline=priorIds.size>0||priorContent.size>0;
 const workTypes=RUNTIME30_HOLDOUT_WHOLE_WORK_TYPES;
 const auxTypes=RUNTIME30_HOLDOUT_AUXILIARY_TYPES;
 const grouped=new Map(EXPECTED_LANGUAGES.map(x=>[x,[]])),seen=new Set();
 for(const source of sources){
  if(!source||typeof source.sourceId!=="string"||!source.sourceId.trim()||!EXPECTED_LANGUAGES.includes(source.languageBase)||seen.has(source.sourceId))fail("Holdout source metadata is invalid.","INDEPENDENT_HOLDOUT_SOURCE_INVALID");
  if(source.normalizedTextSha256!==undefined&&(typeof source.normalizedTextSha256!=="string"||!/^[a-f0-9]{64}$/iu.test(source.normalizedTextSha256)))fail("Holdout source content hash is invalid.","INDEPENDENT_HOLDOUT_SOURCE_INVALID");
  seen.add(source.sourceId);grouped.get(source.languageBase).push(source);
 }
 const selected=[],perLanguage=[],missing=[];
 for(const languageBase of EXPECTED_LANGUAGES){
  const acquired=grouped.get(languageBase)??[];
  if(!acquired.length)fail("No acquired source for "+languageBase,"INDEPENDENT_HOLDOUT_SOURCE_COVERAGE_INVALID");
  const works=acquired.filter(x=>workTypes.has(x.sourceType)),aux=acquired.filter(x=>auxTypes.has(x.sourceType));
  const eligible=[...works,...aux],unsupported=acquired.length-eligible.length;
  const isBase=x=>{
   const locale=x.locale??x.expectedLanguage??x.languageBase;
   // The owner allowlist supplies a canonical base-language code. Preserve
   // exact base matches even if locale resolution changes; regional tags still
   // require an explicitly catalogued exact variant and never inherit base status.
   if(locale===x.languageBase&&EXPECTED_LANGUAGES.includes(x.languageBase))return true;
   const resolved=resolveLanguageTag(locale);
   return resolved.status==="catalogued"&&resolved.canonicalTag===locale&&
    resolved.baseLanguage===x.languageBase&&!resolved.isVariant;
  };
  const unseen=baseline?eligible.filter(x=>{
   if(priorIds.has(x.sourceId))return false;
   if(priorContent.size&&(typeof x.normalizedTextSha256!=="string"||!/^[a-f0-9]{64}$/iu.test(x.normalizedTextSha256)))return false;
   return !(typeof x.normalizedTextSha256==="string"&&priorContent.has(x.normalizedTextSha256.toLowerCase()));
  }):eligible;
  const baseWork=unseen.filter(x=>workTypes.has(x.sourceType)&&isBase(x));
  const baseAux=unseen.filter(x=>auxTypes.has(x.sourceType)&&isBase(x));
  const countLocale=(arr,source)=>arr.filter(x=>(x.locale??x.expectedLanguage??x.languageBase)===(source.locale??source.expectedLanguage??source.languageBase)).length;
  // A new regional work can be held out on resume when its same-locale
  // companion is already present in the baseline checkpoint. Count partners
  // across all acquired works, not only the not-yet-trained candidates.
  const allRegionalWork=eligible.filter(x=>workTypes.has(x.sourceType)&&!isBase(x));
  const allRegionalAux=eligible.filter(x=>auxTypes.has(x.sourceType)&&!isBase(x));
  const regionalWork=unseen.filter(x=>workTypes.has(x.sourceType)&&!isBase(x)&&countLocale(allRegionalWork,x)>=2);
  const regionalAux=unseen.filter(x=>auxTypes.has(x.sourceType)&&!isBase(x)&&countLocale(allRegionalAux,x)>=2);
  let pool=baseWork,kind="whole-work";
  if(!pool.length){pool=baseAux;kind="auxiliary-sentence-domain";}
  if(!pool.length){pool=regionalWork;kind="whole-work";}
  if(!pool.length){pool=regionalAux;kind="auxiliary-sentence-domain";}
  const row={
   languageBase,
   availableSourceCount:eligible.length,
   wholeWorkSourceCount:works.length,
   auxiliaryDomainSourceCount:aux.length,
   unsupportedSourceTypeCount:unsupported,
   unseenSourceCount:unseen.length,
   baseWholeWorkSourceCount:baseWork.length,
   baseAuxiliarySourceCount:baseAux.length,
   previouslyTrainedSourceCount:eligible.length-unseen.length
  };
  if(baseline&&!unseen.length){missing.push(languageBase);perLanguage.push(Object.freeze({...row,holdoutSourceId:null,holdoutSourceType:null,holdoutKind:null,trainingSourceCount:eligible.length,independentHoldoutAvailable:false,baselineIndependentHoldoutAvailable:false,holdoutSourcePreviouslyTrained:true}));continue;}
  if(eligible.length<2||!pool.length){missing.push(languageBase);perLanguage.push(Object.freeze({...row,holdoutSourceId:null,holdoutSourceType:null,holdoutKind:null,trainingSourceCount:eligible.length,independentHoldoutAvailable:false,baselineIndependentHoldoutAvailable:false,holdoutSourcePreviouslyTrained:null}));continue;}
  const chosen=pool.map(source=>({source,rank:sha256(languageBase+":"+source.sourceId)})).sort((a,b)=>a.rank.localeCompare(b.rank)||a.source.sourceId.localeCompare(b.source.sourceId))[0]?.source;
  if(!chosen)fail("Could not select holdout for "+languageBase,"INDEPENDENT_HOLDOUT_SOURCE_COVERAGE_INVALID");
  const wasTrained=baseline?priorIds.has(chosen.sourceId)||(typeof chosen.normalizedTextSha256==="string"&&priorContent.has(chosen.normalizedTextSha256.toLowerCase())):null;
  selected.push(chosen.sourceId);
  perLanguage.push(Object.freeze({...row,holdoutSourceId:chosen.sourceId,holdoutSourceType:chosen.sourceType,holdoutKind:kind,trainingSourceCount:eligible.length-1,independentHoldoutAvailable:true,baselineIndependentHoldoutAvailable:baseline?unseen.length>0:null,holdoutSourcePreviouslyTrained:wasTrained}));
 }
 const sourceIds=selected.sort(),wholeWorkLanguagesEvaluated=perLanguage.filter(x=>x.holdoutKind==="whole-work").length,auxiliaryDomainLanguagesEvaluated=perLanguage.filter(x=>x.holdoutKind==="auxiliary-sentence-domain").length;
 return Object.freeze({policySchema:RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES.schema,sourceIds:Object.freeze(sourceIds),sourceCount:sourceIds.length,languagesEvaluated:sourceIds.length,wholeWorkLanguagesEvaluated,auxiliaryDomainLanguagesEvaluated,completeWholeWorkCoverage:wholeWorkLanguagesEvaluated===30,missingLanguages:Object.freeze(missing.sort()),completeLanguageCoverage:missing.length===0,perLanguage:Object.freeze(perLanguage)});
}
const fail=(message,code="RUNTIME30_TRAINING_FAILED")=>{throw Object.assign(new Error(message),{code});};
/**
 * Training must bind every independent-source holdout to the exact versioned
 * owner-approved source-type policy. A missing or unknown policy version is
 * a hard pre-training failure, never a silent fallback.
 */
export function assertRuntime30IndependentHoldoutPolicy(selection) {
 if(!selection || typeof selection!=="object" ||
    selection.policySchema!==RUNTIME30_INDEPENDENT_HOLDOUT_SOURCE_TYPES.schema) {
  fail("Independent holdout selection does not declare the exact approved source-type policy version.","INDEPENDENT_HOLDOUT_POLICY_SCHEMA_MISMATCH");
 }
 return true;
}
/** Keep all scanned Wikimedia editions in one source-family bucket for cross-work diversity. */
export function resolveRuntime30TrainingSourceFamilyKey(source){
 if(!source||typeof source.sourceType!=="string")fail("Training source family requires allowlisted source metadata.","SOURCE_NOT_ALLOWLISTED");
 if(source.sourceType==="cc0-repository-file")return "cc0-repository:"+String(source.sourceRepo??"unknown");
 if(source.sourceType==="project-gutenberg")return "project-gutenberg";
 if(source.sourceType==="common-voice-sentence-collector")return "common-voice";
 if(source.sourceType==="macocu-parallel-sentence-tsv")return "macocu-clarin-si";
 if(RUNTIME30_COMMONS_SCAN_LANGUAGE_BY_SOURCE_TYPE.has(source.sourceType))return "wikimedia-commons";
 if(source.sourceType==="soranoha-public-domain-plaintext")return "soranoha-chain";
 if(source.sourceType==="cc0-bengali-rabichaya-work")return "rabi-chaya";
 if(source.sourceType==="cc0-thai-oldbooks-work")return "pythainlp-thai-oldbooks-vajirayana";
 return source.sourceType+":"+String(source.sourceRepo??"unknown");
}
/**
 * Select one whole-work development source per base language. These 30 works
 * are disjoint from the release holdout and from the fold-training sources.
 * After selecting a development work, at least two other works must remain
 * available for fitting that language's fold model.
 */
export const RUNTIME30_NEURAL_CROSS_WORK_DEVELOPMENT_POLICY = Object.freeze({
 schema:"runtime30-neural-cross-work-development/1",
 minimumRemainingTrainingSources:2,
 holdoutKind:"whole-work"
});
export function selectRuntime30NeuralCrossWorkDevelopmentSources(
 sources,
 independentHoldoutSourceIds
){
 const invalid=message=>fail(message,"NEURAL_CROSS_WORK_DEVELOPMENT_SOURCE_INVALID");
 if(!Array.isArray(sources)||!(independentHoldoutSourceIds instanceof Set)||
    independentHoldoutSourceIds.size!==EXPECTED_LANGUAGES.length){
  invalid("Cross-work development selection requires source rows and exactly 30 independent release holdout IDs.");
 }
 const grouped=new Map(EXPECTED_LANGUAGES.map(language=>[language,[]]));
 const byId=new Map();
 for(const source of sources){
  if(!source||typeof source.sourceId!=="string"||!source.sourceId||
     !EXPECTED_LANGUAGES.includes(source.languageBase)||
     typeof source.sourceType!=="string"||byId.has(source.sourceId)){
   invalid("Cross-work development source metadata is malformed or duplicated.");
  }
  byId.set(source.sourceId,source);
  grouped.get(source.languageBase).push(source);
 }
 const releaseRows=[...independentHoldoutSourceIds].map(id=>byId.get(id));
 if(releaseRows.some(row=>!row))invalid("A release holdout ID is absent from the acquired source ledger.");
 const releaseLanguageCounts=new Map();
 for(const row of releaseRows){
  releaseLanguageCounts.set(row.languageBase,(releaseLanguageCounts.get(row.languageBase)??0)+1);
 }
 if(EXPECTED_LANGUAGES.some(language=>releaseLanguageCounts.get(language)!==1)){
  invalid("The release holdout must contain exactly one source per base language.");
 }
 const perLanguage=[];
 for(const languageBase of EXPECTED_LANGUAGES){
  const acquired=grouped.get(languageBase)??[];
  const available=acquired.filter(row=>!independentHoldoutSourceIds.has(row.sourceId));
  const wholeWorks=available.filter(row=>RUNTIME30_HOLDOUT_WHOLE_WORK_TYPES.has(row.sourceType));
  if(available.length<RUNTIME30_NEURAL_CROSS_WORK_DEVELOPMENT_POLICY.minimumRemainingTrainingSources+1||
     wholeWorks.length===0){
   fail("Insufficient non-release whole-work sources for a disjoint neural development fold in "+languageBase+".",
    "NEURAL_CROSS_WORK_DEVELOPMENT_SOURCE_UNAVAILABLE");
  }
  const ranked=wholeWorks.map(source=>{
   const remaining=available.filter(row=>row.sourceId!==source.sourceId);
   const remainingFamilies=new Set(remaining.map(resolveRuntime30TrainingSourceFamilyKey));
   return {
    source,
    remainingTrainingSourceCount:remaining.length,
    remainingTrainingSourceFamilyCount:remainingFamilies.size,
    tieBreak:sha256(RUNTIME30_NEURAL_CROSS_WORK_DEVELOPMENT_POLICY.schema+"|"+languageBase+"|"+source.sourceId)
   };
  }).sort((left,right)=>
   right.remainingTrainingSourceFamilyCount-left.remainingTrainingSourceFamilyCount||
   left.tieBreak.localeCompare(right.tieBreak)||
   left.source.sourceId.localeCompare(right.source.sourceId)
  );
  const chosen=ranked[0];
  if(!chosen)fail("No whole-work neural development source could be selected for "+languageBase+".",
   "NEURAL_CROSS_WORK_DEVELOPMENT_SOURCE_UNAVAILABLE");
  perLanguage.push(Object.freeze({
   languageBase,
   developmentSourceId:chosen.source.sourceId,
   developmentSourceType:chosen.source.sourceType,
   developmentSourceFamily:resolveRuntime30TrainingSourceFamilyKey(chosen.source),
   remainingTrainingSourceCount:chosen.remainingTrainingSourceCount,
   remainingTrainingSourceFamilyCount:chosen.remainingTrainingSourceFamilyCount
  }));
 }
 const developmentSourceIds=perLanguage.map(row=>row.developmentSourceId).sort();
 if(new Set(developmentSourceIds).size!==EXPECTED_LANGUAGES.length||
    developmentSourceIds.some(id=>independentHoldoutSourceIds.has(id))){
  invalid("Neural development sources must be unique and disjoint from all release holdouts.");
 }
 return Object.freeze({
  policySchema:RUNTIME30_NEURAL_CROSS_WORK_DEVELOPMENT_POLICY.schema,
  sourceIds:Object.freeze(developmentSourceIds),
  sourceCount:developmentSourceIds.length,
  languagesEvaluated:perLanguage.length,
  completeLanguageCoverage:perLanguage.length===EXPECTED_LANGUAGES.length,
  releaseHoldoutOverlapCount:0,
  minimumRemainingTrainingSources:RUNTIME30_NEURAL_CROSS_WORK_DEVELOPMENT_POLICY.minimumRemainingTrainingSources,
  perLanguage:Object.freeze(perLanguage)
 });
}


export const RUNTIME30_MINIMUM_INCREMENTAL_NEURAL_SOURCE_WORKS=3;
/**
 * Preflight newly added works before incremental model execution. Leave-one-work-
 * out calibration needs at least two distinct training works after each held-out
 * work is removed. Statistical updates must also satisfy their independent
 * source-family / author-diversity policy. A failure escalates to a complete
 * authorized three-engine rebuild; it never relaxes either acceptance gate.
 */
export function auditRuntime30IncrementalSourceDiversity({
 documents,
 baselineTrainedSourceIds,
 allowedSources
}={}){
 const invalid=message=>fail(message,"RUNTIME30_INCREMENTAL_SOURCE_DIVERSITY_INVALID");
 if(!Array.isArray(documents)||!(baselineTrainedSourceIds instanceof Set)||
    !(allowedSources instanceof Map)){
  invalid("Incremental source diversity audit requires training documents, baseline work identities and the exact authorized source map.");
 }
 // Count distinct underlying authorized works, not immutable versions: a revised
 // file or changed content hash for an already-trained work is not another work.
 const byLanguage=new Map(EXPECTED_LANGUAGES.map(language=>[language,new Map()]));
 for(const document of documents){
  if(!document||typeof document.languageTag!=="string"||
     !byLanguage.has(document.languageTag)||
     typeof document.sourceId!=="string"||document.sourceId.length===0){
   invalid("Incremental source diversity input contains a missing language or source-version identity.");
  }
  const separator=document.sourceId.indexOf("@");
  if(separator<=0){
   invalid("A new incremental training source must use an immutable source-version identity.");
  }
  const sourceId=document.sourceId.slice(0,separator);
  if(baselineTrainedSourceIds.has(sourceId))continue;
  const source=allowedSources.get(sourceId);
  if(!source||source.sourceId!==sourceId||source.languageBase!==document.languageTag){
   invalid("A new incremental source version does not resolve to its exact authorized work and language.");
  }
  const works=byLanguage.get(document.languageTag);
  const previous=works.get(sourceId);
  if(previous&&previous.sourceVersionId!==document.sourceId){
   fail("One authorized work has multiple source versions in the same incremental candidate; it cannot count as independent training works.","RUNTIME30_INCREMENTAL_SOURCE_VERSION_CONFLICT");
  }
  if(!previous)works.set(sourceId,{sourceVersionId:document.sourceId,source});
 }
 const perLanguage=[];
 for(const languageTag of EXPECTED_LANGUAGES){
  const works=byLanguage.get(languageTag);
  if(works.size===0)continue;
  const orderedWorks=[...works.values()].sort((a,b)=>a.sourceVersionId.localeCompare(b.sourceVersionId));
  const sourceIds=orderedWorks.map(work=>work.sourceVersionId);
  const sourceMetadata=orderedWorks.map(work=>work.source);
  const sourceFamilyKeys=sourceMetadata.map(resolveRuntime30TrainingSourceFamilyKey);
  const diversityPolicy=resolveRuntime30StatisticalSourceDiversityPolicy({
   sourceIds,sourceFamilyKeys,sourceMetadata,
   minimumSourceFamilies:2,
   minimumCrossFamilyTrainingSources:1,
   minimumSingleFamilyWorks:5,
   minimumSingleFamilyAuthors:5,
   minimumSingleFamilyTrainingSources:4
  });
  const neuralCrossWorkReady=sourceIds.length>=RUNTIME30_MINIMUM_INCREMENTAL_NEURAL_SOURCE_WORKS;
  const accepted=neuralCrossWorkReady&&diversityPolicy.accepted;
  perLanguage.push(Object.freeze({
   languageTag,
   newSourceCount:sourceIds.length,
   sourceFamilyCount:diversityPolicy.sourceFamilyCount,
   neuralCrossWorkReady,
   statisticalSourceDiversityAccepted:diversityPolicy.accepted,
   minimumNeuralSourceWorks:RUNTIME30_MINIMUM_INCREMENTAL_NEURAL_SOURCE_WORKS,
   minimumStatisticalTrainingSources:diversityPolicy.minimumTrainingSources,
   accepted,
   reason:accepted?null:
    !neuralCrossWorkReady?"insufficient-new-works-for-neural-leave-one-work-out":
    diversityPolicy.reason
  }));
 }
 const affectedLanguageTags=perLanguage.filter(row=>!row.accepted).map(row=>row.languageTag);
 return Object.freeze({
  requiresFullRetrain:affectedLanguageTags.length>0,
  affectedLanguageTags:Object.freeze(affectedLanguageTags),
  perLanguage:Object.freeze(perLanguage)
 });
}

/**
 * Internal epoch comparison diagnostics. Per-language regressions do not stop
 * exploration of later epochs, but they disqualify that candidate from becoming
 * the selected checkpoint. This same-source holdout is a selection split, not
 * a release gate; the independent complete-work holdout remains the final
 * checkpoint acceptance gate.
 */
export function compareRuntime30NeuralEpochQuality(baselineRows,candidateRows,tolerance=1e-12){
 if(!Array.isArray(baselineRows)||!Array.isArray(candidateRows)||
    !Number.isFinite(tolerance)||tolerance<0){
  fail("Neural epoch quality comparison requires two metric arrays and a non-negative finite tolerance.","NEURAL_EPOCH_SELECTION_METRICS_INVALID");
 }
 const toMap=(rows,name)=>{
  const map=new Map();
  for(const row of rows){
   if(!row||typeof row.languageTag!=="string"||!EXPECTED_LANGUAGES.includes(row.languageTag)||
      map.has(row.languageTag)||!Number.isFinite(row.meanNegativeLogLikelihood)||
      !Number.isFinite(row.nextCodePointTop1Accuracy)||
      row.nextCodePointTop1Accuracy<0||row.nextCodePointTop1Accuracy>1){
    fail(name+" contains missing, duplicate or invalid per-language NLL/Top-1 metrics.","NEURAL_EPOCH_SELECTION_METRICS_INVALID");
   }
   map.set(row.languageTag,row);
  }
  if(map.size!==EXPECTED_LANGUAGES.length||EXPECTED_LANGUAGES.some(tag=>!map.has(tag))){
   fail(name+" must contain exactly one metric row for every canonical RUNTIME-30 language.","NEURAL_EPOCH_SELECTION_METRICS_INVALID");
  }
  return map;
 };
 const baseline=toMap(baselineRows,"Bootstrap baseline");
 const candidate=toMap(candidateRows,"Candidate epoch");
 const perLanguage=EXPECTED_LANGUAGES.map(languageTag=>{
  const before=baseline.get(languageTag),after=candidate.get(languageTag);
  const nllDelta=after.meanNegativeLogLikelihood-before.meanNegativeLogLikelihood;
  const top1Delta=after.nextCodePointTop1Accuracy-before.nextCodePointTop1Accuracy;
  return Object.freeze({
   languageTag,nllBefore:before.meanNegativeLogLikelihood,nllAfter:after.meanNegativeLogLikelihood,nllDelta,
   top1Before:before.nextCodePointTop1Accuracy,top1After:after.nextCodePointTop1Accuracy,top1Delta,
   nllRegressed:nllDelta>tolerance,top1Regressed:top1Delta< -tolerance
  });
 });
 const regressedLanguageTags=perLanguage
  .filter(row=>row.nllRegressed||row.top1Regressed)
  .map(row=>row.languageTag);
 return Object.freeze({
  eligible:perLanguage.length===EXPECTED_LANGUAGES.length,
  noPerLanguageRegression:regressedLanguageTags.length===0,
  tolerance,
  comparedLanguages:perLanguage.length,
  regressedLanguageTags:Object.freeze(regressedLanguageTags),
  perLanguage:Object.freeze(perLanguage)
 });
}

export function shouldSelectRuntime30NeuralEpochCandidate(selectionGuard,bestEvaluation,candidateEvaluation,tolerance=1e-12){
 if(!selectionGuard||typeof selectionGuard.eligible!=="boolean"||
    typeof selectionGuard.noPerLanguageRegression!=="boolean"||
    !bestEvaluation||!candidateEvaluation||
    !Number.isFinite(bestEvaluation.meanNegativeLogLikelihood)||
    !Number.isFinite(candidateEvaluation.meanNegativeLogLikelihood)||
    !Number.isFinite(bestEvaluation.nextCodePointTop1Accuracy)||
    !Number.isFinite(candidateEvaluation.nextCodePointTop1Accuracy)||
    bestEvaluation.nextCodePointTop1Accuracy<0||bestEvaluation.nextCodePointTop1Accuracy>1||
    candidateEvaluation.nextCodePointTop1Accuracy<0||candidateEvaluation.nextCodePointTop1Accuracy>1||
    !Number.isFinite(tolerance)||tolerance<0){
  fail("Epoch candidate selection requires a complete quality guard and finite NLL/Top-1 evaluation metrics.","NEURAL_EPOCH_SELECTION_METRICS_INVALID");
 }
 if(selectionGuard.eligible!==true||selectionGuard.noPerLanguageRegression!==true)return false;
 const nllDelta=candidateEvaluation.meanNegativeLogLikelihood-bestEvaluation.meanNegativeLogLikelihood;
 const top1Tie=Math.abs(nllDelta)<=tolerance&&
  candidateEvaluation.nextCodePointTop1Accuracy>bestEvaluation.nextCodePointTop1Accuracy;
 return nllDelta< -tolerance||top1Tie;
}

export function compareRuntime30NeuralLearningRateCandidate(
 baselineRows,
 candidateRows,
 minimumMeanNllImprovement=RUNTIME30_NEURAL_FULL_REBUILD_LR_MIN_MEAN_NLL_IMPROVEMENT,
 tolerance=1e-12
){
 if(!Number.isFinite(minimumMeanNllImprovement)||minimumMeanNllImprovement<0||
    !Number.isFinite(tolerance)||tolerance<0){
  fail("Learning-rate candidate comparison requires non-negative finite improvement and tolerance thresholds.","NEURAL_LR_SELECTION_INVALID");
 }
 const guard=compareRuntime30NeuralEpochQuality(baselineRows,candidateRows,tolerance);
 const meanNll=rows=>rows.reduce((sum,row)=>sum+row.meanNegativeLogLikelihood,0)/rows.length;
 const baselineMeanNll=meanNll(baselineRows);
 const candidateMeanNll=meanNll(candidateRows);
 const meanNllImprovement=baselineMeanNll-candidateMeanNll;
 // The candidate must improve macro NLL without regressing either NLL or
 // Top-1 in any language on the controlled internal selection split.
 // A model that already regresses a language internally is not worth an
 // expensive independent holdout trial. The complete-work holdout remains
 // the final release gate and is never used for candidate selection.
 const selected=guard.eligible&&guard.noPerLanguageRegression&&
  meanNllImprovement+1e-12>=minimumMeanNllImprovement;
 return Object.freeze({
  selected,
  status:selected?"selected-for-independent-evaluation":"rejected",
  baselineMeanNll,
  candidateMeanNll,
  meanNllImprovement,
  minimumMeanNllImprovement,
  comparedLanguages:guard.comparedLanguages,
  noPerLanguageRegression:guard.noPerLanguageRegression,
  regressedLanguageTags:guard.regressedLanguageTags,
  perLanguage:guard.perLanguage
 });
}

export function compareRuntime30PerLanguageMetrics(beforeRows,afterRows,metricKey,direction="higher"){
 if(!Array.isArray(beforeRows)||!Array.isArray(afterRows)||typeof metricKey!=="string"||!metricKey||(direction!=="higher"&&direction!=="lower"))fail("Pre/post comparison requires metric rows, a metric key and a valid direction.","PREPOST_COMPARISON_INVALID");
 const toMap=rows=>{const map=new Map();for(const row of rows){const languageTag=row?.languageTag??row?.languageBase;const raw=row?.[metricKey];const value=typeof raw==="boolean"?Number(raw):raw;if(typeof languageTag!=="string"||!languageTag||!Number.isFinite(value)||map.has(languageTag))fail("Pre/post comparison contains a missing, duplicate or non-numeric language metric.","PREPOST_COMPARISON_INVALID");map.set(languageTag,value);}return map;};
 const before=toMap(beforeRows),after=toMap(afterRows),languageTags=[...before.keys()].filter(tag=>after.has(tag)).sort();
 const perLanguage=languageTags.map(languageTag=>{const beforeValue=before.get(languageTag),afterValue=after.get(languageTag),delta=afterValue-beforeValue;const improved=delta===0?false:direction==="higher"?delta>0:delta<0;return Object.freeze({languageTag,before:beforeValue,after:afterValue,delta,trend:delta===0?"unchanged":improved?"improved":"degraded"});});
 const mean=rows=>rows.length?rows.reduce((sum,row)=>sum+row.value,0)/rows.length:null;
 const meanBefore=mean(perLanguage.map(row=>({value:row.before}))),meanAfter=mean(perLanguage.map(row=>({value:row.after})));
 return Object.freeze({metricKey,direction,languagesCompared:perLanguage.length,meanBefore,meanAfter,meanDelta:meanBefore===null||meanAfter===null?null:meanAfter-meanBefore,improvedLanguages:perLanguage.filter(row=>row.trend==="improved").length,degradedLanguages:perLanguage.filter(row=>row.trend==="degraded").length,unchangedLanguages:perLanguage.filter(row=>row.trend==="unchanged").length,perLanguage:Object.freeze(perLanguage)});
}

export function validateAcquisitionFailureReport(failures,allowedSources,acquiredSourceIds=[]){
 if(!Array.isArray(failures)||!(allowedSources instanceof Map)||!Array.isArray(acquiredSourceIds))return false;
 const seen=new Set(),acquired=new Set(acquiredSourceIds);
 for(const item of failures){
  if(!isApprovedTransientSourceFailure(item,allowedSources)||seen.has(item.sourceId)||acquired.has(item.sourceId))return false;
  seen.add(item.sourceId);
 }
 return true;
}
export function isApprovedTransientSourceFailure(item,allowedSources){
 if(!item||!(allowedSources instanceof Map)||!allowedSources.has(item.sourceId))return false;
 const source=allowedSources.get(item.sourceId);
 if(item.languageBase!==source.languageBase)return false;
 if(typeof item.errorCode==="string"&&/^SOURCE_HTTP_(?:404|408|410|425|429|5\d\d)$/u.test(item.errorCode))return true;
 if(item.errorCode==="SOURCE_NETWORK_RETRIES_EXHAUSTED")return true;
 // A Gutenberg work whose every pinned official mirror returns malformed or
 // wrong-work content is quarantined as a source-level data failure. This is
 // not a rights bypass: allowlist, license, hash and language checks remain fatal.
 if(source.sourceType==="project-gutenberg"&&
    ["SOURCE_FORMAT_INVALID","SOURCE_METADATA_MISMATCH"].includes(item.errorCode))return true;
 // MaCoCu emits this code only after fully consuming the pinned object and
 // verifying its compressed MD5; isolate that exact source without treating
 // malformed-row quarantine as a general format or integrity bypass.
 if(source.sourceType==="macocu-parallel-sentence-tsv"&&
    item.errorCode==="SOURCE_QUARANTINE_LIMIT_EXCEEDED")return true;
 // MCM editorial holds are source-local quality quarantines, not training input.
 // Rights authorization remains unchanged; only explicitly marked works in this
 // repository may be skipped with this exact quality-review error.
 if(source.sourceType==="cc0-repository-file"&&
    source.sourceRepo==="tideswellgroup/multilingual-classics-markdown"&&
    isRuntime30McmEditorialQualityBlocked(source.textQuality)&&
    item.errorCode==="SOURCE_QUALITY_REVIEW_REQUIRED")return true;
 // The pinned Turkish MaCoCu source can be byte-correct yet yield no records
 // after the strict direction, PII, paragraph-quality and domain filters.
 // Quarantine only this exact source/version event; never relax those filters
 // or let another MaCoCu source use SOURCE_TEXT_TOO_SHORT as a bypass.
 if(source.sourceId===RUNTIME30_TURKISH_FILTERED_EMPTY_MACOCU_SOURCE_ID&&
    source.sourceType==="macocu-parallel-sentence-tsv"&&
    source.languageBase==="tr"&&
    item.languageBase==="tr"&&
    item.errorCode==="SOURCE_TEXT_TOO_SHORT")return true;
 const exactCommonsScanLanguage=RUNTIME30_COMMONS_SCAN_LANGUAGE_BY_SOURCE_TYPE.get(source.sourceType)===source.languageBase;
 if(item.errorCode==="SOURCE_OCR_TIMEOUT"&&exactCommonsScanLanguage)return true;
 // Quality failures are source-local for each individually pinned non-Indonesian scan.
 // The Indonesian scan keeps its stricter existing acquisition/quality semantics.
 const recoverableCommonsScanQuality=exactCommonsScanLanguage&&source.sourceType!=="commons-public-domain-scan";
 return recoverableCommonsScanQuality&&["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"].includes(item.errorCode);
}
function deduplicateSpecialistTrainingDocuments(documents){
 const seen=new Set(),unique=[];
 for(const document of documents){
  const key=document.languageTag+":"+sha256(normalizeUnicodeCanonical(document.text,"NFC"));
  if(seen.has(key))continue;
  seen.add(key);
  unique.push(document);
 }
 return Object.freeze({documents:Object.freeze(unique),duplicatesSkipped:documents.length-unique.length});
}
function isWithin(parent,candidate){
 const relative=path.relative(path.resolve(parent),path.resolve(candidate));
 return relative===""||(relative!==".."&&!relative.startsWith(".."+path.sep)&&!path.isAbsolute(relative));
}
export function parseApprovedTrainingOptions(args){
 let output=DEFAULT_OUTPUT,maxCodePoints=DEFAULT_MAX_CODE_POINTS,overwrite=false,help=false,resumeNeuralCheckpointPath=null,resumeCheckpointBundlePath=null;
 const seen=new Set();
 for(const arg of args){
  if(arg==="--overwrite"){if(overwrite)fail("Duplicate --overwrite option.","INVALID_ARGUMENT");overwrite=true;continue;}
  if(arg==="--help"){help=true;continue;}
  const match=/^--(output|max-code-points|resume-neural-checkpoint|resume-checkpoint-bundle)=(.*)$/u.exec(arg);
  if(!match||seen.has(match[1]))fail("Unsupported or duplicate option: "+arg,"INVALID_ARGUMENT");
  seen.add(match[1]);
  if(match[1]==="output")output=path.resolve(match[2]);
  else if(match[1]==="resume-neural-checkpoint")resumeNeuralCheckpointPath=path.resolve(match[2]);
  else if(match[1]==="resume-checkpoint-bundle")resumeCheckpointBundlePath=path.resolve(match[2]);
  else maxCodePoints=Number(match[2]);
 }
 if(!Number.isSafeInteger(maxCodePoints)||maxCodePoints<MIN_CODE_POINTS||maxCodePoints>MAX_TRAINING_CODE_POINTS)fail("max-code-points must be between 4000 and 120000.","INVALID_ARGUMENT");
 if(!output||path.extname(output).toLowerCase()!==".json")fail("Output must be a .json file.","INVALID_ARGUMENT");
 if(isWithin(REPOSITORY_ROOT,output)||[resumeNeuralCheckpointPath,resumeCheckpointBundlePath].some(value=>value&&isWithin(REPOSITORY_ROOT,value)))fail("Profiles and checkpoints must remain outside the Git repository.","OUTPUT_PATH_INSIDE_REPOSITORY");
 if([resumeNeuralCheckpointPath,resumeCheckpointBundlePath].some(value=>value&&path.extname(value).toLowerCase()!==".json"))fail("Resume checkpoint must be a .json file.","INVALID_ARGUMENT");
 if(resumeNeuralCheckpointPath&&resumeCheckpointBundlePath)fail("Choose either a neural checkpoint or a complete checkpoint bundle, not both.","INVALID_ARGUMENT");
 return Object.freeze({outputPath:output,reportPath:output.replace(/\.json$/iu,".report.json"),resumeNeuralCheckpointPath,resumeCheckpointBundlePath,maxCodePoints,overwrite,help});
}
/**
 * Deterministic interleaved holdout: reserve every fourth contiguous grapheme-aligned block.
 * This samples the beginning, middle and end of each work instead of testing
 * only the final quarter. The held-out clusters never enter either trainer.
 */
export function splitRuntime30TrainingHoldout(codePoints, holdoutEvery=4, blockCount=16){
 if(!Array.isArray(codePoints)||codePoints.length<4||
    codePoints.some(point=>typeof point!=="string"||countUnicodeCodePoints(point)!==1)){
  fail("A split requires at least four individual Unicode code points.","RUNTIME_HOLDOUT_SPLIT_INVALID");
 }
 if(!Number.isInteger(holdoutEvery)||holdoutEvery<2||!Number.isInteger(blockCount)||blockCount<holdoutEvery||blockCount>64||blockCount%holdoutEvery!==0)
  fail("Holdout split configuration is invalid.","RUNTIME_HOLDOUT_SPLIT_INVALID");
 const sourceText=codePoints.join("");
 const {segmentation,codePointPrefix}=createRuntime30GraphemeIndex(sourceText);
 if(segmentation.graphemeCount<blockCount)
  fail("Training/holdout split requires at least one complete grapheme per block.","RUNTIME_HOLDOUT_SPLIT_INVALID");
 const training=[],holdout=[],trainingSegments=[],holdoutSegments=[];
 for(let block=0;block<blockCount;block++){
  const startCluster=Math.floor(block*segmentation.graphemeCount/blockCount);
  const endCluster=Math.floor((block+1)*segmentation.graphemeCount/blockCount);
  const startCodePoint=codePointPrefix[startCluster]??0;
  const endCodePoint=codePointPrefix[endCluster]??startCodePoint;
  const segment=Object.freeze(codePoints.slice(startCodePoint,endCodePoint));
  const isHoldout=block%holdoutEvery===holdoutEvery-1;
  const target=isHoldout?holdout:training;
  const targetSegments=isHoldout?holdoutSegments:trainingSegments;
  for(let index=0;index<segment.length;index++)target.push(segment[index]);
  targetSegments.push(segment);
 }
 const trainingSegmentCodePoints=trainingSegments.reduce((total,segment)=>total+segment.length,0);
 const holdoutSegmentCodePoints=holdoutSegments.reduce((total,segment)=>total+segment.length,0);
 if(training.length===0||holdout.length===0||training.length+holdout.length!==codePoints.length||
    trainingSegmentCodePoints!==training.length||holdoutSegmentCodePoints!==holdout.length)
  fail("Training/holdout split lost or omitted code points.","RUNTIME_HOLDOUT_SPLIT_INVALID");
 return Object.freeze({
  training:Object.freeze(training),holdout:Object.freeze(holdout),
  trainingSegments:Object.freeze(trainingSegments),holdoutSegments:Object.freeze(holdoutSegments),
  trainingCodePoints:training.length,holdoutCodePoints:holdout.length,
  graphemeCount:segmentation.graphemeCount,blockCount,holdoutEvery
 });
}
/**
 * Partition source text into interleaved training/holdout spans at pinned
 * Unicode 18.0 extended-grapheme boundaries; the source remains unmodified.
 */
export function splitRuntime30TrainingHoldoutText(value,holdoutEvery=4,blockCount=16){
 if(typeof value!=="string")fail("A text split requires a string.","RUNTIME_HOLDOUT_SPLIT_INVALID");
 if(!Number.isInteger(holdoutEvery)||holdoutEvery<2||!Number.isInteger(blockCount)||blockCount<holdoutEvery||blockCount>64||blockCount%holdoutEvery!==0)
  fail("Holdout split configuration is invalid.","RUNTIME_HOLDOUT_SPLIT_INVALID");
 const {segmentation,codePointPrefix}=createRuntime30GraphemeIndex(value);
 if(segmentation.codePointCount<4||segmentation.graphemeCount<blockCount)
  fail("A text split requires at least one complete grapheme per block.","RUNTIME_HOLDOUT_SPLIT_INVALID");
 const trainingSegments=[],holdoutSegments=[];
 let trainingCodePoints=0,holdoutCodePoints=0;
 for(let block=0;block<blockCount;block++){
  const startCluster=Math.floor(block*segmentation.graphemeCount/blockCount);
  const endCluster=Math.floor((block+1)*segmentation.graphemeCount/blockCount);
  const startUtf16=segmentation.boundariesUtf16[startCluster]??0;
  const endUtf16=segmentation.boundariesUtf16[endCluster]??startUtf16;
  const segment=value.slice(startUtf16,endUtf16);
  const segmentCodePoints=(codePointPrefix[endCluster]??0)-(codePointPrefix[startCluster]??0);
  if(countUnicodeCodePoints(segment)!==segmentCodePoints)
   fail("Training/holdout text split lost Unicode code points.","RUNTIME_HOLDOUT_SPLIT_INVALID");
  if(block%holdoutEvery===holdoutEvery-1){
   holdoutSegments.push(segment);holdoutCodePoints+=segmentCodePoints;
  }else{
   trainingSegments.push(segment);trainingCodePoints+=segmentCodePoints;
  }
 }
 if(trainingCodePoints+holdoutCodePoints!==segmentation.codePointCount||
    trainingSegments.length!==blockCount-blockCount/holdoutEvery||
    holdoutSegments.length!==blockCount/holdoutEvery)
  fail("Training/holdout text split lost or omitted code points.","RUNTIME_HOLDOUT_SPLIT_INVALID");
 return Object.freeze({
  trainingSegments:Object.freeze(trainingSegments),holdoutSegments:Object.freeze(holdoutSegments),
  trainingCodePoints,holdoutCodePoints,graphemeCount:segmentation.graphemeCount,blockCount,holdoutEvery
 });
}
function countUnicodeCodePoints(value){
 let count=0;
 for(const _point of value)count++;
 return count;
}
function createRuntime30GraphemeIndex(value){
 const codePointCount=countUnicodeCodePoints(value);
 const segmentation=segmentExtendedGraphemes(value,codePointCount);
 if(!segmentation||segmentation.codePointCount!==codePointCount)
  fail("Text is not valid UTF-16 for pinned Unicode 18.0 grapheme segmentation.","RUNTIME30_GRAPHEME_BOUNDARY_INVALID");
 const codePointPrefix=new Uint32Array(segmentation.graphemeCount+1);
 let graphemeIndex=1,utf16Offset=0,observedCodePoints=0;
 for(const point of value){
  utf16Offset+=point.length;
  observedCodePoints++;
  if(utf16Offset===segmentation.boundariesUtf16[graphemeIndex]){
   codePointPrefix[graphemeIndex]=observedCodePoints;
   graphemeIndex++;
  }
 }
 if(graphemeIndex!==segmentation.graphemeCount+1||observedCodePoints!==codePointCount)
  fail("Pinned grapheme boundaries do not reconstruct the source text.","RUNTIME30_GRAPHEME_BOUNDARY_INVALID");
 return Object.freeze({segmentation,codePointPrefix});
}
export function takeRuntime30UnicodePrefix(value,fraction=0.5){
 if(typeof value!=="string"||!Number.isFinite(fraction)||fraction<=0||fraction>1){
  fail("A Unicode bootstrap prefix requires text and a fraction in (0, 1].","RUNTIME30_BOOTSTRAP_PREFIX_INVALID");
 }
 const {segmentation,codePointPrefix}=createRuntime30GraphemeIndex(value);
 if(segmentation.graphemeCount===0)return "";
 const target=Math.max(1,Math.ceil(segmentation.codePointCount*fraction));
 let endCluster=0;
 while(endCluster<segmentation.graphemeCount&&(codePointPrefix[endCluster+1]??0)<=target)endCluster++;
 // Never return an empty baseline just because its first grapheme is larger
 // than the requested fraction; include that entire grapheme instead.
 if(endCluster===0)endCluster=1;
 const endUtf16=segmentation.boundariesUtf16[endCluster]??value.length;
 return value.slice(0,endUtf16);
}
export function takeRuntime30UnicodePrefixByCodePoints(value,maxCodePoints=4000){
 if(typeof value!=="string"||!Number.isSafeInteger(maxCodePoints)||maxCodePoints<1){
  fail("A Unicode prefix-by-code-points requires text and a positive integer limit.","RUNTIME30_BOOTSTRAP_PREFIX_INVALID");
 }
 const {segmentation,codePointPrefix}=createRuntime30GraphemeIndex(value);
 if(segmentation.graphemeCount===0)return "";
 const target=Math.min(segmentation.codePointCount,maxCodePoints);
 let endCluster=0;
 while(endCluster<segmentation.graphemeCount&&(codePointPrefix[endCluster+1]??0)<=target)endCluster++;
 // Never exceed the code-point budget by cutting or silently expanding a grapheme.
 if(endCluster===0){
  const firstGraphemeCodePoints=codePointPrefix[1]??segmentation.codePointCount;
  if(firstGraphemeCodePoints>target){
   fail("The first complete grapheme exceeds the requested Unicode prefix budget.",
    "RUNTIME30_BOOTSTRAP_PREFIX_GRAPHEME_EXCEEDS_BUDGET");
  }
  endCluster=1;
 }
 const endUtf16=segmentation.boundariesUtf16[endCluster]??value.length;
 return value.slice(0,endUtf16);
}
const RUNTIME30_SCRIPT_PATTERNS=Object.freeze([
 ["Latin",/\p{Script=Latin}/u],["Cyrillic",/\p{Script=Cyrillic}/u],
 ["Han",/\p{Script=Han}/u],["Arabic",/\p{Script=Arabic}/u],
 ["Hangul",/\p{Script=Hangul}/u],["Devanagari",/\p{Script=Devanagari}/u],
 ["Bengali",/\p{Script=Bengali}/u],["Greek",/\p{Script=Greek}/u],
 ["Hebrew",/\p{Script=Hebrew}/u],["Thai",/\p{Script=Thai}/u],
 ["Tamil",/\p{Script=Tamil}/u],["Hiragana",/\p{Script=Hiragana}/u],
 ["Katakana",/\p{Script=Katakana}/u]
]);
const RUNTIME30_EXPECTED_SCRIPTS=Object.freeze({
 en:["Latin"],zh:["Han"],es:["Latin"],fr:["Latin"],de:["Latin"],ru:["Cyrillic"],
 ja:["Han","Hiragana","Katakana"],pt:["Latin"],it:["Latin"],ar:["Arabic"],
 ko:["Hangul"],nl:["Latin"],hi:["Devanagari"],bn:["Bengali"],ur:["Arabic"],
 tr:["Latin"],pl:["Latin"],sv:["Latin"],fa:["Arabic"],id:["Latin"],vi:["Latin"],
 el:["Greek"],he:["Hebrew"],uk:["Cyrillic"],ro:["Latin"],cs:["Latin"],
 th:["Thai"],da:["Latin"],no:["Latin"],ta:["Tamil"]
});
function summarizeRuntime30Scripts(text,languageTag){
 const counts=new Map();
 let letterCodePoints=0;
 for(const point of text){
  if(!/\p{Letter}/u.test(point))continue;
  letterCodePoints++;
  const match=RUNTIME30_SCRIPT_PATTERNS.find(([,pattern])=>pattern.test(point));
  const script=match?.[0]??"Other";
  counts.set(script,(counts.get(script)??0)+1);
 }
 const expected=RUNTIME30_EXPECTED_SCRIPTS[languageTag]??[];
 const expectedCodePoints=expected.reduce((sum,script)=>sum+(counts.get(script)??0),0);
 return Object.freeze({
  letterCodePoints,expectedScripts:expected,
  expectedScriptCodePoints:expectedCodePoints,
  expectedScriptRatio:letterCodePoints?Math.round(expectedCodePoints/letterCodePoints*10000)/10000:0,
  observedScripts:Object.fromEntries([...counts.entries()].sort(([a],[b])=>a.localeCompare(b)))
 });
}
/** Visit bounded code-point chunks without materializing a full Unicode array. */
export function forEachRuntime30UnicodeChunk(value,maxCodePoints,visit){
 if(typeof value!=="string"||!Number.isSafeInteger(maxCodePoints)||maxCodePoints<1||typeof visit!=="function"){
  fail("Unicode chunking requires text, a positive code-point limit and a visitor.","UNICODE_CHUNK_ARGUMENT_INVALID");
 }
 let chunk="",count=0;
 for(const point of value){
  chunk+=point;
  count++;
  if(count===maxCodePoints){
   visit(chunk);
   chunk="";
   count=0;
  }
 }
 if(chunk)visit(chunk);
}
export function evaluateRuntime30StatisticalIndependentHoldout(profile,samples,sourceRows=[]){
 if(!(samples instanceof Map)||!Array.isArray(sourceRows))fail("Independent statistical holdout evaluation requires a sample Map and source metadata.","INDEPENDENT_HOLDOUT_EVALUATION_INVALID");
 const perLanguage=[],missingLanguages=[];
 let correctTop1=0,correctTop3=0,marginTotal=0;
 for(const languageBase of EXPECTED_LANGUAGES){
  const sample=samples.get(languageBase);
  if(typeof sample!=="string"||sample.length===0){missingLanguages.push(languageBase);continue;}
  const ranked=scoreTextWithCharacterNgramProfiles(profile,sample)
   .filter(candidate=>Number.isFinite(candidate.score))
   .sort((left,right)=>right.score-left.score||left.languageBase.localeCompare(right.languageBase));
  if(ranked.length!==30)fail("Independent statistical holdout did not score all 30 profiles for "+languageBase,"INDEPENDENT_HOLDOUT_SCORING_INCOMPLETE");
  const top=ranked[0],runnerUp=ranked[1];
  const rankOfExpectedLanguage=ranked.findIndex(item=>item.languageBase===languageBase)+1;
  const expectedLanguage=ranked.find(item=>item.languageBase===languageBase);
  const strongestAlternative=ranked.find(item=>item.languageBase!==languageBase);
  if(!expectedLanguage||!strongestAlternative)fail("Independent statistical holdout omitted its expected language profile for "+languageBase,"INDEPENDENT_HOLDOUT_SCORING_INCOMPLETE");
  const top1=top.languageBase===languageBase,top3=rankOfExpectedLanguage>0&&rankOfExpectedLanguage<=3;
  const top1ScoreMargin=top.score-runnerUp.score;
  const expectedLanguageScore=expectedLanguage.score;
  const expectedLanguageScoreGap=expectedLanguage.score-strongestAlternative.score;
  if(top1)correctTop1++;
  if(top3)correctTop3++;
  marginTotal+=top1ScoreMargin;
  const source=sourceRows.find(row=>row.languageBase===languageBase&&row.independentHoldout===true);
  perLanguage.push(Object.freeze({
   languageBase,sourceId:source?.sourceId??null,
   holdoutKind:source?.holdoutKind??null,
   sourceType:source?.independentHoldoutSourceType??source?.sourceType??null,
   codePoints:countUnicodeCodePoints(sample),
   predictedTop1:top.languageBase,correctTop1:top1,correctTop3:top3,
   rankOfExpectedLanguage,top1Score:Number(top.score.toFixed(8)),
   runnerUpScore:Number(runnerUp.score.toFixed(8)),
   top1ScoreMargin:Number(top1ScoreMargin.toFixed(8)),
   expectedLanguageScore:Number(expectedLanguageScore.toFixed(8)),
   expectedLanguageScoreGap:Number(expectedLanguageScoreGap.toFixed(8))
  }));
 }
 const evaluated=perLanguage.length;
 return Object.freeze({
  status:missingLanguages.length===0?"complete":"partial",
  scope:"independent-allowlisted-sources-excluded-from-all-training-engines",
  method:"prefer exact-base whole works, then exact-base auxiliary sentence-domain sources, then regional works with a same-locale training partner",
  recordsEvaluated:evaluated,languagesEvaluated:evaluated,
  missingLanguages:Object.freeze(missingLanguages),
  completeLanguageCoverage:missingLanguages.length===0,
  wholeWorkLanguagesEvaluated:perLanguage.filter(row=>row.holdoutKind==="whole-work").length,
  auxiliaryDomainLanguagesEvaluated:perLanguage.filter(row=>row.holdoutKind==="auxiliary-sentence-domain").length,
  completeWholeWorkCoverage:perLanguage.length===30&&perLanguage.every(row=>row.holdoutKind==="whole-work"),
  top1Accuracy:Number((correctTop1/Math.max(1,evaluated)).toFixed(6)),
  top3Recall:Number((correctTop3/Math.max(1,evaluated)).toFixed(6)),
  meanTop1ScoreMargin:Number((marginTotal/Math.max(1,evaluated)).toFixed(8)),
  perLanguage:Object.freeze(perLanguage),
  independentGoldValidation:false,
  rawTextStored:false,rawTextPrinted:false
 });
}

/** Score the interleaved training-only holdout blocks without touching whole-work release holdouts. */
export function evaluateRuntime30StatisticalWithinWorkHoldout(profile,holdoutSamples,options={}){
 const scoringAlpha=options?.alpha??profile?.smoothing?.alpha;
 if(!Number.isFinite(scoringAlpha)||scoringAlpha<=0||scoringAlpha>10)
  fail("Within-work statistical holdout requires a finite additive smoothing alpha in (0,10].","RUNTIME_HOLDOUT_ALPHA_INVALID");

 if(!(holdoutSamples instanceof Map))fail("Within-work statistical evaluation requires a holdout Map.","RUNTIME_HOLDOUT_SAMPLE_INVALID");
 const perLanguage=[],confusionCounts=new Map();
 let holdoutTop1Correct=0,holdoutTop3Correct=0,holdoutRecordsScored=0,top1MarginTotal=0;
 for(const languageBase of EXPECTED_LANGUAGES){
  const heldOutEntries=holdoutSamples.get(languageBase);
  if(!Array.isArray(heldOutEntries)||heldOutEntries.length<4||heldOutEntries.length%4!==0||heldOutEntries.some(entry=>!entry||typeof entry.sourceId!=="string"||typeof entry.text!=="string"||entry.text.length===0)){
   fail("Missing same-work holdout segments for "+languageBase,"RUNTIME_HOLDOUT_SAMPLE_MISSING");
  }
  const weightedScores=new Map();
  let totalHoldoutWeight=0;
  for(const entry of heldOutEntries){
   const weight=countUnicodeCodePoints(entry.text);
   const segmentScores=scoreTextWithCharacterNgramProfiles(profile,entry.text,{alpha:scoringAlpha})
    .filter(candidate=>Number.isFinite(candidate.score));
   if(segmentScores.length!==EXPECTED_LANGUAGES.length)fail("Holdout scorer did not rank all 30 language profiles for "+languageBase,"RUNTIME_HOLDOUT_SCORING_INCOMPLETE");
   for(const candidate of segmentScores){
    weightedScores.set(candidate.languageBase,(weightedScores.get(candidate.languageBase)??0)+candidate.score*weight);
   }
   totalHoldoutWeight+=weight;
  }
  const ranked=[...weightedScores.entries()]
   .map(([tag,weightedScore])=>({languageBase:tag,score:weightedScore/totalHoldoutWeight}))
   .sort((left,right)=>right.score-left.score||left.languageBase.localeCompare(right.languageBase));
  if(ranked.length!==EXPECTED_LANGUAGES.length||!Number.isFinite(totalHoldoutWeight)||totalHoldoutWeight===0){
   fail("Holdout scorer did not rank all 30 language profiles for "+languageBase,"RUNTIME_HOLDOUT_SCORING_INCOMPLETE");
  }
  const top=ranked[0],runnerUp=ranked[1],expected=ranked.find(candidate=>candidate.languageBase===languageBase);
  const strongestAlternative=ranked.find(candidate=>candidate.languageBase!==languageBase);
  if(!top||!runnerUp||!expected||!strongestAlternative)fail("Holdout ranking omitted a required language score for "+languageBase,"RUNTIME_HOLDOUT_SCORING_INCOMPLETE");
  const top1=top.languageBase===languageBase,top3=ranked.slice(0,3).some(candidate=>candidate.languageBase===languageBase);
  const top1Margin=top.score-runnerUp.score;
  const expectedLanguageScoreGap=expected.score-strongestAlternative.score;
  if(!Number.isFinite(top1Margin)||!Number.isFinite(expectedLanguageScoreGap))fail("Holdout ranking margins are invalid for "+languageBase,"RUNTIME_HOLDOUT_MARGIN_INVALID");
  if(top1)holdoutTop1Correct++;
  if(top3)holdoutTop3Correct++;
  holdoutRecordsScored++;
  top1MarginTotal+=top1Margin;
  const confusionKey=languageBase+"->"+top.languageBase;
  confusionCounts.set(confusionKey,(confusionCounts.get(confusionKey)??0)+1);
  perLanguage.push(Object.freeze({
   languageBase,predictedTop1:top.languageBase,rankedTop1:top.languageBase,correctTop1:top1,correctTop3:top3,
   rankOfExpectedLanguage:ranked.findIndex(candidate=>candidate.languageBase===languageBase)+1,
   top1Score:Number(top.score.toFixed(8)),runnerUpScore:Number(runnerUp.score.toFixed(8)),
   top1ScoreMargin:Number(top1Margin.toFixed(8)),
   expectedLanguageScore:Number(expected.score.toFixed(8)),
   expectedLanguageScoreGap:Number(expectedLanguageScoreGap.toFixed(8))
  }));
 }
 return Object.freeze({
  status:holdoutRecordsScored===EXPECTED_LANGUAGES.length?"complete":"partial",
  method:"interleaved-16-contiguous-blocks-reserving-every-fourth-block-with-boundary-preservation",
  scoringAlpha,
  scope:"same-source interleaved internal holdout; training-only model selection diagnostic, not independent release gold",
  scoreInterpretation:"expected-language log-likelihood gap is expected profile score minus the strongest alternative; positive means the expected profile is preferred",
  recordsEvaluated:holdoutRecordsScored,
  languagesEvaluated:perLanguage.length,
  top1Accuracy:Number((holdoutTop1Correct/Math.max(1,holdoutRecordsScored)).toFixed(6)),
  top3Recall:Number((holdoutTop3Correct/Math.max(1,holdoutRecordsScored)).toFixed(6)),
  meanTop1ScoreMargin:Number((top1MarginTotal/Math.max(1,holdoutRecordsScored)).toFixed(8)),
  confusionPairs:[...confusionCounts.entries()].map(([pair,count])=>{
   const [expectedLanguage,predictedLanguage]=pair.split("->");
   return {expectedLanguage,predictedLanguage,count};
  }).sort((left,right)=>left.expectedLanguage.localeCompare(right.expectedLanguage)||left.predictedLanguage.localeCompare(right.predictedLanguage)),
  perLanguage:Object.freeze(perLanguage),
  independentGoldValidation:false,
  languageAssignmentCount:0,
  rawTextStored:false,
  rawTextPrinted:false
 });
}

/**
 * Calibrate only the statistical scorer's additive smoothing on the internal,
 * same-source interleaved holdout. The independent whole-work holdout is never
 * passed to this selector and remains a release-only evaluation.
 *
 * An alternative alpha is eligible only when none of the 30 language rows
 * regresses on classification, top-1 margin, expected-language score or gap.
 */
export function selectRuntime30StatisticalScoringAlphaUsingInternalHoldout({
 profile,
 baselineEvaluation,
 candidateAlphas=RUNTIME30_STATISTICAL_ALPHA_CANDIDATES,
 evaluateAlpha,
 tolerance=1e-10,
}={}){
 const invalid=(message)=>fail(message,"STATISTICAL_ALPHA_SELECTION_INVALID");
 const currentAlpha=profile?.smoothing?.alpha;
 if(!profile||profile.smoothing?.method!=="additive"||
    !Number.isFinite(currentAlpha)||currentAlpha<=0||currentAlpha>10||
    !Array.isArray(profile.languages)||profile.languages.length!==EXPECTED_LANGUAGES.length||
    typeof evaluateAlpha!=="function"||
    !Array.isArray(candidateAlphas)||candidateAlphas.length===0||candidateAlphas.length>12||
    candidateAlphas.some(alpha=>!Number.isFinite(alpha)||alpha<=0||alpha>10)||
    new Set(candidateAlphas).size!==candidateAlphas.length||
    !Number.isFinite(tolerance)||tolerance<0||tolerance>1e-3){
  invalid("Statistical alpha calibration requires a valid 30-language profile, unique bounded candidates and an internal evaluator.");
 }
 const profileTags=profile.languages.map(language=>language?.languageBase);
 if(new Set(profileTags).size!==EXPECTED_LANGUAGES.length||
    EXPECTED_LANGUAGES.some(tag=>!profileTags.includes(tag))){
  invalid("Statistical alpha calibration requires every canonical base language exactly once.");
 }
 const readRows=(evaluation,label)=>{
  const rows=evaluation?.perLanguage;
  if(!Array.isArray(rows)||rows.length!==EXPECTED_LANGUAGES.length){
   invalid(label+" must contain exactly 30 internal holdout language rows.");
  }
  const map=new Map();
  for(const row of rows){
   if(!row||!EXPECTED_LANGUAGES.includes(row.languageBase)||map.has(row.languageBase)||
      typeof row.correctTop1!=="boolean"||typeof row.correctTop3!=="boolean"||
      !Number.isFinite(row.top1ScoreMargin)||!Number.isFinite(row.expectedLanguageScore)||
      !Number.isFinite(row.expectedLanguageScoreGap)){
    invalid(label+" contains missing, duplicate or non-finite per-language metrics.");
   }
   map.set(row.languageBase,row);
  }
  return map;
 };
 const baselineRows=readRows(baselineEvaluation,"Baseline-alpha internal holdout");
 if(baselineEvaluation.scoringAlpha!==undefined&&baselineEvaluation.scoringAlpha!==currentAlpha){
  invalid("Baseline-alpha evaluation does not use the profile's stored smoothing alpha.");
 }
 const metrics=["correctTop1","correctTop3","top1ScoreMargin","expectedLanguageScore","expectedLanguageScoreGap"];
 const mean=(rows,key)=>rows.reduce((sum,row)=>sum+Number(row[key]),0)/rows.length;
 const baselineArray=EXPECTED_LANGUAGES.map(tag=>baselineRows.get(tag));
 const baselineSummary={
  meanTop1ScoreMargin:mean(baselineArray,"top1ScoreMargin"),
  meanExpectedLanguageScore:mean(baselineArray,"expectedLanguageScore"),
  meanExpectedLanguageScoreGap:mean(baselineArray,"expectedLanguageScoreGap"),
  top1Accuracy:mean(baselineArray.map(row=>({...row,correctTop1:Number(row.correctTop1)})),"correctTop1"),
  top3Recall:mean(baselineArray.map(row=>({...row,correctTop3:Number(row.correctTop3)})),"correctTop3"),
 };
 const candidates=[...new Set([currentAlpha,...candidateAlphas])].sort((a,b)=>a-b);
 const evaluations=[];
 for(const alpha of candidates){
  const evaluation=alpha===currentAlpha?baselineEvaluation:evaluateAlpha(alpha);
  const candidateRows=readRows(evaluation,"Candidate-alpha internal holdout");
  if(evaluation.scoringAlpha!==undefined&&evaluation.scoringAlpha!==alpha){
   invalid("Candidate-alpha evaluator returned a mismatched smoothing alpha.");
  }
  const regressions=[];
  let improvedMetrics=0;
  for(const languageTag of EXPECTED_LANGUAGES){
   const before=baselineRows.get(languageTag);
   const after=candidateRows.get(languageTag);
   for(const metric of metrics){
    const beforeValue=before[metric],afterValue=after[metric];
    if(metric==="correctTop1"||metric==="correctTop3"){
     if(beforeValue===true&&afterValue===false){
      regressions.push({languageTag,metric,before:beforeValue,after:afterValue});
     }else if(beforeValue===false&&afterValue===true)improvedMetrics++;
    }else{
     const delta=afterValue-beforeValue;
     if(delta < -tolerance)regressions.push({languageTag,metric,before:beforeValue,after:afterValue,delta});
     else if(delta > tolerance)improvedMetrics++;
    }
   }
  }
  const rows=EXPECTED_LANGUAGES.map(tag=>candidateRows.get(tag));
  const summary={
   meanTop1ScoreMargin:mean(rows,"top1ScoreMargin"),
   meanExpectedLanguageScore:mean(rows,"expectedLanguageScore"),
   meanExpectedLanguageScoreGap:mean(rows,"expectedLanguageScoreGap"),
   top1Accuracy:mean(rows.map(row=>({...row,correctTop1:Number(row.correctTop1)})),"correctTop1"),
   top3Recall:mean(rows.map(row=>({...row,correctTop3:Number(row.correctTop3)})),"correctTop3"),
  };
  const primaryImprovement=
   summary.meanTop1ScoreMargin>baselineSummary.meanTop1ScoreMargin+tolerance||
   summary.meanExpectedLanguageScoreGap>baselineSummary.meanExpectedLanguageScoreGap+tolerance;
  evaluations.push({
   alpha,
   evaluation,
   summary,
   regressionCount:regressions.length,
   regressions,
   improvedMetrics,
   eligible:alpha===currentAlpha||(regressions.length===0&&improvedMetrics>0&&primaryImprovement),
  });
 }
 const eligible=evaluations.filter(item=>item.alpha!==currentAlpha&&item.eligible);
 eligible.sort((left,right)=>
  right.summary.meanTop1ScoreMargin-left.summary.meanTop1ScoreMargin||
  right.summary.meanExpectedLanguageScoreGap-left.summary.meanExpectedLanguageScoreGap||
  right.summary.meanExpectedLanguageScore-left.summary.meanExpectedLanguageScore||
  left.alpha-right.alpha
 );
 const selected=eligible[0]??evaluations.find(item=>item.alpha===currentAlpha);
 const changed=selected.alpha!==currentAlpha;
 return Object.freeze({
  status:changed?"alternative-alpha-selected-without-internal-regression":"baseline-alpha-retained",
  selectionScope:"same-source-interleaved-internal-holdout-only",
  independentWholeWorkHoldoutUsedForSelection:false,
  languagesCompared:EXPECTED_LANGUAGES.length,
  baselineAlpha:currentAlpha,
  selectedAlpha:selected.alpha,
  changed,
  baselineSummary:Object.freeze(baselineSummary),
  selectedSummary:Object.freeze(selected.summary),
  candidateResults:Object.freeze(evaluations.map(item=>Object.freeze({
   alpha:item.alpha,
   eligible:item.eligible,
   regressionCount:item.regressionCount,
   improvedMetrics:item.improvedMetrics,
   summary:Object.freeze(item.summary),
  }))),
  evaluation:selected.evaluation,
 });
}

function sourceMetadata(source,acquired){
 return {
  languageBase:source.languageBase,
  iso6393:source.iso6393,
  languageName:source.languageName,
  locale:source.locale??source.expectedLanguage??source.languageBase,
  sourceId:source.sourceId,
  title:acquired.title??source.title,
  author:acquired.author??source.author,
  sourceRepo:source.sourceRepo??null,
  sourceCardUrl:source.sourceCardUrl??null,
  licenseProofUrl:acquired.licenseProofUrl??source.licenseProofUrl??null,
  sourceVariety:source.sourceVariety??null,
  repositoryBookTitle:source.repositoryBookTitle??null,
  segmentTitle:source.segmentTitle??null,
  firstPublication:source.firstPublication??null,
  firstPublicationDate:source.firstPublicationDate??null,
  publicationProofUrl:source.publicationProofUrl??null,
  authorDeathYear:source.authorDeathYear??null,
  sourceType:source.sourceType,
  workLicense:source.workLicense,
  collectionLicense:source.collectionLicense??null,
  jurisdiction:source.rightsJurisdiction,
  sourceUrl:acquired.sourceUrl,
  rightsProofUrl:acquired.proofUrl,
  sourceProofUrl:acquired.sourceProofUrl??source.sourceProofUrl??null,
  sentencePolicyUrl:acquired.sentencePolicyUrl??source.sentencePolicyUrl??null,
  termsProofUrl:acquired.termsProofUrl??source.termsProofUrl??null,
  acquiredAtUtc:acquired.acquiredAtUtc??null,
  sourceVersion:acquired.sourceVersion??null,
  sourceCommit:acquired.sourceCommit??source.sourceCommit??null,
  sourcePath:acquired.sourcePath??source.path??null,
  sourceEbookId:acquired.sourceEbookId??source.ebookId??null,
  sourceBlobSha1:acquired?.sourceBlobSha1??source.blobSha??null,
  sourceBlobSha256:acquired?.sourceBlobSha256??source.blobSha256??null,
  additionalRightsEvidence:acquired.additionalRightsEvidence??null,
  sourceReleaseDate:source.releaseDate??null,
  sourceLastUpdateDate:source.lastUpdateDate??null,
  rawSourceSha256:acquired.rawSha256,
  normalizedTextSha256:acquired.textSha256,
  sampleSha256:acquired.sampleSha256,
  rawSourceBytes:acquired.rawBytes,
  sampledCodePoints:acquired.sampledCodePoints,
  trainingCodePoints:acquired.trainingCodePoints,
  holdoutCodePoints:acquired.holdoutCodePoints,
  independentHoldout:acquired.independentHoldout===true,
  holdoutKind:acquired.holdoutKind??"within-source-internal",
  ocr:acquired.ocr??null
 };
}
/**
 * Canonical source identity is independent of the sampled code-point budget.
 * It binds the immutable upstream version, full normalized-text digest, locale,
 * exact rights/jurisdiction and source-level provenance. sampleSha256 remains a
 * separate audit field and must never be used as the source identity.
 */
export function createRuntime30TrainingSourceVersionId(source){
 if(!source||typeof source.sourceId!=="string"||source.sourceId.length===0||
    typeof source.sourceVersion!=="string"||source.sourceVersion.length===0||
    typeof source.languageBase!=="string"||typeof source.locale!=="string"||
    typeof source.sourceType!=="string"||typeof source.workLicense!=="string"||source.workLicense.length===0||
    typeof source.jurisdiction!=="string"||source.jurisdiction.length===0||
    typeof source.normalizedTextSha256!=="string"||!/^[a-f0-9]{64}$/iu.test(source.normalizedTextSha256)){
  fail("Stable source identity requires source ID, immutable source version, normalized-content SHA-256 and explicit rights metadata.","SOURCE_VERSION_IDENTITY_INVALID");
 }
 const identity=[
  "runtime30-source-version/2",
  source.sourceId,source.languageBase,source.locale,source.sourceType,
  source.sourceVersion,source.normalizedTextSha256.toLowerCase(),
  source.workLicense,source.collectionLicense??null,source.jurisdiction,
  source.sourceCommit??null,source.sourcePath??null,source.sourceEbookId??null,
  source.sourceBlobSha1??null,source.sourceBlobSha256??null,
  source.segmentTitle??null,source.firstPublicationDate??null,source.publicationProofUrl??null,
  source.rightsProofUrl??null,source.sourceProofUrl??null
 ];
 return source.sourceId+"@"+sha256(JSON.stringify(identity)).slice(0,32);
}

export function buildRuntime30EngineSourcePartition({
 sourceRows,
 statisticalDocuments,
 neuralDocuments,
 specialistDocuments,
 variantNeuralDocuments=[],
 variantSpecialistDocuments=[],
 independentHoldoutSourceVersions=new Set()
}={}){
 if(!Array.isArray(sourceRows)||!Array.isArray(statisticalDocuments)||
    !Array.isArray(neuralDocuments)||!Array.isArray(specialistDocuments)||
    !Array.isArray(variantNeuralDocuments)||!Array.isArray(variantSpecialistDocuments)||
    !(independentHoldoutSourceVersions instanceof Set)){
  fail("Engine-specific source partition requires source rows, document arrays and the independent holdout set.","RUNTIME30_ENGINE_SOURCE_PARTITION_INVALID");
 }
 const rowsByVersion=new Map();
 for(const row of sourceRows){
  const sourceVersionId=createRuntime30TrainingSourceVersionId(row);
  if(rowsByVersion.has(sourceVersionId)){
   fail("Source ledger contains a duplicate immutable source version.","RUNTIME30_ENGINE_SOURCE_PARTITION_INVALID");
  }
  rowsByVersion.set(sourceVersionId,row);
 }
 const collect=(documents,label)=>{
  const versions=new Set();
  for(const document of documents){
   if(!document||typeof document.sourceId!=="string"||document.sourceId.length===0){
    fail(label+" contains a missing source-version identity.","RUNTIME30_ENGINE_SOURCE_PARTITION_INVALID");
   }
   const sourceRow=rowsByVersion.get(document.sourceId);
   if(!sourceRow){
    fail(label+" references a source version missing from the authorized master ledger.","RUNTIME30_ENGINE_SOURCE_PARTITION_MISMATCH");
   }
   const resolution=resolveLanguageTag(document.languageTag);
   if(resolution.status!=="catalogued"||
      resolution.canonicalTag!==document.languageTag||
      resolution.baseLanguage!==sourceRow.languageBase){
    fail(label+" contains a language tag that does not match its authorized source language.","RUNTIME30_ENGINE_SOURCE_LANGUAGE_MISMATCH");
   }
   versions.add(document.sourceId);
  }
  return versions;
 };
 const statistical=collect(statisticalDocuments,"Statistical documents");
 const neural=collect([...neuralDocuments,...variantNeuralDocuments],"Neural documents");
 const specialist=collect([...specialistDocuments,...variantSpecialistDocuments],"Specialist documents");
 const used=new Set([...statistical,...neural,...specialist]);
 const heldoutLeaks=[...used].filter(sourceVersionId=>independentHoldoutSourceVersions.has(sourceVersionId));
 if(heldoutLeaks.length>0){
  fail("A complete-work holdout source entered one or more engine-specific training partitions.","INDEPENDENT_HOLDOUT_TRAINING_LEAKAGE");
 }
 const missingSourceRows=[...used].filter(sourceVersionId=>!rowsByVersion.has(sourceVersionId));
 if(missingSourceRows.length>0){
  fail("An engine training source is missing its authorized source-ledger row.","RUNTIME30_ENGINE_SOURCE_PARTITION_MISMATCH");
 }
 const ordered=set=>Object.freeze([...set].sort());
 const same=(left,right)=>left.size===right.size&&[...left].every(value=>right.has(value));
 const trainingSourceRows=Object.freeze([...used].sort().map(sourceVersionId=>rowsByVersion.get(sourceVersionId)));
 return Object.freeze({
  trainingSourceRows,
  sourceVersionIds:ordered(used),
  statisticalSourceVersionIds:ordered(statistical),
  neuralSourceVersionIds:ordered(neural),
  specialistSourceVersionIds:ordered(specialist),
  heldoutTrainingLeakCount:0,
  engineTrainingSourceSetsIdentical:same(statistical,neural)&&same(neural,specialist),
  engineTrainingSourceSetsIndependent:true
 });
}
export function migrateRuntime30PrivateCheckpointBundleSourceVersionIds(bundle){
 const unchanged=Object.freeze({bundle,migrated:false,remappedCount:0,status:"not-needed"});
 if(!bundle||bundle.schema!=="runtime30-private-checkpoint-bundle/1"||
    !Array.isArray(bundle.sourceLedger)||!bundle.neuralCheckpoint||
    !Array.isArray(bundle.neuralCheckpoint.sourceIds)||
    !bundle.statisticalProfile||!Array.isArray(bundle.statisticalProfile.languages)){
  return unchanged;
 }
 const oldToStable=new Map(),stableIds=new Set();
 try{
  for(const row of bundle.sourceLedger){
   if(!row||typeof row.sourceVersionId!=="string"||!row.sourceVersionId||
      typeof row.sourceId!=="string"||!row.sourceId){
    return Object.freeze({...unchanged,status:"legacy-ledger-incomplete"});
   }
   const stableId=createRuntime30TrainingSourceVersionId(row);
   if(oldToStable.has(row.sourceVersionId)||stableIds.has(stableId)){
    return Object.freeze({...unchanged,status:"legacy-ledger-duplicate"});
   }
   oldToStable.set(row.sourceVersionId,stableId);
   stableIds.add(stableId);
  }
  const remap=(id)=>{
   const mapped=oldToStable.get(id);
   if(!mapped)throw new Error("Checkpoint source ID is missing from its provenance ledger.");
   return mapped;
  };
  const neuralSourceIds=bundle.neuralCheckpoint.sourceIds.map(remap).sort();
  const statisticalLanguages=bundle.statisticalProfile.languages.map(language=>Object.freeze({
   ...language,
   sources:Object.freeze((language.sources??[]).map(remap).sort())
  }));
  const sourceLedger=bundle.sourceLedger.map(row=>Object.freeze({
   ...row,
   sourceVersionId:remap(row.sourceVersionId)
  })).sort((a,b)=>a.sourceVersionId.localeCompare(b.sourceVersionId));
  const migratedBundle=Object.freeze({
   ...bundle,
   sourceVersionIdPolicy:"runtime30-source-version/2",
   sourceLedger:Object.freeze(sourceLedger),
   neuralCheckpoint:Object.freeze({
    ...bundle.neuralCheckpoint,
    sourceIds:Object.freeze(neuralSourceIds)
   }),
   statisticalProfile:Object.freeze({
    ...bundle.statisticalProfile,
    languages:Object.freeze(statisticalLanguages)
   })
  });
  const remappedCount=[...oldToStable.entries()].filter(([oldId,newId])=>oldId!==newId).length;
  return Object.freeze({
   bundle:migratedBundle,
   migrated:remappedCount>0,
   remappedCount,
   status:remappedCount>0?"migrated-sample-fingerprint-to-stable-source-identity":"already-stable"
  });
 }catch{
  return Object.freeze({...unchanged,status:"legacy-source-identity-migration-rejected"});
 }
}
/**
 * Regional neural training must scale with the number of independently
 * allowlisted locale sources. A fixed 4k budget starves each locale when
 * several exact-variant corpora are present.
 */
export function resolveRuntime30VariantNeuralCodePointBudget(maxCodePoints,sourceCount){
 if(!Number.isSafeInteger(maxCodePoints)||maxCodePoints<MIN_CODE_POINTS||maxCodePoints>MAX_TRAINING_CODE_POINTS||
    !Number.isSafeInteger(sourceCount)||sourceCount<0){
  fail("Variant neural budget requires a valid per-source sample limit and non-negative source count.","INVALID_ARGUMENT");
 }
 if(sourceCount===0)return 0;
 return Math.min(24_000,Math.max(8_000,maxCodePoints*sourceCount));
}
/**
 * Produce an auditable, text-free breakdown of exact-locale neural samples.
 * A source may contribute several interleaved blocks, but counts once per locale.
 */
export function summarizeRuntime30VariantNeuralDocuments(documents){
 if(!Array.isArray(documents))fail("Variant neural summary requires a document array.","INVALID_ARGUMENT");
 const locales=new Map();
 for(const document of documents){
  if(!document||typeof document.languageTag!=="string"||typeof document.sourceId!=="string"||!document.sourceId||
     typeof document.text!=="string"||document.text.length===0){
   fail("Variant neural summary received a malformed training document.","INVALID_ARGUMENT");
  }
  const resolution=resolveLanguageTag(document.languageTag);
  if(resolution.status!=="catalogued"||resolution.canonicalTag!==document.languageTag||!resolution.isVariant){
   fail("Variant neural summary accepts only exact catalogued regional tags.","INVALID_ARGUMENT");
  }
  const entry=locales.get(document.languageTag)??{sources:new Set(),documentCount:0,codePointsUsed:0};
  entry.sources.add(document.sourceId);
  entry.documentCount++;
  entry.codePointsUsed+=countUnicodeCodePoints(document.text);
  locales.set(document.languageTag,entry);
 }
 return Object.freeze([...locales.entries()]
  .sort(([left],[right])=>left.localeCompare(right))
  .map(([languageTag,entry])=>Object.freeze({
   languageTag,
   sourceCount:entry.sources.size,
   documentCount:entry.documentCount,
   codePointsUsed:entry.codePointsUsed
  })));
}
export function capRuntime30NeuralTrainingDocuments(documents,maxCodePointBudget,options={}){
 if(!Array.isArray(documents)||documents.length===0||!Number.isSafeInteger(maxCodePointBudget)||maxCodePointBudget<1){
  fail("Neural sampling requires documents and a positive integer code-point budget.","NEURAL_SAMPLING_INVALID");
 }
 // Balance by language and work, but choose only whole grapheme clusters.
 // The budget remains measured in code points; a slightly smaller window is
 // preferable to cutting combining, Indic, Thai or emoji grapheme sequences.
 const byLanguage=new Map();
 const sourceLanguage=new Map();
 for(const document of documents){
  if(!document||typeof document.languageTag!=="string"||!document.languageTag||
     typeof document.sourceId!=="string"||!document.sourceId||
     typeof document.text!=="string"||document.text.length===0){
   fail("Neural sampling received a malformed language/source document.","NEURAL_SAMPLING_INVALID");
  }
  const previousLanguage=sourceLanguage.get(document.sourceId);
  if(previousLanguage!==undefined&&previousLanguage!==document.languageTag){
   fail("A neural source ID cannot be assigned to multiple language tags.","NEURAL_SAMPLING_SOURCE_LANGUAGE_CONFLICT");
  }
  sourceLanguage.set(document.sourceId,document.languageTag);
  const sources=byLanguage.get(document.languageTag)??new Map();
  const sourceDocuments=sources.get(document.sourceId)??[];
  sourceDocuments.push(document);
  sources.set(document.sourceId,sourceDocuments);
  byLanguage.set(document.languageTag,sources);
 }
 const compare=(left,right)=>left<right?-1:left>right?1:0;
 const languageTags=[...byLanguage.keys()].sort(compare);
 const minimumBudget=languageTags.reduce((sum,tag)=>sum+byLanguage.get(tag).size*2,0);
 if(maxCodePointBudget<minimumBudget){
  fail("Neural training budget cannot reserve two code points per source while keeping every language represented.","NEURAL_TRAINING_CAPACITY_EXHAUSTED");
 }
 const perLanguageBudget=Math.floor(maxCodePointBudget/languageTags.length);
 const configuredWeights=options?.languageWeights??{};
 if(!configuredWeights||typeof configuredWeights!=="object"||Array.isArray(configuredWeights)){
  fail("Neural language weights must be a plain language-to-number map.","NEURAL_SAMPLING_INVALID_WEIGHTS");
 }
 const weights=new Map(languageTags.map(tag=>{
  const weight=Object.hasOwn(configuredWeights,tag)?configuredWeights[tag]:1;
  if(typeof weight!=="number"||!Number.isFinite(weight)||weight<=0){
   fail("Neural language weights must be finite positive numbers.","NEURAL_SAMPLING_INVALID_WEIGHTS");
  }
  return [tag,weight];
 }));
 const totalWeight=[...weights.values()].reduce((sum,value)=>sum+value,0);
 const allocations=new Map();
 const fractional=[];
 let allocated=0;
 for(const tag of languageTags){
  const exact=maxCodePointBudget*weights.get(tag)/totalWeight;
  const base=Math.floor(exact);
  allocations.set(tag,base);
  allocated+=base;
  fractional.push({tag,remainder:exact-base});
 }
 fractional.sort((a,b)=>b.remainder-a.remainder||compare(a.tag,b.tag));
 for(let index=0;index<maxCodePointBudget-allocated;index++){
  const item=fractional[index];
  if(item)allocations.set(item.tag,allocations.get(item.tag)+1);
 }
 // Largest-remainder rounding must keep equally weighted language budgets within one code point.
 const tagsByWeight=new Map();
 for(const tag of languageTags){
  const weight=weights.get(tag);
  const group=tagsByWeight.get(weight)??[];
  group.push(tag);
  tagsByWeight.set(weight,group);
 }
 for(const tags of tagsByWeight.values()){
  if(tags.length<2)continue;
  const values=tags.map(tag=>allocations.get(tag));
  if(Math.max(...values)-Math.min(...values)>1){
   fail("Equally weighted languages must receive budgets differing by at most one rounded code point.","NEURAL_SAMPLING_WEIGHT_ROUNDING_INVALID");
  }
 }
 for(const tag of languageTags){
  if(allocations.get(tag)<byLanguage.get(tag).size*2){
   fail("Weighted neural budget cannot reserve two code points per source while keeping every language represented.","NEURAL_TRAINING_CAPACITY_EXHAUSTED");
  }
 }
 const perLanguageBudgetByTag=Object.freeze(Object.fromEntries(languageTags.map(tag=>[tag,allocations.get(tag)])));
 const selected=[];
 let codePointsUsed=0,graphemesUsed=0;
 for(let languageIndex=0;languageIndex<languageTags.length;languageIndex++){
  const languageTag=languageTags[languageIndex];
  const sources=byLanguage.get(languageTag);
  const sourceIds=[...sources.keys()].sort(compare);
  const languageBudget=allocations.get(languageTag);
  const perSourceBase=Math.floor(languageBudget/sourceIds.length);
  const sourceRemainder=languageBudget%sourceIds.length;
  if(perSourceBase<2)fail("Language-balanced neural budget cannot represent every source version.","NEURAL_TRAINING_CAPACITY_EXHAUSTED");
  for(let sourceIndex=0;sourceIndex<sourceIds.length;sourceIndex++){
   const sourceId=sourceIds[sourceIndex];
   const sourceDocuments=sources.get(sourceId);
   const sourceBudget=perSourceBase+(sourceIndex<sourceRemainder?1:0);
   const sourceStart=selected.length;
   const perDocumentBase=Math.floor(sourceBudget/sourceDocuments.length);
   const documentRemainder=sourceBudget%sourceDocuments.length;
   for(let documentIndex=0;documentIndex<sourceDocuments.length;documentIndex++){
    const document=sourceDocuments[documentIndex];
    const {segmentation,codePointPrefix}=createRuntime30GraphemeIndex(document.text);
    const pointCount=segmentation.codePointCount;
    const documentBudget=perDocumentBase+(documentIndex<documentRemainder?1:0);
    const targetBudget=Math.min(pointCount,documentBudget);
    if(targetBudget<2||segmentation.graphemeCount===0)continue;
    let bestStart=0,bestEnd=0,bestUsed=0,bestCenterDistance=Number.POSITIVE_INFINITY;
    let movingEnd=0;
    for(let startCluster=0;startCluster<segmentation.graphemeCount;startCluster++){
     if(movingEnd<startCluster)movingEnd=startCluster;
     while(movingEnd<segmentation.graphemeCount&&
           (codePointPrefix[movingEnd+1]??0)-(codePointPrefix[startCluster]??0)<=targetBudget){
      movingEnd++;
     }
     const used=(codePointPrefix[movingEnd]??0)-(codePointPrefix[startCluster]??0);
     const centerDistance=Math.abs(
      ((codePointPrefix[startCluster]??0)+(codePointPrefix[movingEnd]??0))/2-pointCount/2
     );
     if(used>bestUsed||(used===bestUsed&&used>0&&centerDistance<bestCenterDistance)){
      bestStart=startCluster;bestEnd=movingEnd;bestUsed=used;bestCenterDistance=centerDistance;
     }
    }
    if(bestUsed<2)continue;
    const utf16Start=segmentation.boundariesUtf16[bestStart]??0;
    const utf16End=segmentation.boundariesUtf16[bestEnd]??utf16Start;
    const text=document.text.slice(utf16Start,utf16End);
    const selectedSegmentation=segmentExtendedGraphemes(text,bestEnd-bestStart);
    if(countUnicodeCodePoints(text)!==bestUsed||!selectedSegmentation||
       selectedSegmentation.graphemeCount!==bestEnd-bestStart){
     fail("Neural sampling split an extended grapheme or selected an inconsistent Unicode window.","NEURAL_SAMPLING_GRAPHEME_BOUNDARY");
    }
    selected.push({...document,text});
    codePointsUsed+=bestUsed;
    graphemesUsed+=selectedSegmentation.graphemeCount;
   }
   if(selected.length===sourceStart){
    fail("Neural sampling omitted a new source version.","NEURAL_SAMPLING_SOURCE_DROPPED");
   }
  }
 }
 if(codePointsUsed>maxCodePointBudget)fail("Language-balanced neural sampling exceeded its cumulative code-point budget.","NEURAL_SAMPLING_BUDGET_EXCEEDED");
 return Object.freeze({
  documents:selected,
  sourceCount:sourceLanguage.size,
  languageCount:languageTags.length,
  codePointsUsed,
  graphemesUsed,
  perLanguageBudget,
  perLanguageBudgetByTag
 });
}
export async function writePrivateFilesTransaction(entries,overwrite=false,dependencies={}){
 if(!Array.isArray(entries)||entries.length===0||entries.some(item=>!item||typeof item.target!=="string"||!item.target||typeof item.content!=="string"))
  fail("Private output transaction requires non-empty target/content entries.","OUTPUT_TRANSACTION_INVALID");
 const targets=entries.map(item=>path.resolve(item.target));
 if(new Set(targets).size!==targets.length)fail("Private output transaction contains duplicate targets.","OUTPUT_PATH_COLLISION");
 const fs={
  access:dependencies.accessImpl??access,
  lstat:dependencies.lstatImpl??(await import("node:fs/promises")).lstat,
  mkdir:dependencies.mkdirImpl??mkdir,
  rename:dependencies.renameImpl??rename,
  rm:dependencies.rmImpl??rm,
  writeFile:dependencies.writeFileImpl??writeFile
 };
 const staged=[],backups=[],committed=[];
 const token=process.pid+"-"+Date.now()+"-"+Math.random().toString(16).slice(2);
 try{
  for(let index=0;index<entries.length;index++){
   const target=targets[index],directory=path.dirname(target);
   await fs.mkdir(directory,{recursive:true,mode:0o700});
   const directoryStat=await fs.lstat(directory);
   if(!directoryStat.isDirectory()||directoryStat.isSymbolicLink())fail("Private output directory is not a real directory.","OUTPUT_DIRECTORY_INVALID");
   let existing=null;
   try{existing=await fs.lstat(target);}catch(error){if(error?.code!=="ENOENT")throw error;}
   if(existing){
    if(existing.isSymbolicLink()||!existing.isFile())fail("Private output target must be a regular non-symlink file.","OUTPUT_TARGET_INVALID");
    if(!overwrite)fail("Output already exists; use --overwrite.","OUTPUT_ALREADY_EXISTS");
   }
   const temporary=target+".tmp-"+token+"-"+index;
   staged.push({target,temporary,hadOriginal:Boolean(existing),backup:target+".bak-"+token+"-"+index});
   await fs.writeFile(temporary,entries[index].content,{encoding:"utf8",flag:"wx",mode:0o600});
  }
  for(const item of staged){
   if(item.hadOriginal){await fs.rename(item.target,item.backup);backups.push(item);}
  }
  for(const item of staged){await fs.rename(item.temporary,item.target);committed.push(item);}
  // Backup cleanup is best-effort after the new bundle is committed. A cleanup
  // failure must never trigger rollback after an earlier backup was deleted.
  for(const item of backups)await fs.rm(item.backup,{force:true}).catch(()=>{});
  return Object.freeze(targets);
 }catch(error){
  for(const item of committed.reverse())await fs.rm(item.target,{force:true}).catch(()=>{});
  for(const item of backups.reverse()){
   try{await fs.rename(item.backup,item.target);}catch(restoreError){error.restoreError=restoreError;}
  }
  throw error;
 }finally{
  for(const item of staged){
   await fs.rm(item.temporary,{force:true}).catch(()=>{});
   // If restoration failed, leave its backup in place for manual recovery.
  }
 }
}
export function selectRuntime30AdapterCalibrationHoldoutDocuments(documents,baselineSourceIds,updatedLanguageTags){
 const invalid=message=>{throw Object.assign(new Error(message),{code:"NEURAL_ADAPTER_HOLDOUT_NEW_SOURCE_MISSING"});};
 if(!Array.isArray(documents)||!(baselineSourceIds instanceof Set)||!Array.isArray(updatedLanguageTags)||updatedLanguageTags.length===0){
  invalid("Adapter calibration requires internal holdout documents, baseline provenance and updated language tags.");
 }
 if([...baselineSourceIds].some(sourceId=>typeof sourceId!=="string"||sourceId.trim().length===0)){
  invalid("Baseline checkpoint provenance contains an invalid source ID.");
 }
 const updated=new Set(updatedLanguageTags);
 if(updated.size!==updatedLanguageTags.length||updatedLanguageTags.some(tag=>typeof tag!=="string"||tag.trim().length===0)){
  invalid("Adapter calibration updated language tags must be unique non-empty strings.");
 }
 if(documents.some(document=>!document||typeof document.sourceId!=="string"||document.sourceId.trim().length===0||
    typeof document.languageTag!=="string"||document.languageTag.trim().length===0||typeof document.text!=="string"||document.text.length===0)){
  invalid("Adapter calibration holdout contains malformed internal documents.");
 }
 const selected=documents.filter(document=>updated.has(document.languageTag)&&!baselineSourceIds.has(document.sourceId));
 const covered=new Set(selected.map(document=>document.languageTag));
 const missing=updatedLanguageTags.filter(tag=>!covered.has(tag));
 if(missing.length>0){
  invalid("Adapter calibration requires same-source internal holdout blocks from sources absent in the previous checkpoint for every updated language; missing: "+missing.join(", "));
 }
 if(selected.some(document=>baselineSourceIds.has(document.sourceId))){
  invalid("Adapter calibration baseline holdout must be disjoint from previous checkpoint training provenance.");
 }
 return Object.freeze(selected.slice());
}

export async function trainApprovedLiteratureRuntime30(options={},dependencies={}){
 const parsed=options.outputPath?options:parseApprovedTrainingOptions([]);
 const outputPath=path.resolve(options.outputPath??parsed.outputPath);
 const reportPath=path.resolve(options.reportPath??outputPath.replace(/\.json$/iu,".report.json"));
 const maxCodePoints=options.maxCodePoints??parsed.maxCodePoints??DEFAULT_MAX_CODE_POINTS;
 if(!Number.isSafeInteger(maxCodePoints)||maxCodePoints<MIN_CODE_POINTS||maxCodePoints>MAX_TRAINING_CODE_POINTS)fail("maxCodePoints must be between 4000 and 120000.","INVALID_ARGUMENT");
 const overwrite=options.overwrite??parsed.overwrite??false;
 if(isWithin(REPOSITORY_ROOT,outputPath)||isWithin(REPOSITORY_ROOT,reportPath))fail("Profile and report must remain outside the repository.","OUTPUT_PATH_INSIDE_REPOSITORY");
 if(outputPath===reportPath)fail("Profile and provenance report must be separate files.","OUTPUT_PATH_COLLISION");
 // Fail before acquisition or model work when any output from this run already exists.
 // The final transaction repeats its exclusive-write checks to protect against races.
 if(!overwrite){
  const outputTargets=[
   outputPath,
   reportPath,
   outputPath.replace(/\.json$/iu,".neural-checkpoint.json"),
   outputPath.replace(/\.json$/iu,".specialist-corpus-checkpoint.json"),
   outputPath.replace(/\.json$/iu,".checkpoint-bundle.json"),
   outputPath.replace(/\.json$/iu,".variant-neural-checkpoint.json"),
   outputPath.replace(/\.json$/iu,".variant-specialist-checkpoint.json")
  ];
  for(const target of new Set(outputTargets)){
   try{await access(target);fail("Output already exists; use --overwrite.","OUTPUT_ALREADY_EXISTS");}
   catch(error){if(error?.code==="OUTPUT_ALREADY_EXISTS"||error?.code!=="ENOENT")throw error;}
  }
 }
 const ownerRegistry=JSON.parse(await readFile(OWNER_ALLOWLIST,"utf8"));
 const registryAudit=auditRuntime30AuthorizedRegistry(ownerRegistry);
 if(!registryAudit.valid)fail("Authorized source registry failed the canonical audit: "+registryAudit.errors.join(" | "),"SOURCE_REGISTRY_INVALID");
 const ownLexiconPackages=await loadRuntime30OwnApprovedLexiconPackages();
 const ownLexiconPackageCoverage=ownLexiconPackages.coverage;
 const ownSemanticContextPackages=await loadRuntime30OwnSemanticContextPackages();
 const ownSemanticContextPackageCoverage=ownSemanticContextPackages.coverage;
 const ownPragmaticsPackages=await loadRuntime30OwnApprovedPragmaticsPackages();
 const ownPragmaticsPackageCoverage=ownPragmaticsPackages.coverage;
 dependencies.onProgress?.(Object.freeze({
  event:"own-lexicon-package-coverage-loaded",
  cataloguedLanguageCount:ownLexiconPackageCoverage.cataloguedLanguageCount,
  loadedLanguageCount:ownLexiconPackageCoverage.loadedLanguageCount,
  loadedLanguages:ownLexiconPackageCoverage.loadedLanguages,
  loadedEntryCount:ownLexiconPackageCoverage.loadedEntryCount,
  aiInternalLanguageCount:ownLexiconPackageCoverage.aiInternalLanguageCount,
  humanDoubleLanguageCount:ownLexiconPackageCoverage.humanDoubleLanguageCount,
  pendingLanguages:ownLexiconPackageCoverage.pendingLanguages,
  unavailableLanguages:ownLexiconPackageCoverage.unavailableLanguages
 }));
 dependencies.onProgress?.(Object.freeze({
  event:"own-pragmatics-package-coverage-loaded",
  cataloguedLanguageCount:ownPragmaticsPackageCoverage.cataloguedLanguageCount,
  loadedLanguageCount:ownPragmaticsPackageCoverage.loadedLanguageCount,
  loadedEntryCount:ownPragmaticsPackageCoverage.loadedEntryCount,
  aiInternalLanguageCount:ownPragmaticsPackageCoverage.aiInternalLanguageCount,
  resourceIntegrityCount:ownPragmaticsPackageCoverage.resourceIntegrityCount,
  humanDoubleLanguageCount:ownPragmaticsPackageCoverage.humanDoubleLanguageCount,
  loadedLanguages:ownPragmaticsPackageCoverage.loadedLanguages
 }));
 dependencies.onProgress?.(Object.freeze({
  event:"own-semantic-context-package-coverage-loaded",
  cataloguedLanguageCount:ownSemanticContextPackageCoverage.cataloguedLanguageCount,
  loadedLanguageCount:ownSemanticContextPackageCoverage.loadedLanguageCount,
  loadedEntryCount:ownSemanticContextPackageCoverage.loadedEntryCount,
  aiInternalLanguageCount:ownSemanticContextPackageCoverage.aiInternalLanguageCount,
  resourceIntegrityCount:ownSemanticContextPackageCoverage.resourceIntegrityCount,
  loadedLanguages:ownSemanticContextPackageCoverage.loadedLanguages
 }));
 let previousCheckpointBundle=null;
 let previousNeuralCheckpoint=null;
 let previousStatisticalProfile=null;
 let sourceIdentityMigrationSummary=Object.freeze({
  status:"not-needed-no-private-bundle",migrated:false,remappedCount:0,
  stableIdentityPolicy:"runtime30-source-version/2"
 });
 if(options.resumeCheckpointBundlePath){
  previousCheckpointBundle=JSON.parse(await readFile(options.resumeCheckpointBundlePath,"utf8"));
  if(previousCheckpointBundle?.schema!=="runtime30-private-checkpoint-bundle/1"||
     !Array.isArray(previousCheckpointBundle.sourceLedger)||
     previousCheckpointBundle.sourceLedger.some(item=>typeof item?.sourceVersionId!=="string"||!item.sourceVersionId)||
     previousCheckpointBundle.statisticalProfile?.schemaVersion!=="unicode-character-ngram-profile/1.1.0"||
     previousCheckpointBundle.statisticalProfile?.modelType!=="hashed-unicode-character-ngram-frequency-profile"||
     !Array.isArray(previousCheckpointBundle.statisticalProfile?.languages)||
     previousCheckpointBundle.statisticalProfile.languages.length!==30||
     !previousCheckpointBundle.neuralCheckpoint||
     !["runtime30-specialist-corpus-pretraining/1.4.0","runtime30-specialist-corpus-pretraining/1.5.0","runtime30-specialist-corpus-pretraining/1.6.0","runtime30-specialist-corpus-pretraining/1.7.0","runtime30-specialist-corpus-pretraining/1.8.0","runtime30-specialist-corpus-pretraining/1.9.0",RUNTIME30_SPECIALIST_CORPUS_SCHEMA].includes(previousCheckpointBundle.specialistCheckpoint?.schema)||
     previousCheckpointBundle.specialistCheckpoint?.languagesTrained!==30||
     previousCheckpointBundle.specialistCheckpoint?.layersTrained?.length!==9)fail("Private checkpoint bundle schema or required engine snapshots are invalid.","CHECKPOINT_BUNDLE_INVALID");
  const sourceIdentityMigration=migrateRuntime30PrivateCheckpointBundleSourceVersionIds(previousCheckpointBundle);
  sourceIdentityMigrationSummary=Object.freeze({
   status:sourceIdentityMigration.status,
   migrated:sourceIdentityMigration.migrated,
   remappedCount:sourceIdentityMigration.remappedCount,
   stableIdentityPolicy:"runtime30-source-version/2"
  });
  previousCheckpointBundle=sourceIdentityMigration.bundle;
  previousNeuralCheckpoint=parseRuntime30NeuralCheckpoint(JSON.stringify(previousCheckpointBundle.neuralCheckpoint));
  previousStatisticalProfile=previousCheckpointBundle.statisticalProfile;
  if(sourceIdentityMigration.migrated){
   dependencies.onProgress?.(Object.freeze({
    event:"checkpoint-source-identity-migrated",
    policy:"runtime30-source-version/2",
    remappedSourceVersions:sourceIdentityMigration.remappedCount,
    sampleHashRetainedAsSeparateProvenance:true,
    normalizedContentHashAndRightsIdentityRequired:true
   }));
  }else if(sourceIdentityMigration.status==="legacy-source-identity-migration-rejected"||
           sourceIdentityMigration.status==="legacy-ledger-incomplete"||
           sourceIdentityMigration.status==="legacy-ledger-duplicate"){
   dependencies.onProgress?.(Object.freeze({
    event:"checkpoint-source-identity-migration-unavailable",
    status:sourceIdentityMigration.status,
    action:"retain-strict-source-ledger-reset"
   }));
  }
  const bundleLedger=[...new Set(previousCheckpointBundle.sourceLedger.map(item=>item.sourceVersionId))].sort();
  const neuralLedger=[...previousNeuralCheckpoint.sourceIds].sort();
  const statisticalLedger=[...new Set(previousStatisticalProfile.languages.flatMap(language=>language.sources??[]))].sort();
  const bundleLedgerSet=new Set(bundleLedger);
  const unledgeredNeuralSources=neuralLedger.filter(sourceVersionId=>!bundleLedgerSet.has(sourceVersionId));
  const unledgeredStatisticalSources=statisticalLedger.filter(sourceVersionId=>!bundleLedgerSet.has(sourceVersionId));
  if(unledgeredNeuralSources.length>0||unledgeredStatisticalSources.length>0){
   fail("Every engine-specific checkpoint source must be present in the private master source ledger.","CHECKPOINT_BUNDLE_LEDGER_MISMATCH");
  }
 }else if(options.resumeNeuralCheckpointPath){
  previousNeuralCheckpoint=parseRuntime30NeuralCheckpoint(await readFile(options.resumeNeuralCheckpointPath,"utf8"));
 }
 // Preserve pre-training snapshots even when an explicit rebuild invalidates resumable checkpoints.
 let baselineNeuralCheckpoint=previousNeuralCheckpoint;
 let baselineStatisticalProfile=previousStatisticalProfile;
 let baselineCheckpointBundle=previousCheckpointBundle;
 const baselineSourceVersions=new Set([
  ...(baselineCheckpointBundle?.sourceLedger??[]).map(item=>item?.sourceVersionId),
  ...(baselineNeuralCheckpoint?.sourceIds??[]),
  ...(baselineStatisticalProfile?.languages??[]).flatMap(language=>language?.sources??[])
 ].filter(value=>typeof value==="string"&&value.length>0));
 const baselineTrainedSourceIds=new Set([...baselineSourceVersions].map(value=>value.split("@",1)[0]));
 const baselineTrainedContentHashes=new Set(
  (baselineCheckpointBundle?.sourceLedger??[])
   .map(item=>item?.normalizedTextSha256)
   .filter(value=>typeof value==="string"&&/^[a-f0-9]{64}$/iu.test(value))
   .map(value=>value.toLowerCase())
 );
 if(ownerRegistry?.policyId!==EXTERNAL_CORPUS_POLICY_ID||ownerRegistry.registryId!==RUNTIME30_AUTHORIZED_REGISTRY_ID||ownerRegistry.neuralTrainingPolicyId!=="OWNER-RUNTIME30-NEURAL-TRAINING-2026-12-06"||ownerRegistry.neuralTrainingAllowed!==true||ownerRegistry.neuralCheckpointCreationAllowed!==true||ownerRegistry.neuralCheckpointPublicArtifactsAllowed!==false||ownerRegistry.neuralCheckpointRepositoryCommitAllowed!==false||ownerRegistry.trainingAllowed!==true||ownerRegistry.rawTextPersistenceAllowed!==false||ownerRegistry.rawTextUploadedAllowed!==false||ownerRegistry.rawTextCommittedAllowed!==false||ownerRegistry.requiredLanguageCount!==30||!Array.isArray(ownerRegistry.sources)||ownerRegistry.sources.length!==RUNTIME30_AUTHORIZED_SOURCE_COUNT)fail("Canonical owner training allowlist is invalid.","SOURCE_REGISTRY_INVALID");
 const sourceIds=ownerRegistry.sources.map(source=>source.sourceId);
 const sourceLanguages=ownerRegistry.sources.map(source=>source.languageBase);
 const allowedSources=new Map(ownerRegistry.sources.map(source=>[source.sourceId,source]));
 if(allowedSources.size!==ownerRegistry.sources.length||sourceIds.some(id=>typeof id!=="string"||id.length===0))fail("Canonical owner training allowlist contains duplicate or missing source IDs.","SOURCE_REGISTRY_INVALID");
 const presentLanguages=new Set(sourceLanguages);
 if(EXPECTED_LANGUAGES.some(language=>!presentLanguages.has(language))||sourceLanguages.some(language=>!EXPECTED_LANGUAGES.includes(language)))fail("Canonical owner training allowlist must cover the 30 target languages and may contain multiple works per language.","SOURCE_LANGUAGE_COVERAGE_INVALID");
 const accumulator=createCharacterNgramAccumulator();
 const sourceRows=[];
 const neuralTrainingDocuments=[];
 const statisticalTrainingDocuments=[];
 const specialistTrainingDocuments=[];
 const variantSpecialistTrainingDocuments=[];
 const variantNeuralTrainingDocuments=[];
 const variantNeuralHoldoutDocuments=[];
 const neuralHoldoutDocuments=[];
 const neuralCrossWorkSelectionHoldoutDocuments=[];
 const neuralIndependentHoldoutDocuments=[];
 const sourceSamplesBySourceId=new Map();
 const independentHoldoutSamples=new Map();
 const probeSamples=new Map();
 const holdoutSamples=new Map();
 // Exact-locale runtime probes are withheld segments from that locale's own source, never base-language samples.
 const variantHoldoutProbeSamples=new Map();
 const languageSeen=new Set();
 const languageSampleCodePoints=new Map();
 const sampleHashesByLanguage=new Map();
 const runtimeProbe=dependencies.runtimeProfileProbe??processLanguageDocument;
 const runtimeOptions={
  maxCodePoints,
  onAcquiredSample:async(source,sample,acquired)=>{
   const canonicalSource=allowedSources.get(source?.sourceId);
   if(!canonicalSource||JSON.stringify(canonicalSource)!==JSON.stringify(source))fail("Source is not an exact entry of the owner allowlist.","SOURCE_NOT_ALLOWLISTED");
   if(!assertApprovedTrainingSource(source))fail("Source rights/provenance validation failed.","SOURCE_NOT_ALLOWLISTED");
   if(!EXPECTED_LANGUAGES.includes(source.languageBase)||!source.iso6393)fail("Source language or ISO 639-3 code missing.","SOURCE_LANGUAGE_INVALID");
   const license=source.workLicense;
   if(typeof license!=="string"||license.length===0)fail("Per-work source license missing.","SOURCE_LICENSE_MISSING");
   if(acquired.license!==license)fail("Acquired text license does not match the exact per-work allowlist license for "+source.sourceId,"SOURCE_ACQUIRED_LICENSE_MISMATCH");
   const sampleCodePoints=countUnicodeCodePoints(sample);
   if(sampleCodePoints<MIN_SOURCE_CODE_POINTS||sampleCodePoints>maxCodePoints||acquired.sampledCodePoints!==sampleCodePoints)fail("Sample length or provenance count mismatch for "+source.languageBase,"SOURCE_SAMPLE_SIZE_INVALID");
   const sampleHash=sha256(new TextEncoder().encode(sample));
   const languageSampleHashes=sampleHashesByLanguage.get(source.languageBase)??new Set();
   if(languageSampleHashes.has(sampleHash))fail("An identical normalized sample was supplied by more than one allowlisted source for "+source.languageBase+"; duplicate text must not inflate training or leak into holdout evaluation.","SOURCE_DUPLICATE_SAMPLE");
   const expectedSourceVersion=resolveRuntime30SourceVersion(source,acquired.rawSha256);
   const validTimestamp=typeof acquired.acquiredAtUtc==="string"&&Number.isFinite(Date.parse(acquired.acquiredAtUtc));
   const validSourceHashes=typeof acquired.rawSha256==="string"&&/^[0-9a-f]{64}$/u.test(acquired.rawSha256)&&
    typeof acquired.textSha256==="string"&&/^[0-9a-f]{64}$/u.test(acquired.textSha256);
   if(!validTimestamp||!validSourceHashes||acquired.sourceVersion!==expectedSourceVersion||
      (acquired.sourceCommit??null)!==(source.sourceCommit??null)||
      (acquired.sourcePath??null)!==(source.path??null)||
      (acquired.sourceEbookId??null)!==(source.ebookId??null)||
      (acquired?.sourceBlobSha1??null)!==(source.blobSha??null)||
      (acquired?.sourceBlobSha256??null)!==(source.blobSha256??null)){
    fail("Acquired source is missing its timestamp, immutable version or matching SHA-256 provenance: "+source.sourceId,"SOURCE_PROVENANCE_INVALID");
   }
   languageSampleHashes.add(sampleHash);
   sampleHashesByLanguage.set(source.languageBase,languageSampleHashes);
   languageSampleCodePoints.set(source.languageBase,(languageSampleCodePoints.get(source.languageBase)??0)+sampleCodePoints);
   // Raw approved text remains transient in memory only until the complete-work
   // holdout split is assigned after acquisition; it is never logged or serialized.
   sourceSamplesBySourceId.set(source.sourceId,sample);
   const split=splitRuntime30TrainingHoldoutText(sample);
   const acquiredSourceRow=sourceMetadata(source,{
    ...acquired,
    sampleSha256:sampleHash,
    trainingCodePoints:split.trainingCodePoints,
    holdoutCodePoints:split.holdoutCodePoints
   });
   sourceRows.push(acquiredSourceRow);
   const sourceVersionId=createRuntime30TrainingSourceVersionId(acquiredSourceRow);
   const declaredLocale=source.locale??source.languageBase;
   let localeLanguage;
   try{
    const canonicalLocale=Intl.getCanonicalLocales(declaredLocale)[0];
    if(canonicalLocale!==declaredLocale)fail("Source locale is not a canonical BCP 47 tag: "+String(declaredLocale),"SOURCE_LOCALE_INVALID");
    localeLanguage=new Intl.Locale(declaredLocale).language.toLowerCase();
   }catch(error){
    if(error?.code==="SOURCE_LOCALE_INVALID")throw error;
    fail("Source declares an invalid BCP 47 locale tag: "+String(declaredLocale),"SOURCE_LOCALE_INVALID");
   }
   const localeMatchesBase=source.languageBase==="no"
    ?["no","nb","nn"].includes(localeLanguage)
    :localeLanguage===source.languageBase;
   if(!localeMatchesBase)fail("Source locale does not belong to its declared base language: "+String(declaredLocale),"SOURCE_LOCALE_BASE_MISMATCH");
   // A valid source locale need not be one of the runtime's 97 target tags.
   // Such works still contribute to their verified base-language training
   // profile, but never count as exact-variant training or runtime coverage.
   const localeResolution=resolveLanguageTag(declaredLocale);
   const exactVariantTag=localeResolution.status==="catalogued"&&
    localeResolution.canonicalTag===declaredLocale&&localeResolution.isVariant
      ?localeResolution.canonicalTag:null;
   for(const segmentText of split.trainingSegments){
    const trainingDocument={sourceId:sourceVersionId,languageTag:source.languageBase,text:segmentText};
    neuralTrainingDocuments.push(trainingDocument);
    statisticalTrainingDocuments.push(trainingDocument);
    specialistTrainingDocuments.push(trainingDocument);
    if(exactVariantTag){
     variantSpecialistTrainingDocuments.push({sourceId:sourceVersionId,languageTag:exactVariantTag,text:segmentText});
     variantNeuralTrainingDocuments.push({sourceId:sourceVersionId,languageTag:exactVariantTag,text:segmentText});
    }
   }
   const heldOutSegments=split.holdoutSegments;
   if(exactVariantTag){
    const previousVariantProbe=variantHoldoutProbeSamples.get(exactVariantTag)??"";
    variantHoldoutProbeSamples.set(exactVariantTag,(previousVariantProbe+"\n"+heldOutSegments.join("\n")).slice(0,12000));
   }
   for(const segmentText of heldOutSegments){
    neuralHoldoutDocuments.push({sourceId:sourceVersionId,languageTag:source.languageBase,text:segmentText});
    if(exactVariantTag)variantNeuralHoldoutDocuments.push({sourceId:sourceVersionId,languageTag:exactVariantTag,text:segmentText});
   }
   const probe=split.trainingSegments[0]?.slice(0,2000)??"";
   if(probe.length===0||heldOutSegments.length===0||heldOutSegments.some(segment=>segment.length===0))fail("Training/holdout split is empty for "+source.languageBase,"RUNTIME_HOLDOUT_SPLIT_INVALID");
   const existingProbe=probeSamples.get(source.languageBase)??"";
   probeSamples.set(source.languageBase,(existingProbe+"\n"+probe).slice(0,12000));
   const existingHoldout=holdoutSamples.get(source.languageBase)??[];
   holdoutSamples.set(source.languageBase,[...existingHoldout,...heldOutSegments.map(text=>({sourceId:sourceVersionId,text}))]);
   languageSeen.add(source.languageBase);
   dependencies.onProgress?.(Object.freeze({
    event:"source-acquired-and-validated",
    languageBase:source.languageBase,
    sourceId:source.sourceId,
    sampledCodePoints:sampleCodePoints,
    rawSourceBytes:acquired.rawBytes,
    sourceSha256:acquired.rawSha256,
    trainingCodePoints:split.trainingCodePoints,
    holdoutCodePoints:split.holdoutCodePoints,
    acquiredLanguageCount:languageSeen.size,
    targetLanguageCount:30
   }));
  }
 };
 const validation=await (dependencies.validateImpl??validateApprovedLiteratureRuntime30)({maxCodePoints}, {
  ...dependencies.validationDependencies,
  onProgress:dependencies.onProgress,
  onAcquiredSample:runtimeOptions.onAcquiredSample
 });
 if(validation.languagesRuntimeValidated!==30||validation.trainingPerformed!==false)fail("Source ingestion did not complete the 30-language validation pass.","RUNTIME30_ACQUISITION_INCOMPLETE");
 if(languageSeen.size!==30||sourceRows.length!==validation.worksAcquired||sourceRows.some(row=>!allowedSources.has(row.sourceId)))fail("Training input coverage does not match the successfully acquired authorized source set.","RUNTIME30_TRAINING_COVERAGE_INCOMPLETE");
 const acquisitionFailureDiagnostics=Array.isArray(validation.sourceFailures)
  ? validation.sourceFailures.slice(0,20).map(item=>({
     sourceId:typeof item?.sourceId==="string"?item.sourceId.slice(0,160):null,
     languageBase:typeof item?.languageBase==="string"?item.languageBase.slice(0,16):null,
     errorCode:typeof item?.errorCode==="string"?item.errorCode.slice(0,96):null
    }))
  : {reportedType:typeof validation.sourceFailures};
 if(!validateAcquisitionFailureReport(validation.sourceFailures,allowedSources,sourceRows.map(row=>row.sourceId)))fail("Acquisition quarantine contains an unapproved, duplicate, contradictory or mismatched source failure; details="+JSON.stringify(acquisitionFailureDiagnostics),"RUNTIME30_SOURCE_FAILURE_REPORT_INVALID");
 // Select one complete acquired work per base language, only after transient
 // acquisition failures are known. This prevents accidental source leakage.
 const independentHoldoutSelection=selectRuntime30IndependentHoldoutSources(sourceRows,baselineTrainedSourceIds,baselineTrainedContentHashes);
 assertRuntime30IndependentHoldoutPolicy(independentHoldoutSelection);
 const independentHoldoutSourceByLanguage=new Map();
 for(const holdout of independentHoldoutSelection.perLanguage){
  if(typeof holdout.holdoutSourceId!=="string"||holdout.holdoutSourceId.length===0){
   fail("Independent holdout selector did not reserve a source for "+holdout.languageBase+"; "+
    JSON.stringify({
     availableSourceCount:holdout.availableSourceCount,
     wholeWorkSourceCount:holdout.wholeWorkSourceCount,
     auxiliaryDomainSourceCount:holdout.auxiliaryDomainSourceCount,
     unseenSourceCount:holdout.unseenSourceCount,
     baseWholeWorkSourceCount:holdout.baseWholeWorkSourceCount,
     baseAuxiliarySourceCount:holdout.baseAuxiliarySourceCount,
     previouslyTrainedSourceCount:holdout.previouslyTrainedSourceCount,
     holdoutKind:holdout.holdoutKind
    }),
    "INDEPENDENT_HOLDOUT_SOURCE_COVERAGE_INVALID");
  }
  const row=sourceRows.find(source=>source.sourceId===holdout.holdoutSourceId);
  if(!row||row.languageBase!==holdout.languageBase||independentHoldoutSourceByLanguage.has(holdout.languageBase)){
   fail("Selected independent holdout does not resolve to exactly one acquired row for "+holdout.languageBase+"; "+
    JSON.stringify({selectedSourceId:holdout.holdoutSourceId,rowFound:row!==undefined,rowLanguageBase:row?.languageBase??null}),
    "INDEPENDENT_HOLDOUT_SOURCE_IDENTITY_MISMATCH");
  }
  independentHoldoutSourceByLanguage.set(holdout.languageBase,row);
 }
 if(independentHoldoutSourceByLanguage.size!==EXPECTED_LANGUAGES.length||
    EXPECTED_LANGUAGES.some(languageBase=>!independentHoldoutSourceByLanguage.has(languageBase))){
  fail("Independent holdout source map must cover exactly all 30 base languages; "+
   JSON.stringify({mappedLanguages:[...independentHoldoutSourceByLanguage.keys()].sort(),
    missingLanguages:EXPECTED_LANGUAGES.filter(languageBase=>!independentHoldoutSourceByLanguage.has(languageBase))}),
   "INDEPENDENT_HOLDOUT_SOURCE_COVERAGE_INVALID");
 }
 const independentHoldoutSourceIds=new Set([...independentHoldoutSourceByLanguage.values()].map(row=>row.sourceId));
 const independentHoldoutSourceVersions=new Set();
 for(const row of sourceRows){
  const isIndependentHoldout=independentHoldoutSourceIds.has(row.sourceId);
  const holdoutMetadata=independentHoldoutSelection.perLanguage.find(item=>item.holdoutSourceId===row.sourceId);
  row.independentHoldout=isIndependentHoldout;
  row.holdoutKind=isIndependentHoldout?(holdoutMetadata?.holdoutKind??"independent-source"):"within-source-internal";
  if(isIndependentHoldout){
   row.independentHoldoutSourceType=holdoutMetadata?.holdoutSourceType??row.sourceType;
   row.independentWholeWorkHoldout=row.holdoutKind==="whole-work";
  }
 }
 for(const languageBase of EXPECTED_LANGUAGES){
  const row=independentHoldoutSourceByLanguage.get(languageBase);
  const sourceVersionId=createRuntime30TrainingSourceVersionId(row);
  const sample=sourceSamplesBySourceId.get(row.sourceId);
  if(typeof sample!=="string"||sample.length===0)fail("Independent holdout source text was not retained for "+languageBase,"INDEPENDENT_HOLDOUT_SAMPLE_MISSING");
  independentHoldoutSourceVersions.add(sourceVersionId);
  independentHoldoutSamples.set(languageBase,sample);
  neuralIndependentHoldoutDocuments.push({sourceId:sourceVersionId,languageTag:languageBase,text:sample});
  row.trainingCodePoints=0;
  row.holdoutCodePoints=row.sampledCodePoints;
 }
 const neuralCrossWorkDevelopmentSelection=selectRuntime30NeuralCrossWorkDevelopmentSources(
  sourceRows,independentHoldoutSourceIds
 );
 for(const item of neuralCrossWorkDevelopmentSelection.perLanguage){
  const sourceRow=sourceRows.find(row=>row.sourceId===item.developmentSourceId);
  const sample=sourceSamplesBySourceId.get(item.developmentSourceId);
  if(!sourceRow||typeof sample!=="string"||sample.length===0){
   fail("Selected neural development source text is missing for "+item.languageBase,
    "NEURAL_CROSS_WORK_DEVELOPMENT_SAMPLE_MISSING");
  }
  neuralCrossWorkSelectionHoldoutDocuments.push({
   sourceId:createRuntime30TrainingSourceVersionId(sourceRow),
   languageTag:item.languageBase,
   text:sample
  });
 }
 dependencies.onProgress?.(Object.freeze({
  event:"neural-cross-work-development-sources-selected",
  policySchema:neuralCrossWorkDevelopmentSelection.policySchema,
  sourceCount:neuralCrossWorkDevelopmentSelection.sourceCount,
  languagesEvaluated:neuralCrossWorkDevelopmentSelection.languagesEvaluated,
  completeLanguageCoverage:neuralCrossWorkDevelopmentSelection.completeLanguageCoverage,
  releaseHoldoutOverlapCount:neuralCrossWorkDevelopmentSelection.releaseHoldoutOverlapCount,
  minimumRemainingTrainingSources:neuralCrossWorkDevelopmentSelection.minimumRemainingTrainingSources,
  perLanguage:neuralCrossWorkDevelopmentSelection.perLanguage
 }));
 const retainTrainingSource=document=>!independentHoldoutSourceVersions.has(document.sourceId);
 statisticalTrainingDocuments.splice(0,statisticalTrainingDocuments.length,...statisticalTrainingDocuments.filter(retainTrainingSource));
 neuralTrainingDocuments.splice(0,neuralTrainingDocuments.length,...neuralTrainingDocuments.filter(retainTrainingSource));
 specialistTrainingDocuments.splice(0,specialistTrainingDocuments.length,...specialistTrainingDocuments.filter(retainTrainingSource));
 variantSpecialistTrainingDocuments.splice(0,variantSpecialistTrainingDocuments.length,...variantSpecialistTrainingDocuments.filter(retainTrainingSource));
 variantNeuralTrainingDocuments.splice(0,variantNeuralTrainingDocuments.length,...variantNeuralTrainingDocuments.filter(retainTrainingSource));
 neuralHoldoutDocuments.splice(0,neuralHoldoutDocuments.length,...neuralHoldoutDocuments.filter(retainTrainingSource));
 variantNeuralHoldoutDocuments.splice(0,variantNeuralHoldoutDocuments.length,...variantNeuralHoldoutDocuments.filter(retainTrainingSource));
 for(const [languageBase,entries] of holdoutSamples){
  const retained=entries.filter(entry=>!independentHoldoutSourceVersions.has(entry.sourceId));
  if(retained.length===0)holdoutSamples.delete(languageBase);
  else holdoutSamples.set(languageBase,retained);
 }
 sourceSamplesBySourceId.clear();
 dependencies.onProgress?.(Object.freeze({
  event:"independent-source-holdout-selected",
  sourceCount:independentHoldoutSelection.sourceCount,
  languagesEvaluated:independentHoldoutSelection.languagesEvaluated,
  completeLanguageCoverage:independentHoldoutSelection.completeLanguageCoverage,
  wholeWorkLanguagesEvaluated:independentHoldoutSelection.wholeWorkLanguagesEvaluated,
  auxiliaryDomainLanguagesEvaluated:independentHoldoutSelection.auxiliaryDomainLanguagesEvaluated,
  completeWholeWorkCoverage:independentHoldoutSelection.completeWholeWorkCoverage,
  baselineCompatibleLanguages:independentHoldoutSelection.perLanguage.filter(item=>item.baselineIndependentHoldoutAvailable===true).length,
  holdoutAlreadyInBaselineLanguages:independentHoldoutSelection.perLanguage.filter(item=>item.holdoutSourcePreviouslyTrained===true).length,
  missingLanguages:independentHoldoutSelection.missingLanguages,
  trainingSourceCount:sourceRows.length-independentHoldoutSelection.sourceCount,
  selection:independentHoldoutSelection.perLanguage
 }));
 if(options.forceFullRetrain!==undefined&&typeof options.forceFullRetrain!=="boolean")fail("forceFullRetrain must be a boolean.","INVALID_FORCE_FULL_RETRAIN");
 const explicitForceFullRetrain=options.forceFullRetrain===true||resolveRuntime30ForceFullRetrain();
 const incrementalSourceDiversityPreflight=previousNeuralCheckpoint&&!explicitForceFullRetrain
  ?auditRuntime30IncrementalSourceDiversity({
    documents:neuralTrainingDocuments,
    baselineTrainedSourceIds,
    allowedSources
   })
  :Object.freeze({requiresFullRetrain:false,affectedLanguageTags:Object.freeze([]),perLanguage:Object.freeze([])});
 const automaticFullRetrainTriggered=incrementalSourceDiversityPreflight.requiresFullRetrain;
 const forceFullRetrainRequested=explicitForceFullRetrain||automaticFullRetrainTriggered;
 if(automaticFullRetrainTriggered){
  dependencies.onProgress?.(Object.freeze({
   event:"incremental-source-diversity-promoted-to-full-retrain",
   reason:"newly added works cannot satisfy both neural leave-one-work-out calibration and the statistical source-family floor; rebuild all engines from the complete authorized training partition",
   affectedLanguageTags:incrementalSourceDiversityPreflight.affectedLanguageTags,
   perLanguage:incrementalSourceDiversityPreflight.perLanguage,
   independentWholeWorkHoldoutUsedForSelection:false,
   previousCheckpointsPreservedForPrePostEvaluation:true
  }));
 }
 // Calibrate incremental statistical-language updates only when newly added works
 // satisfy the diversity preflight. Otherwise the full rebuild retains all current
 // authorized training works and the original independent holdouts.
 const statisticallyRejectedSourceVersions=new Set();
 const statisticalUpdateSelection=[];
 if(previousStatisticalProfile&&!forceFullRetrainRequested){
  const baselineStatisticalSourceVersions=new Set(
   (previousStatisticalProfile.languages??[]).flatMap(language=>language.sources??[])
  );
  // Keep every new work's withheld spans separate. A language-level concatenation
  // can hide a regression on one work behind gains on another work.
  const newSourceHoldoutSamplesBySource=new Map();
  for(const languageBase of EXPECTED_LANGUAGES){
   const entries=holdoutSamples.get(languageBase)??[];
   const selected=entries.filter(entry=>!baselineStatisticalSourceVersions.has(entry.sourceId));
   const grouped=new Map();
   for(const entry of selected){
    const parts=grouped.get(entry.sourceId)??[];
    parts.push(entry.text);
    grouped.set(entry.sourceId,parts);
   }
   for(const [sourceId,parts] of grouped){
    const sample=takeRuntime30UnicodePrefixByCodePoints(parts.join("\n"),4000);
    if(sample.length>0)newSourceHoldoutSamplesBySource.set(sourceId,{languageBase,sample});
   }
  }
  const newDocumentsByLanguage=new Map();
  for(const document of statisticalTrainingDocuments){
   if(baselineStatisticalSourceVersions.has(document.sourceId))continue;
   const rows=newDocumentsByLanguage.get(document.languageTag)??[];
   rows.push(document);
   newDocumentsByLanguage.set(document.languageTag,rows);
  }
  let calibratedProfile=previousStatisticalProfile;
  const manifestSeed=sha256("runtime30-statistical-incremental-calibration-v1");
  for(const languageBase of EXPECTED_LANGUAGES){
   const documents=newDocumentsByLanguage.get(languageBase)??[];
   if(documents.length===0)continue;
   const sourceIds=[...new Set(documents.map(document=>document.sourceId))].sort();
   const sourceHoldouts=sourceIds.map(sourceId=>({
    sourceId,...(newSourceHoldoutSamplesBySource.get(sourceId)??{})
   }));
   if(sourceHoldouts.some(item=>typeof item.languageBase!=="string"||typeof item.sample!=="string"||item.sample.length===0)){
    for(const sourceId of sourceIds)statisticallyRejectedSourceVersions.add(sourceId);
    statisticalUpdateSelection.push(Object.freeze({
     languageBase,sourceCount:sourceIds.length,sourceHoldoutCount:sourceHoldouts.filter(item=>typeof item.sample==="string"&&item.sample.length>0).length,
     accepted:false,reason:"new-source-per-work-internal-holdout-unavailable",regressions:[]
    }));
    continue;
   }
   const sourceFamilyKeys=sourceIds.map(sourceVersionId=>{
    const source=allowedSources.get(sourceVersionId.split("@",1)[0]);
    if(!source)fail("Statistical family audit source is not in the owner allowlist.","SOURCE_NOT_ALLOWLISTED");
    return resolveRuntime30TrainingSourceFamilyKey(source);
   });
   const distinctSourceFamilyKeys=[...new Set(sourceFamilyKeys)].sort();
   const sourceMetadata=sourceIds.map(sourceVersionId=>{
    const separator=sourceVersionId.indexOf("@");
    const sourceId=separator>0?sourceVersionId.slice(0,separator):sourceVersionId;
    const source=allowedSources.get(sourceId);
    if(!source)fail("Statistical diversity policy source is not in the owner allowlist.","SOURCE_NOT_ALLOWLISTED");
    return source;
   });
   const diversityPolicy=resolveRuntime30StatisticalSourceDiversityPolicy({
    sourceIds,sourceFamilyKeys,sourceMetadata,
    minimumSourceFamilies:2,
    minimumSingleFamilyWorks:5,
    minimumSingleFamilyAuthors:5,
    minimumSingleFamilyTrainingSources:4
   });
   if(!diversityPolicy.accepted){
    for(const sourceId of sourceIds)statisticallyRejectedSourceVersions.add(sourceId);
    statisticalUpdateSelection.push(Object.freeze({
     languageBase,sourceCount:sourceIds.length,sourceHoldoutCount:sourceHoldouts.length,
     accepted:false,reason:diversityPolicy.reason,improvedMetrics:0,
     selectionScope:"source-diversity-gate",sourceFamilyPolicy:diversityPolicy.policy,
     sourceFamilyCount:diversityPolicy.sourceFamilyCount,
     sourceFamilyKeys:Object.freeze(distinctSourceFamilyKeys),
     minimumSourceFamilies:diversityPolicy.minimumSourceFamilies,
     minimumTrainingSources:diversityPolicy.minimumTrainingSources,
     distinctAuthorCount:diversityPolicy.distinctAuthorCount,
     minimumDistinctAuthors:diversityPolicy.minimumDistinctAuthors,
     regressions:[]
    }));
    continue;
   }
   const buildCandidateProfile=(trainingSourceIds)=>{
    const selectedSourceIds=new Set(trainingSourceIds);
    const deltaAccumulator=createCharacterNgramAccumulator();
    for(const document of documents){
     if(!selectedSourceIds.has(document.sourceId))continue;
     const separator=document.sourceId.indexOf("@");
     const sourceId=separator>0?document.sourceId.slice(0,separator):document.sourceId;
     const source=allowedSources.get(sourceId);
     if(!source)fail("Statistical calibration document is not in the owner allowlist.","SOURCE_NOT_ALLOWLISTED");
     forEachRuntime30UnicodeChunk(document.text,RECORD_CHUNK_CODE_POINTS,chunk=>{
      addCharacterNgramRecord(deltaAccumulator,{
       languageBase:source.languageBase,sourceLanguageCode:source.iso6393,
       text:chunk,source:document.sourceId,license:source.workLicense
      });
     });
    }
    if(deltaAccumulator.totalRecords<1)return null;
    const deltaManifestSha256=sha256(manifestSeed+"\\u0000"+languageBase+"\\u0000"+trainingSourceIds.join("\\u0000"));
    const deltaProfile=finalizeCharacterNgramModel(deltaAccumulator,{
     alpha:calibratedProfile.smoothing.alpha,manifestSha256:deltaManifestSha256
    });
    return mergeCharacterNgramModels(calibratedProfile,deltaProfile,{
     manifestSha256:deltaManifestSha256
    });
   };
   const evaluateSourceHoldout=(candidateProfile,sourceId)=>{
    const item=sourceHoldouts.find(entry=>entry.sourceId===sourceId);
    if(!item)fail("Cross-work statistical holdout source is missing.","STATISTICAL_CROSS_WORK_HOLDOUT_MISSING");
    const samples=new Map([[languageBase,item.sample]]);
    const sourceMetadata=[{languageBase,sourceId:item.sourceId,independentHoldout:true}];
    const evaluation=evaluateRuntime30StatisticalIndependentHoldout(candidateProfile,samples,sourceMetadata);
    if(evaluation.perLanguage.length!==1)fail("Cross-work statistical holdout did not produce exactly one comparable language row.","STATISTICAL_CROSS_WORK_HOLDOUT_INCOMPLETE");
    return evaluation.perLanguage;
   };
   const selection=selectRuntime30StatisticalCrossWorkUpdateWithoutHoldoutRegression({
    languageBase,
    sourceIds,
    baselineProfile:calibratedProfile,
    minimumTrainingSources:diversityPolicy.minimumTrainingSources,
    minimumSourceFamilies:diversityPolicy.sourceFamilyCount,
    sourceFamilyKeys,
    buildCandidateProfile,
    evaluateHoldout:evaluateSourceHoldout
   });
   if(selection.accepted){
    const candidateProfile=buildCandidateProfile(sourceIds);
    if(!candidateProfile)fail("Accepted cross-work statistical update produced an empty full candidate.","STATISTICAL_CROSS_WORK_CANDIDATE_EMPTY");
    calibratedProfile=candidateProfile;
   }
   else for(const sourceId of sourceIds)statisticallyRejectedSourceVersions.add(sourceId);
   statisticalUpdateSelection.push(Object.freeze({
    languageBase,sourceCount:sourceIds.length,sourceHoldoutCount:sourceHoldouts.length,accepted:selection.accepted,
    reason:selection.reason,improvedMetrics:selection.improvedMetrics,selectionScope:selection.selectionScope,
    sourceFamilyCount:selection.sourceFamilyCount,minimumSourceFamilies:diversityPolicy.minimumSourceFamilies,
     selectionMinimumSourceFamilies:selection.minimumSourceFamilies,
    sourceFamilyPolicy:diversityPolicy.policy,
    minimumTrainingSources:diversityPolicy.minimumTrainingSources,
    distinctAuthorCount:diversityPolicy.distinctAuthorCount,
    minimumDistinctAuthors:diversityPolicy.minimumDistinctAuthors,
    sourceFamilyKeys:Object.freeze(distinctSourceFamilyKeys),regressions:selection.regressions
   }));
  }
  if(statisticallyRejectedSourceVersions.size>0){
   statisticalTrainingDocuments.splice(
    0,statisticalTrainingDocuments.length,
    ...statisticalTrainingDocuments.filter(document=>!statisticallyRejectedSourceVersions.has(document.sourceId))
   );
   for(const row of sourceRows){
    if(statisticallyRejectedSourceVersions.has(createRuntime30TrainingSourceVersionId(row))){
     row.statisticalTrainingCodePoints=0;
     row.statisticalUpdateSelection="rejected-statistical-internal-holdout-or-source-diversity";
    }
   }
  }
  dependencies.onProgress?.(Object.freeze({
   event:"statistical-incremental-source-selection",
   calibrationKind:"leave-one-new-work-out-cross-validation-with-source-family-or-five-author-multi-work-floor",
   crossWorkHoldoutUsedForSelection:true,
   minimumDistinctSourceFamilies:2,
   singleFamilyMultiAuthorFallbackLanguages:statisticalUpdateSelection
    .filter(item=>item.sourceFamilyPolicy==="single-family-multi-author-whole-work-cross-validation")
    .map(item=>item.languageBase),
   baselineCheckpointUsed:true,
   independentWholeWorkHoldoutUsedForSelection:false,
   languageUpdatesConsidered:statisticalUpdateSelection.length,
   retainedLanguageTags:statisticalUpdateSelection.filter(item=>item.accepted).map(item=>item.languageBase),
   rejectedLanguageTags:statisticalUpdateSelection.filter(item=>!item.accepted).map(item=>item.languageBase),
   rejectedSourceVersionCount:statisticallyRejectedSourceVersions.size,
   selections:Object.freeze(statisticalUpdateSelection)
  }));
 }
 const sourcePartition=buildRuntime30EngineSourcePartition({
  sourceRows,
  statisticalDocuments:statisticalTrainingDocuments,
  neuralDocuments:neuralTrainingDocuments,
  specialistDocuments:specialistTrainingDocuments,
  variantNeuralDocuments:variantNeuralTrainingDocuments,
  variantSpecialistDocuments:variantSpecialistTrainingDocuments,
  independentHoldoutSourceVersions
 });
 const trainingSourceRows=sourcePartition.trainingSourceRows;
 const trainingSourcesPerLanguage=countRuntime30TrainingSourcesPerLanguage(trainingSourceRows,EXPECTED_LANGUAGES);
 const trainingSourceDiversityCount=Object.values(trainingSourcesPerLanguage).reduce((sum,count)=>sum+count,0);
 const currentSourceVersionIds=new Set(sourcePartition.sourceVersionIds);
 const statisticalTrainingSourceVersions=new Set(sourcePartition.statisticalSourceVersionIds);
 const neuralTrainingSourceVersions=new Set(sourcePartition.neuralSourceVersionIds);
 const specialistTrainingSourceVersions=new Set(sourcePartition.specialistSourceVersionIds);
 dependencies.onProgress?.(Object.freeze({
  event:"training-source-partition-validated",
  acquiredSourceCount:sourceRows.length,
  trainingSourceCount:trainingSourceRows.length,
  trainingSourceDiversityCount,
  independentHoldoutSourceCount:independentHoldoutSourceVersions.size,
  independentHoldoutLanguages:independentHoldoutSelection.languagesEvaluated,
  completeIndependentHoldoutCoverage:independentHoldoutSelection.completeLanguageCoverage,
  statisticalTrainingSourceCount:statisticalTrainingSourceVersions.size,
  neuralTrainingSourceCount:neuralTrainingSourceVersions.size,
  specialistTrainingSourceCount:specialistTrainingSourceVersions.size,
  heldoutTrainingLeakCount:sourcePartition.heldoutTrainingLeakCount,
  engineTrainingSourceSetsIdentical:sourcePartition.engineTrainingSourceSetsIdentical,
  engineTrainingSourceSetsIndependent:sourcePartition.engineTrainingSourceSetsIndependent,
  statisticalRejectedSourcesRemainEligibleForOtherEngines:true
 }));
 const previousVersionIds=new Set([
  ...(previousCheckpointBundle?.sourceLedger??[]).map(item=>item?.sourceVersionId).filter(value=>typeof value==="string"),
  ...(previousNeuralCheckpoint?.sourceIds??[]),
  ...(previousStatisticalProfile?.languages??[]).flatMap(language=>language?.sources??[])
 ]);
 const staleCheckpointSources=[...previousVersionIds].filter(sourceVersionId=>!currentSourceVersionIds.has(sourceVersionId));
 if(staleCheckpointSources.length>0){
  previousNeuralCheckpoint=null;
  previousStatisticalProfile=null;
  previousCheckpointBundle=null;
  // A stale or rights-incompatible checkpoint is not an evaluation baseline either.
  baselineNeuralCheckpoint=null;
  baselineStatisticalProfile=null;
  baselineCheckpointBundle=null;
  dependencies.onProgress?.(Object.freeze({event:"checkpoint-reset-source-set-changed",staleSourceVersions:staleCheckpointSources.length,reason:"a previously trained source was removed, changed, or had its license identity changed; stale weights and their pre/post baseline are both excluded"}));
 }
 // Detect new code points only in the approved training partition. This avoids
 // using any holdout for model selection and upgrades a frozen checkpoint vocabulary
 // when new high-deficiency CJK source material actually contributes new characters.
 const neuralVocabularyExpansionAudit=baselineNeuralCheckpoint
  ?inspectRuntime30NovelNeuralVocabulary({
    existingVocabulary:baselineNeuralCheckpoint.vocabulary,
    trainingDocuments:selectRuntime30UnseenNeuralTrainingDocuments(neuralTrainingDocuments,baselineSourceVersions),
    maxVocabulary:RUNTIME30_NEURAL_MAX_VOCABULARY
   })
  :null;
 const automaticNeuralVocabularyExpansionDetected=neuralVocabularyExpansionAudit?.required===true;
 if(automaticNeuralVocabularyExpansionDetected){
  dependencies.onProgress?.(Object.freeze({
   event:"neural-vocabulary-expansion-deferred",
   reason:neuralVocabularyExpansionAudit.reason,
   action:"preserve-checkpoint-and-train-adapters-with-existing-vocabulary",
   trainingPartitionOnly:true,
   holdoutUsedForSelection:false,
   previousCheckpointPreservedForTraining:baselineNeuralCheckpoint!==null,
   newCodePointsRemainOutOfVocabularyTargets:baselineNeuralCheckpoint!==null,
   automaticFullNeuralRebuildTriggered:false,
   existingVocabularySize:neuralVocabularyExpansionAudit.existingVocabularySize,
   maximumVocabulary:neuralVocabularyExpansionAudit.maxVocabulary,
   remainingVocabularySlots:neuralVocabularyExpansionAudit.remainingVocabularySlots,
   totalNovelDistinctCodePoints:neuralVocabularyExpansionAudit.totalNovelDistinctCodePoints,
   focusLanguageTags:neuralVocabularyExpansionAudit.focusLanguageTags,
   perLanguage:neuralVocabularyExpansionAudit.perLanguage.filter(row=>row.novelDistinctCodePoints>0)
  }));
 }
 // A legacy neural schema requires a fresh neural checkpoint, not a forced
 // rebuild of unrelated statistical and specialist engines. Keep the prior
 // bundle available so unchanged engines can be reused with exact provenance;
 // the legacy neural weights remain evaluation-only.
 const neuralSchemaRequiresFullRebuild=Boolean(
  previousNeuralCheckpoint&&previousNeuralCheckpoint.schema!==RUNTIME30_NEURAL_SCHEMA
 );
 const forceFullRetrain=forceFullRetrainRequested;
 const forceNeuralRetrain=shouldForceRuntime30NeuralRetrain({
  forceFullRetrain,
  forceNeuralRetrain:options.forceNeuralRetrain===true||resolveRuntime30ForceNeuralRetrain(),
  neuralSchemaRequiresFullRebuild,
  automaticVocabularyExpansionRequired:automaticNeuralVocabularyExpansionDetected
 });
 if(neuralSchemaRequiresFullRebuild&&!forceFullRetrain){
  dependencies.onProgress?.(Object.freeze({
   event:"neural-legacy-schema-forced-neural-rebuild",
   previousSchema:previousNeuralCheckpoint.schema,
   requiredSchema:RUNTIME30_NEURAL_SCHEMA,
   trainingWeightsResumed:false,
   legacyCheckpointPreservedForEvaluation:baselineNeuralCheckpoint!==null,
   statisticalCheckpointPreserved:previousStatisticalProfile!==null,
   specialistCheckpointPreserved:previousCheckpointBundle?.specialistCheckpoint!==undefined
  }));
 }
 // Only an explicit full-retrain request invalidates all three engines.
 // Neural-only rebuilds preserve unchanged statistical/specialist checkpoints.
 const specialistReuseCheckpointBundle=forceFullRetrain?null:previousCheckpointBundle;
 if(forceFullRetrain){
  dependencies.onProgress?.(Object.freeze({
   event:"specialist-checkpoint-invalidated-for-full-retrain",
   checkpointReused:false,
   previousSchema:specialistReuseCheckpointBundle?.specialistCheckpoint?.schema??null,
   previousDocumentCount:specialistReuseCheckpointBundle?.specialistCheckpoint?.documentsTrained??0,
   reason:"explicit full three-engine rebuild requires specialist corpus training from the current authorized training partition"
  }));
  previousStatisticalProfile=null;
  previousCheckpointBundle=null;
  const invalidatedNeuralSourceCount=previousNeuralCheckpoint?.sourceIds.length??0;
  // Keep the previous neural snapshot only as the independent pre-training
  // comparison baseline. Do not seed a supposed full rebuild from those weights.
  previousNeuralCheckpoint=null;
  dependencies.onProgress?.(Object.freeze({
   event:"neural-checkpoint-invalidated-for-full-retrain",
   sourceCount:invalidatedNeuralSourceCount,
   baselinePreservedForEvaluation:baselineNeuralCheckpoint!==null,
   trainingWeightsResumed:false,
   reason:"explicit full retrain rebuilds statistical, neural and specialist engines from the current authorized training partition; the prior compatible bundle is retained only for independent pre/post evaluation"
  }));
  dependencies.onProgress?.(Object.freeze({
   event:"statistical-checkpoint-invalidated-for-full-retrain",
   reason:"explicit full retrain rebuilds statistical, neural and specialist engines from the complete authorized training partition; the prior checkpoint bundle remains evaluation-only"
  }));
 }else if(forceNeuralRetrain&&previousNeuralCheckpoint){
  const invalidatedNeuralSourceCount=previousNeuralCheckpoint.sourceIds.length;
  // Preserve the legacy/previous snapshot in baselineNeuralCheckpoint only.
  // Clearing this training reference forces all neural tensors to initialize
  // from scratch while leaving statistical and specialist weights untouched.
  previousNeuralCheckpoint=null;
  dependencies.onProgress?.(Object.freeze({
   event:"neural-checkpoint-invalidated-for-neural-retrain",
   scope:"neural-only",
   sourceCount:invalidatedNeuralSourceCount,
   baselinePreservedForEvaluation:baselineNeuralCheckpoint!==null,
   trainingWeightsResumed:false,
   statisticalCheckpointPreserved:previousStatisticalProfile!==null,
   specialistCheckpointPreserved:specialistReuseCheckpointBundle?.specialistCheckpoint!==undefined
  }));
 }
 if(options.forceNeuralRetrain!==undefined&&typeof options.forceNeuralRetrain!=="boolean")fail("forceNeuralRetrain must be a boolean.","INVALID_FORCE_NEURAL_RETRAIN");
 const priorSourceLedgerVersionsForPreflight=new Set((previousCheckpointBundle?.sourceLedger??[]).map(item=>item?.sourceVersionId).filter(value=>typeof value==="string"));
 const priorSourceLedgerMatchesForPreflight=Boolean(previousCheckpointBundle)&&
  priorSourceLedgerVersionsForPreflight.size===currentSourceVersionIds.size&&
  [...currentSourceVersionIds].every(sourceVersionId=>priorSourceLedgerVersionsForPreflight.has(sourceVersionId));
 const specialistSchemaMatchesForPreflight=previousCheckpointBundle?.specialistCheckpoint?.schema===RUNTIME30_SPECIALIST_CORPUS_SCHEMA;
 const trainingCandidateWillBeCreated=forceFullRetrain||forceNeuralRetrain||
  !previousCheckpointBundle||!previousNeuralCheckpoint||!previousStatisticalProfile||
  accumulator.totalRecords>0||!priorSourceLedgerMatchesForPreflight||!specialistSchemaMatchesForPreflight;
 dependencies.onProgress?.(Object.freeze({
  event:"training-source-diversity-audited",
  candidateTrainingWillExecute:trainingCandidateWillBeCreated,
  minimumDistinctTrainingSourcesPerLanguage:RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE,
  trainingSourcesPerLanguage
 }));
 if(trainingCandidateWillBeCreated){
  // Fail before statistical profile creation, specialist workers or neural SGD.
  // The promotion gate repeats this assertion after evaluation as defense in depth.
  assertRuntime30TrainingSourceCountsPerLanguage(trainingSourcesPerLanguage,EXPECTED_LANGUAGES);
 }
 if(forceNeuralRetrain&&previousNeuralCheckpoint){
  const invalidatedNeuralSourceCount=previousNeuralCheckpoint.sourceIds.length;
  // Forced neural retraining rebuilds all trainable neural parameters from the
  // current authorized training partition. Keep the prior checkpoint only in
  // baselineNeuralCheckpoint for independent pre/post evaluation; never seed
  // the new model with old weights or count a replay as new learning.
  // Statistical and specialist checkpoints keep their normal delta/reuse paths.
  previousNeuralCheckpoint=null;
  dependencies.onProgress?.(Object.freeze({
   event:"neural-checkpoint-invalidated-for-neural-retrain",
   scope:"neural-only",
   invalidatedSourceCount:invalidatedNeuralSourceCount,
   baselinePreservedForEvaluation:baselineNeuralCheckpoint!==null,
   trainingWeightsResumed:false,
   sharedTensorsFrozen:false,
   reason:"RUNTIME30_FORCE_NEURAL_RETRAIN rebuilds all trainable neural tensors from approved training sources; the prior checkpoint is evaluation-only"
  }));
 }
 const previousStatisticalSourceIds=new Set((previousStatisticalProfile?.languages??[]).flatMap(language=>language.sources??[]));
 const bootstrapStatisticalBaselineRequired=baselineStatisticalProfile===null;
 const bootstrapStatisticalAccumulator=bootstrapStatisticalBaselineRequired?createCharacterNgramAccumulator():null;
 const bootstrapStatisticalCodePointsByLanguage=new Map(EXPECTED_LANGUAGES.map(language=>[language,0]));
 for(const document of statisticalTrainingDocuments){
  if(previousStatisticalSourceIds.has(document.sourceId))continue;
  const sourceId=document.sourceId.slice(0,document.sourceId.indexOf("@"));
  const source=allowedSources.get(sourceId);
  if(!source)fail("Versioned statistical training document is not in the owner allowlist.","SOURCE_NOT_ALLOWLISTED");
  if(bootstrapStatisticalAccumulator){
   // First-release comparison baseline: use the first half of every already
   // partitioned training segment. Complete-work holdouts were removed earlier.
   // This baseline is evaluation-only and never becomes initialization weights.
   const prefix=takeRuntime30UnicodePrefix(document.text,RUNTIME30_BOOTSTRAP_STATISTICAL_BASELINE_FRACTION);
   if(prefix.length>0){
    bootstrapStatisticalCodePointsByLanguage.set(
     source.languageBase,
     (bootstrapStatisticalCodePointsByLanguage.get(source.languageBase)??0)+countUnicodeCodePoints(prefix)
    );
    forEachRuntime30UnicodeChunk(prefix,RECORD_CHUNK_CODE_POINTS,chunk=>{
     addCharacterNgramRecord(bootstrapStatisticalAccumulator,{
      languageBase:source.languageBase,
      sourceLanguageCode:source.iso6393,
      text:chunk,
      source:document.sourceId,
      license:source.workLicense
     });
    });
   }
  }
  forEachRuntime30UnicodeChunk(document.text,RECORD_CHUNK_CODE_POINTS,chunk=>{
   addCharacterNgramRecord(accumulator,{
    languageBase:source.languageBase,
    sourceLanguageCode:source.iso6393,
    text:chunk,
    source:document.sourceId,
    license:source.workLicense
   });
  });
 }
 const trainingCodePointsByLanguage=new Map(EXPECTED_LANGUAGES.map(language=>[language,0]));
 for(const row of trainingSourceRows)trainingCodePointsByLanguage.set(row.languageBase,(trainingCodePointsByLanguage.get(row.languageBase)??0)+row.trainingCodePoints);
 for(const languageBase of EXPECTED_LANGUAGES){
  if((trainingCodePointsByLanguage.get(languageBase)??0)<MIN_CODE_POINTS)fail("Combined training text after independent-work reservation is insufficient for "+languageBase,"LANGUAGE_TEXT_TOO_SHORT");
 }
 const observedSourceIds=new Set(sourceRows.map(row=>row.sourceId));
 if(observedSourceIds.size!==sourceRows.length||sourceRows.some(row=>!allowedSources.has(row.sourceId)))fail("Training contains a duplicate or non-allowlisted source.","RUNTIME30_TRAINING_SOURCE_COVERAGE_INCOMPLETE");
 if(EXPECTED_LANGUAGES.some(language=>!languageSeen.has(language)))fail("One or more target languages have no acquired training source.","RUNTIME30_TRAINING_COVERAGE_INCOMPLETE");
 const metadataCanonical=JSON.stringify(sourceRows);
 const provenanceSha256=sha256(metadataCanonical);
 let profile;
 if(accumulator.totalRecords>0){
  const deltaProfile=finalizeCharacterNgramModel(accumulator,{alpha:0.1,manifestSha256:provenanceSha256});
  profile=previousStatisticalProfile
   ?mergeCharacterNgramModels(previousStatisticalProfile,deltaProfile,{manifestSha256:provenanceSha256})
   :deltaProfile;
 }else if(previousStatisticalProfile){
  profile={...previousStatisticalProfile,manifestSha256:provenanceSha256};
 }else{
  fail("No statistical source records were available for either a first training or a checkpoint delta.","STATISTICAL_TRAINING_EMPTY");
 }
 if(profile.languageCount!==30||profile.languages.length!==30||EXPECTED_LANGUAGES.some(language=>!profile.languages.some(item=>item.languageBase===language))){
  fail("Merged statistical checkpoint does not cover all 30 required languages.","STATISTICAL_TRAINING_COVERAGE_INCOMPLETE");
 }
 let statisticalBaselineEvaluationKind=baselineStatisticalProfile?"previous-compatible-checkpoint":null;
 if(bootstrapStatisticalAccumulator){
  if(bootstrapStatisticalAccumulator.totalRecords<1||
     EXPECTED_LANGUAGES.some(language=>(bootstrapStatisticalCodePointsByLanguage.get(language)??0)<1)){
   fail("Same-cycle statistical baseline did not obtain training-only text for all 30 languages.","STATISTICAL_BOOTSTRAP_BASELINE_INCOMPLETE");
  }
  const bootstrapProfile=finalizeCharacterNgramModel(bootstrapStatisticalAccumulator,{
   alpha:0.1,
   manifestSha256:sha256(provenanceSha256+":runtime30-same-cycle-half-text-baseline-v1")
  });
  if(bootstrapProfile.languageCount!==30||bootstrapProfile.languages.length!==30||
     EXPECTED_LANGUAGES.some(language=>!bootstrapProfile.languages.some(item=>item.languageBase===language))){
   fail("Same-cycle statistical baseline must cover all 30 languages.","STATISTICAL_BOOTSTRAP_BASELINE_INCOMPLETE");
  }
  baselineStatisticalProfile=bootstrapProfile;
  statisticalBaselineEvaluationKind="same-cycle-half-training-text";
  dependencies.onProgress?.(Object.freeze({
   event:"statistical-bootstrap-baseline-ready",
   baselineKind:statisticalBaselineEvaluationKind,
   languages:bootstrapProfile.languageCount,
   records:bootstrapProfile.totalRecords,
   trainingOnly:true,
   completeWorkHoldoutsUsed:false,
   perLanguageCodePoints:Object.freeze(Object.fromEntries(bootstrapStatisticalCodePointsByLanguage))
  }));
  const bootstrapCrossWorkSelections=[];
  const acceptedBootstrapLanguages=[];
  const rolledBackBootstrapLanguages=[];
  const sourceMetadataByVersion=new Map();
  for(const source of sourceRows){
   sourceMetadataByVersion.set(source.sourceId,source);
  }
  for(const languageBase of EXPECTED_LANGUAGES){
   const documents=statisticalTrainingDocuments.filter(document=>document.languageTag===languageBase);
   const sourceIds=[...new Set(documents.map(document=>document.sourceId))].sort();
   if(sourceIds.length<2){
    rolledBackBootstrapLanguages.push(languageBase);
    bootstrapCrossWorkSelections.push(Object.freeze({
     languageBase,accepted:false,reason:"insufficient-bootstrap-cross-work-source-count",
     sourceCount:sourceIds.length,sourceHoldoutsCompared:0
    }));
    continue;
   }
   const sourceMetadata=sourceIds.map(sourceVersionId=>{
    const sourceId=sourceVersionId.split("@",1)[0];
    const source=sourceMetadataByVersion.get(sourceId);
    if(!source)fail("Bootstrap cross-work source is not in the exact owner allowlist: "+sourceId,"SOURCE_NOT_ALLOWLISTED");
    return source;
   });
   const sourceFamilyKeys=sourceMetadata.map(resolveRuntime30TrainingSourceFamilyKey);
   const sourceHoldoutCountById=new Map();
   for(const entry of holdoutSamples.get(languageBase)??[]){
    if(typeof entry?.sourceId==="string"&&typeof entry.text==="string"&&entry.text.length>0){
     sourceHoldoutCountById.set(entry.sourceId,(sourceHoldoutCountById.get(entry.sourceId)??0)+countUnicodeCodePoints(entry.text));
    }
   }
   const missingSourceHoldouts=sourceIds.filter(sourceId=>(sourceHoldoutCountById.get(sourceId)??0)<1);
   if(missingSourceHoldouts.length>0){
    rolledBackBootstrapLanguages.push(languageBase);
    bootstrapCrossWorkSelections.push(Object.freeze({
     languageBase,accepted:false,reason:"bootstrap-cross-work-holdout-unavailable",
     sourceCount:sourceIds.length,sourceHoldoutsCompared:0
    }));
    continue;
   }
   const buildFoldProfile=(template,trainingSourceIds,heldOutSourceId,baselineOnly)=>{
    const included=new Set(trainingSourceIds);
    const foldAccumulator=createCharacterNgramAccumulator();
    for(const document of documents){
     if(!included.has(document.sourceId))continue;
     const sourceId=document.sourceId.split("@",1)[0];
     const source=sourceMetadataByVersion.get(sourceId);
     if(!source)fail("Bootstrap fold training source is not in the exact owner allowlist: "+sourceId,"SOURCE_NOT_ALLOWLISTED");
     const text=baselineOnly
      ?takeRuntime30UnicodePrefix(document.text,RUNTIME30_BOOTSTRAP_STATISTICAL_BASELINE_FRACTION)
      :document.text;
     if(text.length===0)continue;
     forEachRuntime30UnicodeChunk(text,RECORD_CHUNK_CODE_POINTS,chunk=>{
      addCharacterNgramRecord(foldAccumulator,{
       languageBase,sourceLanguageCode:source.iso6393,text:chunk,
       source:document.sourceId,license:source.workLicense
      });
     });
    }
    if(foldAccumulator.totalRecords<1)return null;
    const foldManifestSha256=sha256(
     "runtime30-bootstrap-statistical-fold-v1\\u0000"+
     provenanceSha256+"\\u0000"+languageBase+"\\u0000"+heldOutSourceId+"\\u0000"+
     (baselineOnly?"baseline":"candidate")+"\\u0000"+[...trainingSourceIds].sort().join("\\u0000")
    );
    const foldModel=finalizeCharacterNgramModel(foldAccumulator,{
     alpha:0.1,manifestSha256:foldManifestSha256
    });
    if(foldModel.languages.length!==1||foldModel.languages[0]?.languageBase!==languageBase){
     fail("Bootstrap fold model did not produce exactly its target language: "+languageBase,"STATISTICAL_BOOTSTRAP_FOLD_INVALID");
    }
    const target=template.languages.find(item=>item.languageBase===languageBase);
    if(!target)fail("Bootstrap fold template omitted target language: "+languageBase,"STATISTICAL_BOOTSTRAP_FOLD_INVALID");
    const languages=template.languages.map(item=>item.languageBase===languageBase?foldModel.languages[0]:item);
    return {
     ...template,
     totalRecords:languages.reduce((total,item)=>total+item.recordCount,0),
     languageCount:languages.length,
     manifestSha256:sha256(foldManifestSha256+"\\u0000"+template.manifestSha256),
     languages
    };
   };
   const evaluateFoldHoldout=(foldProfile,sourceVersionId)=>{
    const pieces=(holdoutSamples.get(languageBase)??[])
     .filter(entry=>entry.sourceId===sourceVersionId&&typeof entry.text==="string")
     .map(entry=>entry.text);
    if(pieces.length===0)fail("Bootstrap cross-work source holdout disappeared: "+sourceVersionId,"STATISTICAL_CROSS_WORK_HOLDOUT_MISSING");
    const sample=takeRuntime30UnicodePrefixByCodePoints(pieces.join("\n"),4000);
    if(sample.length===0)fail("Bootstrap cross-work source holdout is empty: "+sourceVersionId,"STATISTICAL_CROSS_WORK_HOLDOUT_MISSING");
    const ranked=scoreTextWithCharacterNgramProfiles(foldProfile,sample)
     .filter(candidate=>Number.isFinite(candidate.score))
     .sort((left,right)=>right.score-left.score||left.languageBase.localeCompare(right.languageBase));
    if(ranked.length!==EXPECTED_LANGUAGES.length)fail("Bootstrap fold holdout did not rank all 30 language profiles: "+languageBase,"STATISTICAL_BOOTSTRAP_FOLD_EVALUATION_INCOMPLETE");
    const expectedIndex=ranked.findIndex(candidate=>candidate.languageBase===languageBase);
    const expected=ranked[expectedIndex];
    const strongestAlternative=ranked.find(candidate=>candidate.languageBase!==languageBase);
    const top=ranked[0],runnerUp=ranked[1];
    if(expectedIndex<0||!expected||!strongestAlternative||!top||!runnerUp)fail("Bootstrap fold holdout omitted a required language score: "+languageBase,"STATISTICAL_BOOTSTRAP_FOLD_EVALUATION_INCOMPLETE");
    return [{
     languageBase,sourceId:sourceVersionId,
     predictedTop1:top.languageBase,
     correctTop1:top.languageBase===languageBase,
     correctTop3:expectedIndex<3,
     rankOfExpectedLanguage:expectedIndex+1,
     top1ScoreMargin:top.score-runnerUp.score,
     expectedLanguageScore:expected.score,
     expectedLanguageScoreGap:expected.score-strongestAlternative.score
    }];
   };
   const selection=selectRuntime30StatisticalBootstrapProfileUsingCrossWorkHoldout({
    languageBase,sourceIds,holdoutSourceIds:sourceIds,sourceFamilyKeys,sourceMetadata,
    minimumSourceFamilies:2,minimumCrossFamilyTrainingSources:3,minimumSingleFamilyWorks:5,
    minimumSingleFamilyAuthors:5,minimumSingleFamilyTrainingSources:4,
    buildBaselineProfile:(trainingSourceIds,heldOutSourceId)=>
     buildFoldProfile(bootstrapProfile,trainingSourceIds,heldOutSourceId,true),
    buildCandidateProfile:(trainingSourceIds,heldOutSourceId)=>
     buildFoldProfile(profile,trainingSourceIds,heldOutSourceId,false),
    evaluateHoldout:evaluateFoldHoldout
   });
   if(selection.accepted){
    acceptedBootstrapLanguages.push(languageBase);
    bootstrapCrossWorkSelections.push(Object.freeze({
     languageBase,accepted:true,reason:selection.reason,
     sourceCount:sourceIds.length,sourceHoldoutsCompared:selection.sourceHoldoutsCompared,
     improvedMetrics:selection.improvedMetrics,sourceFamilyPolicy:selection.sourceFamilyPolicy
    }));
   }else{
    rolledBackBootstrapLanguages.push(languageBase);
    bootstrapCrossWorkSelections.push(Object.freeze({
     languageBase,accepted:false,reason:selection.reason,
     sourceCount:sourceIds.length,sourceHoldoutsCompared:selection.sourceHoldoutsCompared,
     regressionCount:selection.regressions.length,sourceFamilyPolicy:selection.sourceFamilyPolicy
    }));
   }
  }
  const bootstrapSelectedLanguages=profile.languages.map(candidate=>{
   if(!rolledBackBootstrapLanguages.includes(candidate.languageBase))return candidate;
   const baseline=bootstrapProfile.languages.find(item=>item.languageBase===candidate.languageBase);
   if(!baseline)fail("Bootstrap rollback baseline omitted "+candidate.languageBase,"STATISTICAL_BOOTSTRAP_BASELINE_INCOMPLETE");
   return baseline;
  });
  profile={
   ...profile,
   languages:bootstrapSelectedLanguages,
   totalRecords:bootstrapSelectedLanguages.reduce((total,item)=>total+item.recordCount,0),
   languageCount:bootstrapSelectedLanguages.length,
   manifestSha256:sha256(
    "runtime30-statistical-bootstrap-cross-work-selection-v1\\u0000"+
    provenanceSha256+"\\u0000"+
    acceptedBootstrapLanguages.sort().join("\\u0000")+"\\u0000"+
    rolledBackBootstrapLanguages.sort().join("\\u0000")
   )
  };
  statisticalBaselineEvaluationKind="same-cycle-half-training-text";
  dependencies.onProgress?.(Object.freeze({
   event:"statistical-bootstrap-cross-work-selection",
   selectionScope:"bootstrap-leave-one-source-work-out-training-only",
   independentWholeWorkHoldoutUsedForSelection:false,
   languagesCompared:EXPECTED_LANGUAGES.length,
   acceptedLanguageTags:Object.freeze([...acceptedBootstrapLanguages].sort()),
   rolledBackLanguageTags:Object.freeze([...rolledBackBootstrapLanguages].sort()),
   foldsCompared:bootstrapCrossWorkSelections.reduce((total,item)=>total+(item.sourceHoldoutsCompared??0),0),
   selections:Object.freeze(bootstrapCrossWorkSelections)
  }));
 }

 statisticalTrainingDocuments.length=0;
 let profileJson=JSON.stringify(profile,null,2)+"\n";
 let profileSha256=sha256(profileJson);
 let profileBytes=Buffer.byteLength(profileJson,"utf8");
 dependencies.onProgress?.(Object.freeze({event:"statistical-profile-candidate-trained",languageCount:profile.languageCount,trainingRecords:profile.totalRecords,profileSha256,profileBytes}));
 // Launch specialist pretraining before neural training. Both workers consume
 // already-acquired, provenance-checked documents and progress independently.
 const previousSpecialistLedger=new Set((specialistReuseCheckpointBundle?.sourceLedger??[]).map(item=>item.sourceVersionId));
 const specialistSchemaUnchanged=specialistReuseCheckpointBundle?.specialistCheckpoint?.schema===RUNTIME30_SPECIALIST_CORPUS_SCHEMA;
 const specialistSourceLedgerUnchanged=Boolean(specialistReuseCheckpointBundle)&&
  previousSpecialistLedger.size===currentSourceVersionIds.size&&
  [...currentSourceVersionIds].every(sourceVersionId=>previousSpecialistLedger.has(sourceVersionId));
 const sourceLedgerUnchanged=Boolean(specialistReuseCheckpointBundle)&&specialistSchemaUnchanged&&specialistSourceLedgerUnchanged;
 let specialistTrainingMode;
 let specialistTrainingDocumentsUsedThisCycle=0;
 let specialistTrainingSourceIdsThisCycle=new Set();
 let specialistDuplicateSegmentsSkipped=0;
 let specialistCorpusCheckpointPromise;
 let specialistBootstrapBaselinePromise=null;
 let specialistBootstrapBaselineSources=[];
 let specialistBootstrapBaselineKind=null;
 if(sourceLedgerUnchanged){
  specialistTrainingMode="reused-unchanged-checkpoint";
  specialistCorpusCheckpointPromise=Promise.resolve({checkpoint:specialistReuseCheckpointBundle.specialistCheckpoint});
  dependencies.onProgress?.(Object.freeze({event:"specialist-corpus-checkpoint-reused",languageCount:30,layerCount:9,documentsTrained:specialistReuseCheckpointBundle.specialistCheckpoint.documentsTrained}));
 }else{
  const deduplicated=deduplicateSpecialistTrainingDocuments(specialistTrainingDocuments);
  // Holdout leakage is checked by immutable work-level sourceId, never by a version/sample hash.
  const priorSpecialistSources=(baselineCheckpointBundle?.sourceLedger??[])
   .filter(item=>typeof item?.sourceId==="string"&&typeof item?.languageBase==="string")
   .map(item=>({languageTag:item.languageBase,sourceId:item.sourceId}));
  const priorSpecialistCovers30=EXPECTED_LANGUAGES.every(tag=>priorSpecialistSources.some(item=>item.languageTag===tag));
  if(baselineCheckpointBundle?.specialistCheckpoint?.schema===RUNTIME30_SPECIALIST_CORPUS_SCHEMA&&priorSpecialistCovers30){
   specialistBootstrapBaselineKind="previous-compatible-checkpoint";
   specialistBootstrapBaselineSources=priorSpecialistSources;
  }else{
   const bootstrapDocuments=selectRuntime30SpecialistSingleSourceBaselineDocuments(deduplicated.documents);
   specialistBootstrapBaselineKind="bootstrap-one-source-per-language";
   specialistBootstrapBaselineSources=[...new Map(bootstrapDocuments.map(item=>[item.sourceId,{languageTag:item.languageTag,sourceId:item.sourceId}])).values()];
   dependencies.onProgress?.(Object.freeze({
    event:"specialist-distributional-bootstrap-baseline-started",
    languageCount:30,
    sourceCount:specialistBootstrapBaselineSources.length,
    documents:bootstrapDocuments.length,
    policy:"one deterministic authorized training work per language; independent holdout excluded"
   }));
   specialistBootstrapBaselinePromise=trainRuntime30SpecialistCorpusProfilesInWorker(bootstrapDocuments).then(
    checkpoint=>({checkpoint}),
    error=>({error})
   );
  }
  specialistTrainingDocumentsUsedThisCycle=deduplicated.documents.length;
  // Retain source IDs only; document text is released after worker completion.
  // This lets the report count specialist schema-migration rebuilds accurately.
  specialistTrainingSourceIdsThisCycle=new Set(deduplicated.documents.map(document=>document.sourceId));
  specialistDuplicateSegmentsSkipped+=deduplicated.duplicatesSkipped;
  dependencies.onProgress?.(Object.freeze({event:"specialist-corpus-training-started",languageCount:30,trainingDocuments:deduplicated.documents.length,duplicateSegmentsSkipped:deduplicated.duplicatesSkipped,layers:["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","cultural-pragmatics","idioms","ambiguity"],trainingMode:"self-supervised-distributional-pretraining",parallelWith:"neural-training"}));
  specialistCorpusCheckpointPromise=trainRuntime30SpecialistCorpusProfilesInWorker(deduplicated.documents).then(checkpoint=>{
   specialistTrainingMode=!previousCheckpointBundle?"initial-full-corpus-rebuild":
     !specialistSchemaUnchanged
      ?(specialistSourceLedgerUnchanged?"full-corpus-rebuild-after-specialist-schema-change":"full-corpus-rebuild-after-specialist-schema-and-source-change")
      :"full-corpus-rebuild-after-source-expansion";
   return {checkpoint};
  },error=>({error}));
 }
 const deduplicatedVariantSpecialist=deduplicateSpecialistTrainingDocuments(variantSpecialistTrainingDocuments);
 specialistDuplicateSegmentsSkipped+=deduplicatedVariantSpecialist.duplicatesSkipped;
 const variantSpecialistCorpusCheckpointPromise=deduplicatedVariantSpecialist.documents.length>0
  ?trainRuntime30SpecialistCorpusProfilesInWorker(deduplicatedVariantSpecialist.documents).then(checkpoint=>({checkpoint}),error=>({error}))
  :Promise.resolve({checkpoint:null});
 const previousNeuralSources=new Set(previousNeuralCheckpoint?.sourceIds??[]);
 const replayCompatibleBaseline=Boolean(previousNeuralCheckpoint&&forceNeuralRetrain);
 const unseenNeuralDocuments=replayCompatibleBaseline
  ?neuralTrainingDocuments
  :neuralTrainingDocuments.filter(document=>!previousNeuralSources.has(document.sourceId));
 // replayCompatibleBaseline deliberately aliases the full document buffer so
 // authorized sources can be replayed for adapter calibration. Capture lifecycle
 // state before that buffer is released; its later length must not relabel a
 // completed update as a no-op checkpoint diagnostic.
 const neuralTrainingExecutedThisCycle=unseenNeuralDocuments.length>0;
 const neuralTrainingModeThisCycle=forceFullRetrain
  ?"full-corpus-rebuild-from-approved-sources"
  :forceNeuralRetrain
   ?"full-neural-rebuild-from-approved-sources"
   :previousNeuralCheckpoint
    ?(replayCompatibleBaseline?"baseline-preserving-adapter-replay":neuralTrainingExecutedThisCycle?"incremental-checkpoint-resume":"reused-unchanged-checkpoint")
    :"initial-training";
 const neuralEmbeddingSize=resolveRuntime30NeuralEmbeddingSize(forceFullRetrain||forceNeuralRetrain,previousNeuralCheckpoint?.embeddingSize);
 const neuralIncrementalUpdateScope=unseenNeuralDocuments.length===0
  ?"reused-unchanged-checkpoint"
  :previousNeuralCheckpoint?"language-adapters-only":"all-parameters";
 // The checkpoint stores the configured/base learning rate. The neural engine
 // applies its epoch-based decay internally; passing the already-decayed value
 // here makes its exact-compatibility check reject every resumed checkpoint.
 const neuralBaseLearningRate=previousNeuralCheckpoint?.learningRate??RUNTIME30_NEURAL_INITIAL_LEARNING_RATE;
 const neuralAdapterLearningRateScale=neuralIncrementalUpdateScope==="language-adapters-only"
  ?RUNTIME30_NEURAL_ADAPTER_LEARNING_RATE_SCALE:1;
 const neuralEffectiveLearningRate=unseenNeuralDocuments.length===0?0:
  neuralBaseLearningRate/(1+Math.min(previousNeuralCheckpoint?.epochs??0,12))*neuralAdapterLearningRateScale;
 if(unseenNeuralDocuments.length>0){
  dependencies.onProgress?.(Object.freeze({
   event:"neural-training-started",
   languageCount:30,
   trainingDocuments:unseenNeuralDocuments.length,
   contiguousSequencesPerLanguage:12,
   embeddingSize:neuralEmbeddingSize,
   contextWindowSize:8,
   negativeSamples:NEURAL_NEGATIVE_SAMPLES,
   incrementalUpdateScope:neuralIncrementalUpdateScope,
   checkpointBaseLearningRate:neuralBaseLearningRate,
   adapterLearningRateScale:neuralAdapterLearningRateScale,
   effectiveLearningRate:neuralEffectiveLearningRate,
   trainingMode:forceFullRetrain
    ?"full-approved-corpus-rebuild"
    :forceNeuralRetrain
     ?"full-approved-corpus-neural-rebuild"
     :previousNeuralCheckpoint
      ?(replayCompatibleBaseline?"baseline-preserving-authorized-corpus-adapter-replay":"baseline-preserving-new-source-adapter-update")
      :"initial-approved-corpus-training",
   trainingCheckpointResumed:previousNeuralCheckpoint!==null,
   evaluationBaselinePreserved:baselineNeuralCheckpoint!==null,
   sharedTensorsFrozen:neuralIncrementalUpdateScope==="language-adapters-only"
  }));
 }else if(previousNeuralCheckpoint){
  dependencies.onProgress?.(Object.freeze({
   event:"neural-training-reused",
   languageCount:30,
   sourceCount:previousNeuralCheckpoint.sourceIds.length,
   trainingExamples:previousNeuralCheckpoint.training.examples,
   reason:"no-new-approved-source-versions",
   trainingMode:"reused-unchanged-checkpoint"
  }));
 }else{
  fail("No new neural documents or reusable neural checkpoint are available.","NEURAL_TRAINING_EMPTY");
 }
 const neuralVocabularyLimit=previousNeuralCheckpoint?.vocabulary.length??RUNTIME30_NEURAL_MAX_VOCABULARY;
 const neuralComputeScale=RUNTIME30_NEURAL_MAX_VOCABULARY/neuralVocabularyLimit;
 const neuralInitialBudget=Math.max(1_200,Math.floor(RUNTIME30_NEURAL_INITIAL_CODE_POINT_BUDGET*neuralComputeScale));
 const neuralCodePointBudget=previousNeuralCheckpoint
  ?Math.min(NEURAL_MAX_CUMULATIVE_EXAMPLES-previousNeuralCheckpoint.training.examples,neuralInitialBudget)
  :neuralInitialBudget;
 const sampledNeural=unseenNeuralDocuments.length>0
  ?capRuntime30NeuralTrainingDocuments(unseenNeuralDocuments,neuralCodePointBudget,{
   // Previous independent holdout scores identify these as the weakest
   // next-codepoint predictors. Weighting affects training exposure only;
   // holdout sampling remains separately balanced and source-disjoint.
   languageWeights:{ja:2,th:2,zh:2,tr:2}
  })
  :{documents:[],sourceCount:0,codePointsUsed:0,perSourceBudget:0};
 const selectedNeuralDocuments=sampledNeural.documents;
 const neuralTrainingLanguageCoverage=(()=>{
  const coverage=new Map();
  for(const document of selectedNeuralDocuments){
   const item=coverage.get(document.languageTag)??{sources:new Set(),documents:0,codePoints:0,text:""};
   item.sources.add(document.sourceId);
   item.documents++;
   item.codePoints+=countUnicodeCodePoints(document.text);
   item.text+=document.text;
   coverage.set(document.languageTag,item);
  }
  // Always emit one row for each required base language. Incremental cycles may
  // add data for only one language; explicit zero rows prevent omissions from
  // being mistaken for full 30-language neural updates.
  return Object.freeze([...EXPECTED_LANGUAGES].sort().map(languageTag=>{
   const item=coverage.get(languageTag);
   if(!item)return Object.freeze({
    languageTag,sourceCount:0,documentCount:0,codePoints:0,
    letterCodePoints:0,expectedScripts:RUNTIME30_EXPECTED_SCRIPTS[languageTag]??[],
    expectedScriptCodePoints:0,expectedScriptRatio:0,observedScripts:Object.freeze({})
   });
   const scripts=summarizeRuntime30Scripts(item.text,languageTag);
   return Object.freeze({
    languageTag,sourceCount:item.sources.size,documentCount:item.documents,codePoints:item.codePoints,
    letterCodePoints:scripts.letterCodePoints,expectedScripts:scripts.expectedScripts,
    expectedScriptCodePoints:scripts.expectedScriptCodePoints,
    expectedScriptRatio:scripts.expectedScriptRatio,observedScripts:scripts.observedScripts
   });
  }));
 })();
 if(forceNeuralRetrain){
  const selectedLanguages=new Set(selectedNeuralDocuments.map(document=>document.languageTag));
  const selectedSources=new Set(selectedNeuralDocuments.map(document=>document.sourceId));
  const expectedNewSources=new Set(neuralTrainingDocuments
   .filter(document=>!previousNeuralSources.has(document.sourceId))
   .map(document=>document.sourceId));
  if(previousNeuralCheckpoint){
   const baselineCoversAllLanguages=previousNeuralCheckpoint.languageTags.length===30&&
    EXPECTED_LANGUAGES.every(language=>previousNeuralCheckpoint.languageTags.includes(language));
   const expectedSources=replayCompatibleBaseline?neuralTrainingSourceVersions:expectedNewSources;
   const selectedEveryExpectedSource=selectedSources.size===expectedSources.size&&
    [...expectedSources].every(sourceId=>selectedSources.has(sourceId));
   if(!baselineCoversAllLanguages||!selectedEveryExpectedSource){
    fail("A baseline-preserving neural adapter update must cover its complete authorized source scope and retain all 30 base-language adapters; selected/expected sources: "+selectedSources.size+"/"+expectedSources.size,"NEURAL_ADAPTER_UPDATE_COVERAGE_INCOMPLETE");
   }
   dependencies.onProgress?.(Object.freeze({
    event:replayCompatibleBaseline?"neural-baseline-preserving-full-corpus-adapter-replay-coverage":"neural-baseline-preserving-adapter-coverage",
    languageCount:previousNeuralCheckpoint.languageTags.length,
    updatedLanguageCount:selectedLanguages.size,
    sourceCount:selectedSources.size,
    expectedNewSourceCount:expectedNewSources.size,
    replayedSourceCount:replayCompatibleBaseline?[...selectedSources].filter(sourceId=>previousNeuralSources.has(sourceId)).length:0,
    baselineSourceCount:previousNeuralCheckpoint.sourceIds.length,
    codePointsUsed:sampledNeural.codePointsUsed,
    codePointBudget:neuralCodePointBudget,
    sharedTensorsFrozen:true,
    perLanguage:Object.freeze(neuralTrainingLanguageCoverage.map(row=>Object.freeze({
     languageTag:row.languageTag,sourceCount:row.sourceCount,documentCount:row.documentCount,codePoints:row.codePoints,
     baselineAdapterRetained:row.codePoints===0
    }))),
    holdoutSourceCount:independentHoldoutSourceVersions.size,
    holdoutLeakCount:sourcePartition.heldoutTrainingLeakCount
   }));
  }else{
   const missingLanguages=EXPECTED_LANGUAGES.filter(language=>!selectedLanguages.has(language));
   const expectedSourceCount=neuralTrainingSourceVersions.size;
   if(missingLanguages.length>0||selectedSources.size!==expectedSourceCount){
    fail("An initial neural full rebuild must consume every non-holdout training source across all 30 base languages; missing languages: "+missingLanguages.join(", ")+"; selected/expected sources: "+selectedSources.size+"/"+expectedSourceCount,"NEURAL_FULL_RETRAIN_COVERAGE_INCOMPLETE");
   }
   dependencies.onProgress?.(Object.freeze({
    event:"neural-full-corpus-rebuild-coverage",
    languageCount:selectedLanguages.size,
    sourceCount:selectedSources.size,
    codePointsUsed:sampledNeural.codePointsUsed,
    codePointBudget:neuralCodePointBudget,
    perLanguage:Object.freeze(neuralTrainingLanguageCoverage.map(row=>Object.freeze({
     languageTag:row.languageTag,sourceCount:row.sourceCount,documentCount:row.documentCount,codePoints:row.codePoints
    }))),
    holdoutSourceCount:independentHoldoutSourceVersions.size,
    holdoutLeakCount:sourcePartition.heldoutTrainingLeakCount
   }));
  }
 }
 if(unseenNeuralDocuments.length>0){
  dependencies.onProgress?.(Object.freeze({event:"neural-training-sample-selected",sourceCount:sampledNeural.sourceCount,codePointsUsed:sampledNeural.codePointsUsed,codePointBudget:neuralCodePointBudget,maxVocabulary:neuralVocabularyLimit,policy:"balanced-by-language-then-source; contiguous center windows per interleaved source block; source and block boundaries preserved"}));
 }
 let neuralInCycleBaselineCheckpoint=null;
 let neuralCheckpoint;
let neuralEpochSelectionSummary=Object.freeze({
 status:"not-applicable",
 epochsRequested:0,
 epochsEvaluated:0,
 selectedEpoch:null,
 validationHoldoutScope:"not-run",
 independentHoldoutUsedForSelection:false,
 evaluations:Object.freeze([])
});
const requestedNeuralEpochs=resolveRuntime30NeuralEpochs();
const neuralTrainingOptions={
 authorizedSourceIds:new Set(selectedNeuralDocuments.map(document=>document.sourceId)),
 manifestSha256:provenanceSha256,
 seed:30120626,
 learningRate:neuralBaseLearningRate,
 embeddingSize:neuralEmbeddingSize,
 maxVocabulary:neuralVocabularyLimit,
 negativeSamples:NEURAL_NEGATIVE_SAMPLES,
 incrementalUpdateScope:neuralIncrementalUpdateScope==="reused-unchanged-checkpoint"?"all-parameters":neuralIncrementalUpdateScope,
 adapterLearningRateScale:neuralAdapterLearningRateScale,
 ...(replayCompatibleBaseline?{allowAuthorizedReplayForAdapterCalibration:true}:{}),
 ...(previousNeuralCheckpoint?{initialCheckpoint:previousNeuralCheckpoint}:{})
};
if(previousNeuralCheckpoint&&unseenNeuralDocuments.length===0){
 neuralCheckpoint=Object.freeze({...previousNeuralCheckpoint,manifestSha256:provenanceSha256});
 neuralEpochSelectionSummary=Object.freeze({
  status:"checkpoint-reused",
  epochsRequested:0,
  epochsEvaluated:0,
  selectedEpoch:neuralCheckpoint.epochs,
  validationHoldoutScope:"not-run",
  independentHoldoutUsedForSelection:false,
  evaluations:Object.freeze([])
 });
}else if(neuralIncrementalUpdateScope==="all-parameters"&&selectedNeuralDocuments.length>0){
 // Use one entire disjoint work per language for epoch/rate selection. The
 // independently reserved release works remain untouched until final acceptance.
 const selectionHoldoutBudget=Math.max(1_000,Math.floor(NEURAL_HOLDOUT_CODE_POINT_BUDGET*neuralComputeScale));
 const selectionHoldout=capRuntime30NeuralTrainingDocuments(
  neuralCrossWorkSelectionHoldoutDocuments,selectionHoldoutBudget
 );
 const developmentSourceVersions=new Set(selectionHoldout.documents.map(document=>document.sourceId));
 const developmentLanguages=new Set(selectionHoldout.documents.map(document=>document.languageTag));
 if(selectionHoldout.documents.length===0||developmentSourceVersions.size!==30||
    developmentLanguages.size!==30||
    EXPECTED_LANGUAGES.some(language=>!developmentLanguages.has(language))){
  fail("Cross-work neural development holdout must contain one source-disjoint whole work for all 30 languages.",
   "NEURAL_CROSS_WORK_DEVELOPMENT_HOLDOUT_INCOMPLETE");
 }
 const selectionTrainingDocuments=selectedNeuralDocuments.filter(
  document=>!developmentSourceVersions.has(document.sourceId)
 );
 const selectionTrainingSourceIds=new Set(selectionTrainingDocuments.map(document=>document.sourceId));
 const selectionTrainingSourcesByLanguage=new Map(EXPECTED_LANGUAGES.map(language=>[language,new Set()]));
 for(const document of selectionTrainingDocuments){
  selectionTrainingSourcesByLanguage.get(document.languageTag)?.add(document.sourceId);
 }
 const insufficientFoldLanguages=EXPECTED_LANGUAGES.filter(language=>
  (selectionTrainingSourcesByLanguage.get(language)?.size??0)<
   RUNTIME30_NEURAL_CROSS_WORK_DEVELOPMENT_POLICY.minimumRemainingTrainingSources
 );
 if(insufficientFoldLanguages.length>0){
  fail("Cross-work neural fold fitting requires at least two distinct training works per language after reserving development and release holdouts: "+insufficientFoldLanguages.join(","),
   "NEURAL_CROSS_WORK_DEVELOPMENT_TRAINING_COVERAGE_INCOMPLETE");
 }
 if(selectionTrainingDocuments.some(document=>developmentSourceVersions.has(document.sourceId))){
  fail("Neural development works leaked into the fold-training partition.","NEURAL_CROSS_WORK_DEVELOPMENT_LEAKAGE");
 }
 const selectionHoldoutEvaluationOptions={
  authorizedEvaluationSourceIds:developmentSourceVersions,
  requireDisjointSources:true
 };
 const evaluateCrossWorkDevelopmentHoldout=checkpoint=>{
  const evaluation=evaluateRuntime30NeuralModel(
   checkpoint,selectionHoldout.documents,selectionHoldoutEvaluationOptions
  );
  if(evaluation.trainingSourceOverlapCount!==0||evaluation.holdoutScope!=="independent-sources"){
   fail("Neural development evaluation must be source-disjoint from the fold-training checkpoint.",
    "NEURAL_CROSS_WORK_DEVELOPMENT_LEAKAGE");
  }
  return evaluation;
 };
 const selectionNeuralTrainingOptions={
  ...neuralTrainingOptions,
  authorizedSourceIds:selectionTrainingSourceIds
 };
 delete selectionNeuralTrainingOptions.initialCheckpoint;
 // Initialize fold-only weights from scratch. The fold model never sees the
 // development works, while every per-language epoch comparison uses those
 // complete held-out works rather than interleaved fragments from training works.
 const foldInitialization=await trainRuntime30NeuralModelInWorker(
  selectionTrainingDocuments,{
   ...selectionNeuralTrainingOptions,
   epochs:0,
   initializationOnly:true
  }
 );
 let latestCheckpoint=await trainRuntime30NeuralModelInWorker(
  selectionTrainingDocuments,{
   ...selectionNeuralTrainingOptions,
   epochs:RUNTIME30_BOOTSTRAP_NEURAL_BASELINE_EPOCHS,
   initialCheckpoint:foldInitialization,
   allowAuthorizedReplayForFullParameterTraining:true
  }
 );
 const bootstrapParameterUpdates=latestCheckpoint.training.parameterUpdateSummary;
 if(latestCheckpoint.training.initializedOnly===true||
    latestCheckpoint.epochs!==RUNTIME30_BOOTSTRAP_NEURAL_BASELINE_EPOCHS||
    latestCheckpoint.training.examples<=0||
    !Number.isSafeInteger(bootstrapParameterUpdates?.changedParameterCount)||
    bootstrapParameterUpdates.changedParameterCount<1){
  fail("The first cross-work neural SGD epoch did not produce verifiable parameter updates.",
   "NEURAL_BOOTSTRAP_EPOCH_NO_VERIFIED_UPDATE");
 }
 dependencies.onProgress?.(Object.freeze({
  event:"neural-bootstrap-update-verified",
  baselineKind:"cross-work-development-fold-initialization",
  epochsCompleted:latestCheckpoint.epochs,
  trainingExamples:latestCheckpoint.training.examples,
  changedParameterCount:bootstrapParameterUpdates.changedParameterCount,
  parameterDelta:bootstrapParameterUpdates.totalAbsoluteDelta,
  selectionTrainingSourceCount:selectionTrainingSourceIds.size,
  developmentSourceCount:developmentSourceVersions.size,
  releaseHoldoutUsedForSelection:false
 }));
 let bestCheckpoint=latestCheckpoint;
 let bestEvaluation=evaluateCrossWorkDevelopmentHoldout(bestCheckpoint);
 if(!Number.isFinite(bestEvaluation.meanNegativeLogLikelihood))
  fail("First neural epoch produced a non-finite cross-work development NLL.","NEURAL_EPOCH_SELECTION_METRIC_INVALID");
 let selectedEpoch=RUNTIME30_BOOTSTRAP_NEURAL_BASELINE_EPOCHS;
 let selectedLearningRate=neuralBaseLearningRate;
 const epochSelectionBaselineRows=bestEvaluation.perLanguage.map(row=>({
  languageTag:row.languageTag,
  meanNegativeLogLikelihood:row.meanNegativeLogLikelihood,
  nextCodePointTop1Accuracy:row.nextCodePointTop1Accuracy
 }));
 const epochEvaluations=[Object.freeze({
  epoch:RUNTIME30_BOOTSTRAP_NEURAL_BASELINE_EPOCHS,
  learningRate:neuralBaseLearningRate,
  meanNegativeLogLikelihood:bestEvaluation.meanNegativeLogLikelihood,
  nextCodePointTop1Accuracy:bestEvaluation.nextCodePointTop1Accuracy,
  selectionGuard:Object.freeze({
   eligible:true,comparedLanguages:epochSelectionBaselineRows.length,
   regressedLanguageTags:Object.freeze([])
  }),
  perLanguage:Object.freeze(epochSelectionBaselineRows.map(row=>Object.freeze({...row})))
 })];
 for(let epoch=RUNTIME30_BOOTSTRAP_NEURAL_BASELINE_EPOCHS+1;epoch<=requestedNeuralEpochs;epoch++){
  const candidate=await trainRuntime30NeuralModelInWorker(selectionTrainingDocuments,{
   ...selectionNeuralTrainingOptions,
   epochs:1,
   initialCheckpoint:latestCheckpoint,
   allowAuthorizedReplayForFullParameterTraining:true
  });
  const evaluation=evaluateCrossWorkDevelopmentHoldout(candidate);
  if(!Number.isFinite(evaluation.meanNegativeLogLikelihood))
   fail("Neural epoch produced a non-finite cross-work development NLL.","NEURAL_EPOCH_SELECTION_METRIC_INVALID");
  const currentBestPerLanguageRows=bestEvaluation.perLanguage.map(row=>({
   languageTag:row.languageTag,
   meanNegativeLogLikelihood:row.meanNegativeLogLikelihood,
   nextCodePointTop1Accuracy:row.nextCodePointTop1Accuracy
  }));
  const epochQualityGuard=compareRuntime30NeuralEpochQuality(
   currentBestPerLanguageRows,evaluation.perLanguage
  );
  epochEvaluations.push(Object.freeze({
   epoch,
   learningRate:neuralBaseLearningRate,
   meanNegativeLogLikelihood:evaluation.meanNegativeLogLikelihood,
   nextCodePointTop1Accuracy:evaluation.nextCodePointTop1Accuracy,
   selectionGuard:Object.freeze({
    comparisonComplete:epochQualityGuard.eligible,
    noPerLanguageRegression:epochQualityGuard.noPerLanguageRegression,
    comparedLanguages:epochQualityGuard.comparedLanguages,
    regressedLanguageTags:epochQualityGuard.regressedLanguageTags
   }),
   perLanguage:Object.freeze(epochQualityGuard.perLanguage)
  }));
  const selectEpoch=shouldSelectRuntime30NeuralEpochCandidate(
   epochQualityGuard,bestEvaluation,evaluation
  );
  if(selectEpoch){
   bestCheckpoint=candidate;
   bestEvaluation=evaluation;
   selectedEpoch=epoch;
   selectedLearningRate=neuralBaseLearningRate;
  }
  latestCheckpoint=candidate;
 }
 // Compare an alternative rate on the same source-disjoint development works,
 // at exactly the selected epoch count. The final release works are never used
 // for either epoch or learning-rate selection.
 const alternativeLearningRate=Number((
  neuralBaseLearningRate*RUNTIME30_NEURAL_FULL_REBUILD_LR_TRIAL_MULTIPLIER
 ).toPrecision(8));
 const alternativeInitialization=await trainRuntime30NeuralModelInWorker(
  selectionTrainingDocuments,{
   ...selectionNeuralTrainingOptions,
   learningRate:alternativeLearningRate,
   epochs:0,
   initializationOnly:true
  }
 );
 const alternativeCheckpoint=await trainRuntime30NeuralModelInWorker(
  selectionTrainingDocuments,{
   ...selectionNeuralTrainingOptions,
   learningRate:alternativeLearningRate,
   epochs:selectedEpoch,
   initialCheckpoint:alternativeInitialization,
   allowAuthorizedReplayForFullParameterTraining:true
  }
 );
 const alternativeUpdates=alternativeCheckpoint.training.parameterUpdateSummary;
 if(alternativeCheckpoint.training.initializedOnly===true||
    alternativeCheckpoint.epochs!==selectedEpoch||
    !Number.isSafeInteger(alternativeUpdates?.changedParameterCount)||
    alternativeUpdates.changedParameterCount<1){
  fail("Alternative cross-work learning-rate trial did not produce verifiable parameter updates.",
   "NEURAL_LR_TRIAL_NO_PARAMETER_UPDATE");
 }
 const alternativeEvaluation=evaluateCrossWorkDevelopmentHoldout(alternativeCheckpoint);
 if(!Number.isFinite(alternativeEvaluation.meanNegativeLogLikelihood))
  fail("Alternative learning-rate trial produced non-finite cross-work NLL.","NEURAL_LR_TRIAL_METRIC_INVALID");
 const learningRateTrial=compareRuntime30NeuralLearningRateCandidate(
  bestEvaluation.perLanguage,
  alternativeEvaluation.perLanguage,
  RUNTIME30_NEURAL_FULL_REBUILD_LR_MIN_MEAN_NLL_IMPROVEMENT
 );
 const learningRateTrialSummary=Object.freeze({
  status:learningRateTrial.status,
  baselineLearningRate:selectedLearningRate,
  alternativeLearningRate,
  selectedLearningRate:learningRateTrial.selected?alternativeLearningRate:selectedLearningRate,
  baselineEpochs:selectedEpoch,
  candidateEpochs:alternativeCheckpoint.epochs,
  epochs:selectedEpoch,
  baselineMeanNll:learningRateTrial.baselineMeanNll,
  alternativeMeanNll:learningRateTrial.candidateMeanNll,
  meanNllImprovement:learningRateTrial.meanNllImprovement,
  minimumMeanNllImprovement:learningRateTrial.minimumMeanNllImprovement,
  comparedLanguages:learningRateTrial.comparedLanguages,
  regressedLanguageTags:learningRateTrial.regressedLanguageTags,
  releaseHoldoutUsedForSelection:false,
  candidateChangedParameterCount:alternativeUpdates.changedParameterCount,
  candidateParameterDelta:alternativeUpdates.totalAbsoluteDelta,
  perLanguage:learningRateTrial.perLanguage
 });
 if(learningRateTrial.selected){
  bestCheckpoint=alternativeCheckpoint;
  bestEvaluation=alternativeEvaluation;
  selectedEpoch=alternativeCheckpoint.epochs;
  selectedLearningRate=alternativeLearningRate;
 }
 dependencies.onProgress?.(Object.freeze({
  event:"neural-learning-rate-trial-completed",
  ...learningRateTrialSummary
 }));

 // Refit from fresh parameters on every approved non-release training source,
 // including the 30 development works now that model selection is complete.
 // Keep the final release holdout disjoint for the only accepted pre/post gate.
 const fullRebuildTrainingOptions={
  ...neuralTrainingOptions,
  authorizedSourceIds:new Set(selectedNeuralDocuments.map(document=>document.sourceId)),
  learningRate:selectedLearningRate
 };
 delete fullRebuildTrainingOptions.initialCheckpoint;
 delete fullRebuildTrainingOptions.allowAuthorizedReplayForAdapterCalibration;
 const fullRebuildInitialization=await trainRuntime30NeuralModelInWorker(
  selectedNeuralDocuments,{
   ...fullRebuildTrainingOptions,
   epochs:0,
   initializationOnly:true
  }
 );
 const fullRebuildCheckpoint=await trainRuntime30NeuralModelInWorker(
  selectedNeuralDocuments,{
   ...fullRebuildTrainingOptions,
   epochs:selectedEpoch,
   initialCheckpoint:fullRebuildInitialization,
   allowAuthorizedReplayForFullParameterTraining:true
  }
 );
 const finalFullRebuildUpdates=fullRebuildCheckpoint.training.parameterUpdateSummary;
 if(fullRebuildCheckpoint.training.initializedOnly===true||
    fullRebuildCheckpoint.epochs!==selectedEpoch||
    fullRebuildCheckpoint.training.examples<=0||
    !Number.isSafeInteger(finalFullRebuildUpdates?.changedParameterCount)||
    finalFullRebuildUpdates.changedParameterCount<1){
  fail("Final all-source neural refit did not produce verifiable parameter changes.",
   "NEURAL_FULL_REBUILD_NO_PARAMETER_UPDATE");
 }
 neuralInCycleBaselineCheckpoint=fullRebuildInitialization;
 neuralCheckpoint=fullRebuildCheckpoint;
 dependencies.onProgress?.(Object.freeze({
  event:"neural-full-source-refit-completed",
  trainingSourceCount:selectionTrainingSourceIds.size+developmentSourceVersions.size,
  developmentSourceCount:developmentSourceVersions.size,
  releaseHoldoutSourceCount:independentHoldoutSourceVersions.size,
  releaseHoldoutUsedForTraining:false,
  epochs:selectedEpoch,
  learningRate:selectedLearningRate,
  changedParameterCount:finalFullRebuildUpdates.changedParameterCount,
  parameterDelta:finalFullRebuildUpdates.totalAbsoluteDelta
 }));
 neuralEpochSelectionSummary=Object.freeze({
  status:"selected-best-cross-work-development-epoch",
  epochsRequested:requestedNeuralEpochs,
  epochsEvaluated:epochEvaluations.length,
  selectedEpoch,
  selectedLearningRate,
  selectedMeanNegativeLogLikelihood:bestEvaluation.meanNegativeLogLikelihood,
  selectedNextCodePointTop1Accuracy:bestEvaluation.nextCodePointTop1Accuracy,
  validationHoldoutScope:"source-disjoint-whole-work-development",
  validationHoldoutSourceOverlapExpected:false,
  developmentSourceCount:developmentSourceVersions.size,
  developmentCodePointsCompared:selectionHoldout.codePointsUsed,
  developmentHoldoutScope:bestEvaluation.holdoutScope,
  developmentHoldoutTrainingSourceOverlapCount:bestEvaluation.trainingSourceOverlapCount,
  selectionTrainingSourceCount:selectionTrainingSourceIds.size,
  selectionTrainingDevelopmentSourceOverlapCount:0,
  finalRefitOnAllNonReleaseTrainingSources:true,
  releaseHoldoutUsedForSelection:false,
  independentHoldoutUsedForSelection:false,
  selectionMetric:"macro-mean-negative-log-likelihood with per-language NLL and top-1 non-regression on one source-disjoint whole-work development source per language; release holdout remains untouched",
  learningRateTrial:learningRateTrialSummary,
  evaluations:Object.freeze(epochEvaluations)
 });
 dependencies.onProgress?.(Object.freeze({
  event:"neural-epoch-selection-completed",
  ...neuralEpochSelectionSummary
 }));

}else{
 neuralCheckpoint=await trainRuntime30NeuralModelInWorker(selectedNeuralDocuments,{
  ...neuralTrainingOptions,
  epochs:requestedNeuralEpochs
 });
}
let neuralBaselineEvaluationKind=baselineNeuralCheckpoint?"previous-compatible-checkpoint":null;
let neuralParameterDeltaBaselineCheckpoint=baselineNeuralCheckpoint;
let neuralAdapterCalibrationSummary=Object.freeze({
 status:neuralEpochSelectionSummary.status==="selected-best-cross-work-development-epoch"?"superseded-by-epoch-selection":"not-run",
 reason:neuralEpochSelectionSummary.status==="selected-best-internal-holdout-epoch"
  ?"Full-parameter rebuild now selects the best epoch using same-source internal holdout; a separate adapter-only replay pass is not applied."
  :"No all-parameter rebuild requiring adapter calibration was performed.",
 retainedLanguageTags:Object.freeze([]),
 rolledBackLanguageTags:Object.freeze([]),
 unchangedLanguageTags:Object.freeze([])
});
const neuralTrainingExamplesByLanguage=new Map();
 const neuralProcessedSourceIdsThisCycle=new Set();
 const neuralNewSourceIdsThisCycle=new Set();
 let neuralTrainingExamplesNewSourceThisCycle=0;
 let neuralTrainingExamplesReplayedThisCycle=0;
 for(const document of selectedNeuralDocuments){
  neuralProcessedSourceIdsThisCycle.add(document.sourceId);
  const examples=Math.max(0,countUnicodeCodePoints(normalizeUnicodeCanonical(document.text))-1);
  neuralTrainingExamplesByLanguage.set(
   document.languageTag,
   (neuralTrainingExamplesByLanguage.get(document.languageTag)??0)+examples
  );
  if(previousNeuralSources.has(document.sourceId))neuralTrainingExamplesReplayedThisCycle+=examples;
  else{
   neuralTrainingExamplesNewSourceThisCycle+=examples;
   neuralNewSourceIdsThisCycle.add(document.sourceId);
  }
 }
 let neuralTrainingExamplesRetainedThisCycle=[...neuralTrainingExamplesByLanguage.values()].reduce((sum,count)=>sum+count,0);
 let neuralTrainingExamplesRolledBackThisCycle=0;
 let neuralTrainingExamplesUnchangedThisCycle=0;
 let neuralAdapterRollbackSummary=Object.freeze({
  status:neuralIncrementalUpdateScope==="language-adapters-only"?"awaiting-internal-holdout":"not-applicable",
  updatedLanguageCount:neuralTrainingExamplesByLanguage.size,
  retainedLanguageTags:Object.freeze([...neuralTrainingExamplesByLanguage.keys()].sort()),
  rolledBackLanguageTags:Object.freeze([]),
  unchangedLanguageTags:Object.freeze([])
 });
 const neuralHoldoutBudget=Math.max(1_000,Math.floor(NEURAL_HOLDOUT_CODE_POINT_BUDGET*neuralComputeScale));
 const sampledNeuralHoldout=capRuntime30NeuralTrainingDocuments(neuralHoldoutDocuments,neuralHoldoutBudget);
 dependencies.onProgress?.(Object.freeze({event:"neural-holdout-sample-selected",sourceCount:sampledNeuralHoldout.sourceCount,codePointsUsed:sampledNeuralHoldout.codePointsUsed,codePointBudget:neuralHoldoutBudget,policy:"balanced-by-language-then-source; bounded internal diagnostic"}));
 let neuralHoldoutEvaluation=evaluateRuntime30NeuralModel(neuralCheckpoint,sampledNeuralHoldout.documents);
 let neuralHoldoutVocabularyCoverage=evaluateRuntime30NeuralVocabularyCoverage(neuralCheckpoint,sampledNeuralHoldout.documents);
 if(neuralIncrementalUpdateScope==="language-adapters-only"&&previousNeuralCheckpoint&&neuralTrainingExamplesByLanguage.size>0){
  const updatedTags=[...neuralTrainingExamplesByLanguage.keys()].sort();
  const adapterCalibrationHoldoutDocuments=selectRuntime30AdapterCalibrationHoldoutDocuments(
   sampledNeuralHoldout.documents,new Set(previousNeuralCheckpoint.sourceIds),updatedTags
  );
  const adapterCalibrationHoldoutSourceIds=new Set(adapterCalibrationHoldoutDocuments.map(document=>document.sourceId));
  dependencies.onProgress?.(Object.freeze({
   event:"neural-adapter-calibration-holdout-selected",sourceCount:adapterCalibrationHoldoutSourceIds.size,
   documentCount:adapterCalibrationHoldoutDocuments.length,updatedLanguageTags:Object.freeze(updatedTags),
   previousCheckpointDisjoint:true,selectionScope:"new-source-holdout-reserved-for-leave-one-work-out-folds",
   independentWholeWorkHoldoutUsed:false
  }));
  const crossWorkRows=[],foldFailures=[];
  for(const languageTag of updatedTags){
   const languageTrainingDocuments=selectedNeuralDocuments.filter(document=>document.languageTag===languageTag);
   const languageHoldoutDocuments=adapterCalibrationHoldoutDocuments.filter(document=>document.languageTag===languageTag);
   const holdoutSourceIds=[...new Set(languageHoldoutDocuments.map(document=>document.sourceId))].sort();
   for(const heldOutSourceId of holdoutSourceIds){
    const foldTrainingDocuments=languageTrainingDocuments.filter(document=>document.sourceId!==heldOutSourceId);
    const foldTrainingSourceIds=new Set(foldTrainingDocuments.map(document=>document.sourceId));
    if(foldTrainingSourceIds.size<NEURAL_ADAPTER_SELECTION_POLICY.minimumTrainingSourceCount){
     foldFailures.push(Object.freeze({languageTag,sourceId:heldOutSourceId,
      reason:"insufficient-distinct-training-works-after-holdout",trainingSourceCount:foldTrainingSourceIds.size}));
     continue;
    }
    if(foldTrainingSourceIds.has(heldOutSourceId)||[...foldTrainingSourceIds].some(sourceId=>previousNeuralSources.has(sourceId)))
     fail("Neural leave-one-work-out fold overlaps its held-out work or violates the new-source adapter boundary.","NEURAL_ADAPTER_CROSS_WORK_SOURCE_LEAKAGE");
    const foldCandidate=await trainRuntime30NeuralModelInWorker(foldTrainingDocuments,{
     ...neuralTrainingOptions,authorizedSourceIds:foldTrainingSourceIds,
     initialCheckpoint:previousNeuralCheckpoint,epochs:requestedNeuralEpochs
    });
    const evaluationDocuments=languageHoldoutDocuments.filter(document=>document.sourceId===heldOutSourceId);
    const authorizedEvaluationSourceIds=new Set([heldOutSourceId]);
    const baselineFold=evaluateRuntime30NeuralModel(previousNeuralCheckpoint,evaluationDocuments,{authorizedEvaluationSourceIds,requireDisjointSources:true});
    const candidateFold=evaluateRuntime30NeuralModel(foldCandidate,evaluationDocuments,{authorizedEvaluationSourceIds,requireDisjointSources:true});
    const before=baselineFold.perLanguage.find(row=>row.languageTag===languageTag);
    const after=candidateFold.perLanguage.find(row=>row.languageTag===languageTag);
    if(!before||!after||baselineFold.trainingSourceOverlapCount!==0||candidateFold.trainingSourceOverlapCount!==0)
     fail("A neural cross-work fold failed language evaluation or source-disjointness verification.","NEURAL_ADAPTER_CROSS_WORK_EVALUATION_INVALID");
    crossWorkRows.push(Object.freeze({
     languageTag,sourceId:heldOutSourceId,baselineNll:before.meanNegativeLogLikelihood,
     candidateNll:after.meanNegativeLogLikelihood,baselineTop1:before.nextCodePointTop1Accuracy,
     candidateTop1:after.nextCodePointTop1Accuracy,trainingSourceCount:foldTrainingSourceIds.size
    }));
    dependencies.onProgress?.(Object.freeze({
     event:"neural-adapter-cross-work-fold-completed",languageTag,sourceId:heldOutSourceId,
     trainingSourceCount:foldTrainingSourceIds.size,evaluationDocuments:evaluationDocuments.length,
     baselineNll:before.meanNegativeLogLikelihood,candidateNll:after.meanNegativeLogLikelihood,
     baselineTop1:before.nextCodePointTop1Accuracy,candidateTop1:after.nextCodePointTop1Accuracy,
     trainingSourceOverlapCount:candidateFold.trainingSourceOverlapCount
    }));
   }
  }
  const crossWorkSelection=selectRuntime30NeuralAdaptersUsingCrossWorkHoldout(
   neuralCheckpoint,previousNeuralCheckpoint,updatedTags,crossWorkRows,NEURAL_ADAPTER_SELECTION_POLICY
  );
  neuralCheckpoint=crossWorkSelection.checkpoint;
  const sumExamples=languageTags=>languageTags.reduce((sum,tag)=>sum+(neuralTrainingExamplesByLanguage.get(tag)??0),0);
  neuralTrainingExamplesRolledBackThisCycle=sumExamples(crossWorkSelection.rolledBackLanguageTags);
  neuralTrainingExamplesUnchangedThisCycle=sumExamples(crossWorkSelection.unchangedLanguageTags);
  neuralTrainingExamplesRetainedThisCycle=sumExamples(crossWorkSelection.retainedLanguageTags);
  neuralAdapterRollbackSummary=Object.freeze({
   status:"leave-one-source-work-out-selected",updatedLanguageCount:crossWorkSelection.updatedLanguageTags.length,
   retainedLanguageTags:crossWorkSelection.retainedLanguageTags,rolledBackLanguageTags:crossWorkSelection.rolledBackLanguageTags,
   unchangedLanguageTags:crossWorkSelection.unchangedLanguageTags,insufficientSourceDiversityTags:crossWorkSelection.insufficientSourceDiversityTags,
   retainedExamples:neuralTrainingExamplesRetainedThisCycle,rolledBackExamples:neuralTrainingExamplesRolledBackThisCycle,
   unchangedExamples:neuralTrainingExamplesUnchangedThisCycle,selectionMetrics:crossWorkSelection.selectionMetrics,
   foldFailures:Object.freeze(foldFailures),holdoutMetrics:["meanNegativeLogLikelihood","nextCodePointTop1Accuracy"],
   selectionPolicy:crossWorkSelection.selectionPolicy,selectionScope:crossWorkSelection.selectionScope,
   independentHoldoutUsedForSelection:false,sharedTensorsFrozen:true
  });
  neuralHoldoutEvaluation=evaluateRuntime30NeuralModel(neuralCheckpoint,sampledNeuralHoldout.documents);
  neuralHoldoutVocabularyCoverage=evaluateRuntime30NeuralVocabularyCoverage(neuralCheckpoint,sampledNeuralHoldout.documents);
  dependencies.onProgress?.(Object.freeze({
   event:"neural-language-adapter-cross-work-selection",updatedLanguageCount:crossWorkSelection.updatedLanguageTags.length,
   retainedLanguageTags:crossWorkSelection.retainedLanguageTags,rolledBackLanguageTags:crossWorkSelection.rolledBackLanguageTags,
   unchangedLanguageTags:crossWorkSelection.unchangedLanguageTags,insufficientSourceDiversityTags:crossWorkSelection.insufficientSourceDiversityTags,
   retainedTrainingExamples:neuralTrainingExamplesRetainedThisCycle,rolledBackTrainingExamples:neuralTrainingExamplesRolledBackThisCycle,
   unchangedTrainingExamples:neuralTrainingExamplesUnchangedThisCycle,selectionMetrics:crossWorkSelection.selectionMetrics,
   foldFailures:Object.freeze(foldFailures),selectionPolicy:crossWorkSelection.selectionPolicy,
   selectionScope:crossWorkSelection.selectionScope,sharedTensorsFrozen:true,independentHoldoutUsedForSelection:false
  }));
 }
 neuralTrainingDocuments.length=0;
 selectedNeuralDocuments.length=0;
 const neuralEvaluationEvent=neuralTrainingExecutedThisCycle?"neural-training-completed":"neural-checkpoint-diagnostic-completed";
 dependencies.onProgress?.(Object.freeze({
  event:neuralEvaluationEvent,
  languageCount:neuralCheckpoint.languageTags.length,
  trainingExamples:neuralCheckpoint.training.examples,
  epochs:neuralCheckpoint.epochs,
  vocabularySize:neuralCheckpoint.vocabulary.length,
  embeddingSize:neuralCheckpoint.embeddingSize,
  vocabularyLimit:neuralVocabularyLimit,
  outputCandidatesPerExample:neuralCheckpoint.training.outputCandidatesPerExample??neuralCheckpoint.vocabulary.length,
  outputCandidateReductionFactor:Number((neuralCheckpoint.vocabulary.length/(neuralCheckpoint.training.outputCandidatesPerExample??neuralCheckpoint.vocabulary.length)).toFixed(2)),
  trainingObjectiveByEpoch:neuralCheckpoint.training.objectiveByEpoch??[],
  finalLoss:neuralCheckpoint.training.finalLoss,
  holdoutExamples:neuralHoldoutEvaluation.examples,
  holdoutNll:neuralHoldoutEvaluation.meanNegativeLogLikelihood,
  trainingMode:neuralTrainingModeThisCycle,
  incrementalUpdateScope:neuralIncrementalUpdateScope,
  checkpointBaseLearningRate:neuralBaseLearningRate,
  adapterLearningRateScale:neuralAdapterLearningRateScale,
  effectiveLearningRate:neuralEffectiveLearningRate
 }));
 // Publish bounded, text-free diagnostics per language so aggregate NLL cannot
 // hide weak scripts. This holdout is interleaved within the same source works,
 // so the event labels its scope explicitly and does not claim independent gold.
 dependencies.onProgress?.(Object.freeze({
  event:"neural-holdout-language-metrics",
  vocabularySize:neuralCheckpoint.vocabulary.length,
  vocabularyLimit:neuralVocabularyLimit,
  languageCount:neuralHoldoutEvaluation.languagesEvaluated,
  completeLanguageCoverage:neuralHoldoutEvaluation.completeLanguageCoverage,
  holdoutScope:neuralHoldoutEvaluation.holdoutScope,
  trainingSourceOverlapCount:neuralHoldoutEvaluation.trainingSourceOverlapCount,
  evaluationSourceCount:neuralHoldoutEvaluation.evaluationSourceCount,
  metrics:Object.freeze(neuralHoldoutEvaluation.perLanguage.map(item=>Object.freeze({...item}))),
  vocabularyCoverageByLanguage:Object.freeze(neuralHoldoutVocabularyCoverage.perLanguage.map(item=>Object.freeze({
   languageTag:item.languageTag,codePoints:item.codePoints,
   codePointCoverage:item.codePointCoverage,
   distinctCodePoints:item.distinctCodePoints,
   distinctCodePointCoverage:item.distinctCodePointCoverage,
   unknownCodePoints:item.unknownCodePoints,
   unknownDistinctCodePoints:item.unknownDistinctCodePoints
  }))),
  metricDescription:"per-language next-codepoint prediction and vocabulary coverage; not semantic-comprehension certification"
 }));
 const neuralIndependentHoldoutBudget=Math.max(1_000,Math.floor(NEURAL_HOLDOUT_CODE_POINT_BUDGET*neuralComputeScale));
 const sampledNeuralIndependentHoldout=neuralIndependentHoldoutDocuments.length>0
  ?capRuntime30NeuralTrainingDocuments(neuralIndependentHoldoutDocuments,neuralIndependentHoldoutBudget)
  :{documents:[],sourceCount:0,codePointsUsed:0,perSourceBudget:0};
 let neuralIndependentHoldoutEvaluation=null;
 let neuralIndependentHoldoutVocabularyCoverage=null;
 let neuralIndependentHoldoutPrePostEvaluation=null;
 if(sampledNeuralIndependentHoldout.documents.length>0){
  const independentEvaluationSourceIds=new Set(sampledNeuralIndependentHoldout.documents.map(document=>document.sourceId));
  const independentEvaluationOptions={authorizedEvaluationSourceIds:independentEvaluationSourceIds,requireDisjointSources:true};
  // Compare both checkpoints over the full bounded current complete-work holdout.
  const comparableHoldoutBudget=resolveRuntime30NeuralPrePostHoldoutBudget(neuralIndependentHoldoutBudget);
  const comparableHoldout=capRuntime30NeuralTrainingDocuments(neuralIndependentHoldoutDocuments,comparableHoldoutBudget);
  let neuralBaseline=null,neuralBaselineUnavailableReason=null;
  let sharedComparisonVocabulary=null;
  const baselineCandidates=[];
  if(baselineNeuralCheckpoint)baselineCandidates.push({
   checkpoint:baselineNeuralCheckpoint,
   kind:neuralBaselineEvaluationKind??"previous-compatible-checkpoint"
  });
  if(neuralInCycleBaselineCheckpoint&&baselineNeuralCheckpoint!==neuralInCycleBaselineCheckpoint){
   baselineCandidates.push({
    checkpoint:neuralInCycleBaselineCheckpoint,
    kind:"same-cycle-untrained-initialization"
   });
  }
  for(const baselineCandidate of baselineCandidates){
   const candidateBaseline=baselineCandidate.checkpoint;
   const baselineSources=new Set(candidateBaseline.sourceIds);
   const overlap=[...new Set(comparableHoldout.documents.map(document=>document.sourceId))]
    .filter(sourceId=>baselineSources.has(sourceId));
   const missingTags=[...new Set(comparableHoldout.documents.map(document=>document.languageTag))]
    .filter(tag=>!candidateBaseline.languageTags.includes(tag));
   if(overlap.length>0){
    neuralBaselineUnavailableReason="previous-checkpoint-trained-on-current-holdout-source";
    continue;
   }
   if(missingTags.length>0){
    neuralBaselineUnavailableReason="previous-checkpoint-missing-holdout-language";
    continue;
   }
   const candidateVocabulary=new Set(neuralCheckpoint.vocabulary);
   const common=candidateBaseline.vocabulary
    .filter(token=>token!=="<unk>"&&candidateVocabulary.has(token))
    .sort((left,right)=>left<right?-1:left>right?1:0);
   if(common.length<64){
    neuralBaselineUnavailableReason="insufficient-shared-output-vocabulary";
    continue;
   }
   common.push("<unk>");
   sharedComparisonVocabulary=Object.freeze(common);
   baselineNeuralCheckpoint=candidateBaseline;
   neuralParameterDeltaBaselineCheckpoint=candidateBaseline;
   neuralBaselineEvaluationKind=baselineCandidate.kind;
   neuralBaseline=evaluateRuntime30NeuralModel(candidateBaseline,comparableHoldout.documents,{
    authorizedEvaluationSourceIds:new Set(comparableHoldout.documents.map(document=>document.sourceId)),
    requireDisjointSources:true,
    comparisonVocabulary:sharedComparisonVocabulary
   });
   if(baselineCandidate.kind==="same-cycle-untrained-initialization"){
    dependencies.onProgress?.(Object.freeze({
     event:"neural-bootstrap-baseline-ready",
     baselineKind:neuralBaselineEvaluationKind,
     epoch:0,
     examples:0,
     initializedOnly:true,
     languages:candidateBaseline.languageTags.length,
     sourceCount:candidateBaseline.sourceIds.length,
     trainingOnly:true,
     completeWorkHoldoutsUsed:false,
     initializationWeightsReusedForCandidate:false
    }));
   }
   break;
  }
  if(!neuralBaseline&&neuralBaselineUnavailableReason===null)
   neuralBaselineUnavailableReason="no-eligible-neural-baseline";
  let neuralComparableAfter=evaluateRuntime30NeuralModel(neuralCheckpoint,comparableHoldout.documents,{
   authorizedEvaluationSourceIds:new Set(comparableHoldout.documents.map(document=>document.sourceId)),
   requireDisjointSources:true,
   ...(sharedComparisonVocabulary?{comparisonVocabulary:sharedComparisonVocabulary}:{})
  });
  const neuralPerLanguageRows=evaluation=>evaluation?.perLanguage.map(row=>({languageTag:row.languageTag,meanNegativeLogLikelihood:row.meanNegativeLogLikelihood,nextCodePointTop1Accuracy:row.nextCodePointTop1Accuracy,examples:row.examples,excludedTargetExamples:row.excludedTargetExamples}))??[];
  neuralIndependentHoldoutEvaluation=evaluateRuntime30NeuralModel(neuralCheckpoint,sampledNeuralIndependentHoldout.documents,independentEvaluationOptions);
  neuralIndependentHoldoutVocabularyCoverage=evaluateRuntime30NeuralVocabularyCoverage(neuralCheckpoint,sampledNeuralIndependentHoldout.documents,independentEvaluationOptions);
  if(neuralIndependentHoldoutEvaluation.trainingSourceOverlapCount!==0||neuralIndependentHoldoutEvaluation.holdoutScope!=="independent-sources")
   fail("Whole-work neural evaluation is not disjoint from training sources.","INDEPENDENT_HOLDOUT_NEURAL_LEAKAGE");
  if(neuralAdapterRollbackSummary.status==="within-work-holdout-selected"){
   const selectedHoldout=evaluateRuntime30NeuralModel(neuralCheckpoint,sampledNeuralHoldout.documents);
   dependencies.onProgress?.(Object.freeze({
    event:"neural-holdout-post-selection-language-metrics",
    languageCount:selectedHoldout.languagesEvaluated,
    completeLanguageCoverage:selectedHoldout.completeLanguageCoverage,
    metrics:Object.freeze(selectedHoldout.perLanguage.map(item=>Object.freeze({...item})))
   }));
  }
  neuralIndependentHoldoutPrePostEvaluation=Object.freeze({
   status:neuralBaseline?"comparable":"after-only",
   baselineKind:neuralBaselineEvaluationKind??"unavailable",
   languagesCompared:neuralBaseline?Math.min(neuralBaseline.languagesEvaluated,neuralComparableAfter.languagesEvaluated):0,
   completeLanguageCoverage:neuralBaseline!==null&&neuralBaseline.languagesEvaluated===30&&neuralComparableAfter.languagesEvaluated===30,
   scope:sharedComparisonVocabulary
    ?"same independent works and exact shared output-vocabulary intersection; next-codepoint prediction only"
    :"same independent works; checkpoint-specific vocabulary (not directly comparable)",
   codePointsCompared:comparableHoldout.codePointsUsed,
   sharedVocabularySize:sharedComparisonVocabulary?.length??null,
   excludedTargetsOutsideSharedVocabulary:neuralBaseline?.excludedTargetExamples??null,
   baselineUnavailableReason:neuralBaselineUnavailableReason,
   before:neuralBaseline?Object.freeze({examples:neuralBaseline.examples,meanNegativeLogLikelihood:neuralBaseline.meanNegativeLogLikelihood,nextCodePointTop1Accuracy:neuralBaseline.nextCodePointTop1Accuracy,languagesEvaluated:neuralBaseline.languagesEvaluated,perLanguage:Object.freeze(neuralPerLanguageRows(neuralBaseline))}):null,
   after:Object.freeze({examples:neuralComparableAfter.examples,meanNegativeLogLikelihood:neuralComparableAfter.meanNegativeLogLikelihood,nextCodePointTop1Accuracy:neuralComparableAfter.nextCodePointTop1Accuracy,languagesEvaluated:neuralComparableAfter.languagesEvaluated,perLanguage:Object.freeze(neuralPerLanguageRows(neuralComparableAfter))}),
   comparisons:neuralBaseline?Object.freeze({
    meanNegativeLogLikelihood:compareRuntime30PerLanguageMetrics(neuralPerLanguageRows(neuralBaseline),neuralPerLanguageRows(neuralComparableAfter),"meanNegativeLogLikelihood","lower"),
    nextCodePointTop1Accuracy:compareRuntime30PerLanguageMetrics(neuralPerLanguageRows(neuralBaseline),neuralPerLanguageRows(neuralComparableAfter),"nextCodePointTop1Accuracy","higher")
   }):null
  });
  dependencies.onProgress?.(Object.freeze({
   event:"neural-independent-source-holdout-language-metrics",
   vocabularySize:neuralCheckpoint.vocabulary.length,
   embeddingSize:neuralCheckpoint.embeddingSize,
   vocabularyLimit:neuralVocabularyLimit,
   holdoutScope:neuralIndependentHoldoutEvaluation.holdoutScope,
   trainingSourceOverlapCount:neuralIndependentHoldoutEvaluation.trainingSourceOverlapCount,
   evaluationSourceCount:neuralIndependentHoldoutEvaluation.evaluationSourceCount,
   codePointsUsed:sampledNeuralIndependentHoldout.codePointsUsed,
   codePointBudget:neuralIndependentHoldoutBudget,
   languageCount:neuralIndependentHoldoutEvaluation.languagesEvaluated,
   completeLanguageCoverage:neuralIndependentHoldoutEvaluation.completeLanguageCoverage,
   missingLanguages:neuralIndependentHoldoutEvaluation.missingLanguages,
   metrics:Object.freeze(neuralIndependentHoldoutEvaluation.perLanguage.map(item=>Object.freeze({...item}))),
   vocabularyCoverageByLanguage:Object.freeze(neuralIndependentHoldoutVocabularyCoverage.perLanguage.map(item=>Object.freeze({
    languageTag:item.languageTag,codePoints:item.codePoints,
    codePointCoverage:item.codePointCoverage,
    distinctCodePoints:item.distinctCodePoints,
    distinctCodePointCoverage:item.distinctCodePointCoverage,
    unknownCodePoints:item.unknownCodePoints,
    unknownDistinctCodePoints:item.unknownDistinctCodePoints
   }))),
   metricDescription:"cross-work next-codepoint prediction and vocabulary coverage; not semantic-comprehension certification"
  }));
 }
 neuralHoldoutDocuments.length=0;
 neuralIndependentHoldoutDocuments.length=0;
 const variantNeuralSample=variantNeuralTrainingDocuments.length>0
  ?capRuntime30NeuralTrainingDocuments(variantNeuralTrainingDocuments,resolveRuntime30VariantNeuralCodePointBudget(maxCodePoints,new Set(variantNeuralTrainingDocuments.map(document=>document.sourceId)).size))
  :{documents:[],sourceCount:0,codePointsUsed:0,perSourceBudget:0};
 const variantNeuralCheckpoint=variantNeuralSample.documents.length>0
  ?await trainRuntime30NeuralModelInWorker(variantNeuralSample.documents,{
   authorizedSourceIds:new Set(variantNeuralSample.documents.map(document=>document.sourceId)),
   manifestSha256:provenanceSha256,
   seed:30120627,
   epochs:resolveRuntime30NeuralEpochs(),
   learningRate:0.02,
   embeddingSize:RUNTIME30_VARIANT_NEURAL_EMBEDDING_SIZE,
   maxVocabulary:VARIANT_NEURAL_MAX_VOCABULARY,
   negativeSamples:NEURAL_NEGATIVE_SAMPLES
  })
  :null;
 const sampledVariantNeuralHoldout=variantNeuralCheckpoint&&variantNeuralHoldoutDocuments.length>0
  ?capRuntime30NeuralTrainingDocuments(variantNeuralHoldoutDocuments,VARIANT_NEURAL_HOLDOUT_CODE_POINT_BUDGET)
  :{documents:[],sourceCount:0,codePointsUsed:0,perSourceBudget:0};
 const variantNeuralHoldoutEvaluation=variantNeuralCheckpoint
  ?evaluateRuntime30NeuralModel(variantNeuralCheckpoint,sampledVariantNeuralHoldout.documents)
  :null;
 const variantNeuralVocabularyCoverage=variantNeuralCheckpoint
  ?evaluateRuntime30NeuralVocabularyCoverage(variantNeuralCheckpoint,sampledVariantNeuralHoldout.documents)
  :null;
 const variantNeuralTrainingSummary={
  embeddingSize:variantNeuralCheckpoint?.embeddingSize??null,
  holdoutCodePointsUsed:sampledVariantNeuralHoldout.codePointsUsed,
  languagesTrained:variantNeuralCheckpoint?.languageTags.length??0,
  languageTags:variantNeuralCheckpoint?.languageTags??[],
  sourceCount:variantNeuralSample.sourceCount,
  codePointsUsed:variantNeuralSample.codePointsUsed,
  localeCoverage:summarizeRuntime30VariantNeuralDocuments(variantNeuralSample.documents),
  trainingExamples:variantNeuralCheckpoint?.training.examples??0,
  epochs:variantNeuralCheckpoint?.epochs??0,
  trainingObjectiveByEpoch:variantNeuralCheckpoint?.training.objectiveByEpoch??[],
  outputCandidatesPerExample:variantNeuralCheckpoint?.training.outputCandidatesPerExample??variantNeuralCheckpoint?.vocabulary.length??0,
  negativeSamplesPerExample:variantNeuralCheckpoint?.training.negativeSamplesPerExample??null,
  outputCandidateReductionFactor:variantNeuralCheckpoint
    ?Number((variantNeuralCheckpoint.vocabulary.length/(variantNeuralCheckpoint.training.outputCandidatesPerExample??variantNeuralCheckpoint.vocabulary.length)).toFixed(2))
    :null,
  finalLoss:variantNeuralCheckpoint?.training.finalLoss??null,
  holdoutExamples:variantNeuralHoldoutEvaluation?.examples??0,
  holdoutLanguageTags:variantNeuralHoldoutEvaluation?.perLanguage.map(item=>item.languageTag)??[],
  holdoutByLocale:(variantNeuralHoldoutEvaluation?.perLanguage??[]).map(item=>{
   const vocabulary=variantNeuralVocabularyCoverage?.perLanguage.find(row=>row.languageTag===item.languageTag);
   return {
    languageTag:item.languageTag,
    examples:item.examples,
    meanNegativeLogLikelihood:item.meanNegativeLogLikelihood,
    nextCodePointTop1Accuracy:item.nextCodePointTop1Accuracy,
    codePoints:vocabulary?.codePoints??0,
    unknownCodePoints:vocabulary?.unknownCodePoints??0,
    codePointCoverage:vocabulary?.codePointCoverage??null,
    distinctCodePoints:vocabulary?.distinctCodePoints??0,
    unknownDistinctCodePoints:vocabulary?.unknownDistinctCodePoints??0,
    distinctCodePointCoverage:vocabulary?.distinctCodePointCoverage??null
   };
  }),
  holdoutNll:variantNeuralHoldoutEvaluation?.meanNegativeLogLikelihood??null,
  holdoutVocabularyCoverage:variantNeuralVocabularyCoverage?.codePointCoverage??null,
  trainingMode:variantNeuralCheckpoint?"separate-exact-catalogued-locale-neural-checkpoint":"no-exact-catalogued-locale-neural-training-data",
  runtimeIntegrated:false,
  independentlyEvaluated:false
 };
 if(variantNeuralCheckpoint){
  dependencies.onProgress?.(Object.freeze({event:"variant-neural-training-completed",languageCount:variantNeuralTrainingSummary.languagesTrained,trainingExamples:variantNeuralTrainingSummary.trainingExamples,holdoutExamples:variantNeuralTrainingSummary.holdoutExamples,vocabularySize:variantNeuralCheckpoint?.vocabulary.length??0,vocabularyLimit:VARIANT_NEURAL_MAX_VOCABULARY,holdoutByLocale:variantNeuralTrainingSummary.holdoutByLocale,runtimeIntegrated:false}));
 }else{
  dependencies.onProgress?.(Object.freeze({event:"variant-neural-training-skipped",languageCount:0,trainingExamples:0,reason:"no-exact-catalogued-locale-training-documents",runtimeIntegrated:false}));
 }
 variantNeuralTrainingDocuments.length=0;
 variantNeuralHoldoutDocuments.length=0;
 const specialistOutcome=await specialistCorpusCheckpointPromise;
 if(specialistOutcome.error)throw specialistOutcome.error;
 let specialistCorpusCheckpoint=specialistOutcome.checkpoint;
 let specialistInternalHoldoutSelection=null;
 let specialistEvaluationBaselineCheckpoint=null;
 let specialistEvaluationBaselineKind=null;
 let specialistEvaluationBaselineSources=[];
 if(specialistBootstrapBaselineKind==="previous-compatible-checkpoint"){
  specialistEvaluationBaselineCheckpoint=baselineCheckpointBundle.specialistCheckpoint;
  specialistEvaluationBaselineKind=specialistBootstrapBaselineKind;
  specialistEvaluationBaselineSources=specialistBootstrapBaselineSources;
 }else if(specialistBootstrapBaselinePromise){
  const bootstrapOutcome=await specialistBootstrapBaselinePromise;
  if(bootstrapOutcome.error)throw bootstrapOutcome.error;
  specialistEvaluationBaselineCheckpoint=bootstrapOutcome.checkpoint;
  specialistEvaluationBaselineKind=specialistBootstrapBaselineKind;
  specialistEvaluationBaselineSources=specialistBootstrapBaselineSources;
  dependencies.onProgress?.(Object.freeze({
   event:"specialist-distributional-bootstrap-baseline-completed",
   languageCount:specialistEvaluationBaselineCheckpoint.languagesTrained,
   documentCount:specialistEvaluationBaselineCheckpoint.documentsTrained,
   sourceCount:specialistEvaluationBaselineSources.length,
   checkpointSchema:specialistEvaluationBaselineCheckpoint.schema
  }));
 }
 if(specialistTrainingMode!=="reused-unchanged-checkpoint"&&specialistEvaluationBaselineCheckpoint){
  const baselineSourceKeys=new Set(specialistEvaluationBaselineSources.map(item=>{
   const separator=item.sourceId.indexOf("@");
   const baseId=separator>0?item.sourceId.slice(0,separator):item.sourceId;
   return JSON.stringify([item.languageTag,baseId]);
  }));
  const sourceLanguageByVersion=new Map();
  for(const document of specialistTrainingDocuments){
   if(!specialistTrainingSourceIdsThisCycle.has(document.sourceId))continue;
   const prior=sourceLanguageByVersion.get(document.sourceId);
   if(prior!==undefined&&prior!==document.languageTag){
    fail("Specialist candidate training source maps to multiple languages.","SPECIALIST_TRAINING_SOURCE_LANGUAGE_MISMATCH");
   }
   sourceLanguageByVersion.set(document.sourceId,document.languageTag);
  }
  const candidateTrainingSourceVersions=[...specialistTrainingSourceIdsThisCycle].filter(sourceVersionId=>{
   const languageTag=sourceLanguageByVersion.get(sourceVersionId);
   if(typeof languageTag!=="string")fail("Specialist training source has no language identity.","SPECIALIST_TRAINING_SOURCE_LANGUAGE_MISSING");
   const separator=sourceVersionId.indexOf("@");
   const baseId=separator>0?sourceVersionId.slice(0,separator):sourceVersionId;
   return !baselineSourceKeys.has(JSON.stringify([languageTag,baseId]));
  }).sort();
  const candidateSourceSet=new Set(candidateTrainingSourceVersions);
  const specialistInternalHoldoutDocuments=[];
  for(const [languageTag,entries] of holdoutSamples){
   for(const entry of entries){
    if(!candidateSourceSet.has(entry.sourceId))continue;
    specialistInternalHoldoutDocuments.push({
     sourceId:entry.sourceId,
     languageTag,
     text:entry.text
    });
   }
  }
  specialistInternalHoldoutSelection=selectRuntime30SpecialistProfilesUsingInternalHoldout({
   baselineCheckpoint:specialistEvaluationBaselineCheckpoint,
   candidateCheckpoint:specialistCorpusCheckpoint,
   internalHoldoutDocuments:specialistInternalHoldoutDocuments,
   baselineTrainingSources:specialistEvaluationBaselineSources,
   candidateTrainingSourceVersions
  });
  specialistCorpusCheckpoint=specialistInternalHoldoutSelection.checkpoint;
  const retainedLanguages=new Set(specialistInternalHoldoutSelection.retainedLanguageTags);
  specialistTrainingSourceIdsThisCycle=new Set(candidateTrainingSourceVersions.filter(sourceVersionId=>
   retainedLanguages.has(sourceLanguageByVersion.get(sourceVersionId))
  ));
  dependencies.onProgress?.(Object.freeze({
   event:"specialist-internal-holdout-selection-completed",
   selectionKind:specialistInternalHoldoutSelection.selectionKind,
   selectionScope:specialistInternalHoldoutSelection.selectionScope,
   independentHoldoutUsedForSelection:specialistInternalHoldoutSelection.independentHoldoutUsedForSelection,
   promotionEligible:specialistInternalHoldoutSelection.promotionEligible,
   minimumHoldoutSources:specialistInternalHoldoutSelection.minimumHoldoutSources,
   internalHoldoutSourceCount:specialistInternalHoldoutSelection.internalHoldoutSourceCount,
   retainedLanguageTags:specialistInternalHoldoutSelection.retainedLanguageTags,
   rejectedLanguageTags:specialistInternalHoldoutSelection.rejectedLanguageTags,
   unchangedLanguageTags:specialistInternalHoldoutSelection.unchangedLanguageTags,
   perLanguage:specialistInternalHoldoutSelection.perLanguage
  }));
 }
 let statisticalParameterDelta=measureRuntime30StatisticalParameterDelta(baselineStatisticalProfile,profile);
 const neuralParameterDelta=measureRuntime30NeuralParameterDelta(neuralParameterDeltaBaselineCheckpoint,neuralCheckpoint);
 const specialistParameterDelta=measureRuntime30SpecialistParameterDelta(
  baselineCheckpointBundle?.specialistCheckpoint??null,
  specialistCorpusCheckpoint
 );
 dependencies.onProgress?.(Object.freeze({
  event:"runtime30-parameter-delta-candidate-measured",
  statistical:statisticalParameterDelta,
  neural:neuralParameterDelta,
  specialist:specialistParameterDelta
 }));
 specialistTrainingDocuments.length=0;
 const variantSpecialistOutcome=await variantSpecialistCorpusCheckpointPromise;
 if(variantSpecialistOutcome.error)throw variantSpecialistOutcome.error;
 const variantSpecialistCorpusCheckpoint=variantSpecialistOutcome.checkpoint;
 const variantSpecialistTrainingSummary={
  languagesTrained:variantSpecialistCorpusCheckpoint?.languagesTrained??0,
  documentsTrained:variantSpecialistCorpusCheckpoint?.documentsTrained??0,
  exactVariantTags:variantSpecialistCorpusCheckpoint?.languages.map(item=>item.languageTag)??[],
  localeCoverage:(variantSpecialistCorpusCheckpoint?.languages??[]).map(language=>({
   languageTag:language.languageTag,
   sourceCount:language.sourceCount,
   documentCount:language.documentCount,
   codePointCount:language.codePointCount,
   tokenCount:language.tokenCount,
   sentenceCount:language.sentenceCount,
   tokenizationStrategy:language.tokenizationStrategy,
   layers:Object.fromEntries(Object.entries(language.layers).map(([layerName,layer])=>[layerName,{
    observations:layer.observations,
    distinctFeatureCount:layer.distinctFeatureCount,
    retainedFeatureCount:layer.retainedFeatureCount,
    featureCapacityReached:layer.featureCapacityReached,
    truncatedFeatureObservations:layer.truncatedFeatureObservations
   }]))
  })),
  layersTrained:variantSpecialistCorpusCheckpoint?.layersTrained??[],
  trainingMode:variantSpecialistCorpusCheckpoint?"exact-catalogued-locale-self-supervised-distributional-pretraining":"no-exact-catalogued-locale-training-data"
 };
 const specialistRuntimeCorpusCheckpoint=variantSpecialistCorpusCheckpoint?Object.freeze({
  ...specialistCorpusCheckpoint,
  languagesTrained:specialistCorpusCheckpoint.languagesTrained+variantSpecialistCorpusCheckpoint.languagesTrained,
  documentsTrained:specialistCorpusCheckpoint.documentsTrained+variantSpecialistCorpusCheckpoint.documentsTrained,
  languages:Object.freeze([...specialistCorpusCheckpoint.languages,...variantSpecialistCorpusCheckpoint.languages])
 }):specialistCorpusCheckpoint;
 const specialistRuntimeCheckpointSha256=sha256(JSON.stringify(specialistRuntimeCorpusCheckpoint));
 variantSpecialistTrainingDocuments.length=0;
 if(specialistCorpusCheckpoint.languagesTrained!==30||specialistCorpusCheckpoint.layersTrained.length!==9||specialistCorpusCheckpoint.languages.some(language=>Object.values(language.layers).some(layer=>layer.observations===0)))fail("Specialist corpus pretraining did not cover all nine layers in all 30 languages.","SPECIALIST_CORPUS_TRAINING_INCOMPLETE");
 const specialistCheckpointJson=JSON.stringify(specialistCorpusCheckpoint,null,2)+"\n";
 const specialistCheckpointSha256=sha256(specialistCheckpointJson);
 const specialistCheckpointBytes=Buffer.byteLength(specialistCheckpointJson,"utf8");
 const specialistCheckpointPath=outputPath.replace(/\.json$/iu,".specialist-corpus-checkpoint.json");
 if(specialistCheckpointPath===outputPath||specialistCheckpointPath===reportPath)fail("Specialist checkpoint path collides with another private output.","OUTPUT_PATH_COLLISION");
 dependencies.onProgress?.(Object.freeze({event:"specialist-corpus-checkpoint-ready",languageCount:specialistCorpusCheckpoint.languagesTrained,documentCount:specialistCorpusCheckpoint.documentsTrained,layersReady:specialistCorpusCheckpoint.layersTrained,trainingMode:specialistTrainingMode,checkpointSha256:specialistCheckpointSha256,checkpointBytes:specialistCheckpointBytes}));
 if(specialistTrainingMode!=="reused-unchanged-checkpoint"){
  dependencies.onProgress?.(Object.freeze({event:"specialist-corpus-training-completed",languageCount:specialistCorpusCheckpoint.languagesTrained,documentCount:specialistCorpusCheckpoint.documentsTrained,layersTrained:specialistCorpusCheckpoint.layersTrained,checkpointSha256:specialistCheckpointSha256,checkpointBytes:specialistCheckpointBytes}));
 }
 const neuralCheckpointJson=serializeRuntime30NeuralCheckpoint(neuralCheckpoint)+"\n";
 const neuralCheckpointSha256=sha256(neuralCheckpointJson);
 const neuralCheckpointBytes=Buffer.byteLength(neuralCheckpointJson,"utf8");
 const neuralCheckpointPath=outputPath.replace(/\.json$/iu,".neural-checkpoint.json");
 const checkpointBundlePath=outputPath.replace(/\.json$/iu,".checkpoint-bundle.json");
 if([neuralCheckpointPath,checkpointBundlePath,specialistCheckpointPath].some(target=>target===outputPath||target===reportPath)||new Set([outputPath,reportPath,neuralCheckpointPath,specialistCheckpointPath,checkpointBundlePath]).size!==5)fail("Private checkpoint paths collide with another output.","OUTPUT_PATH_COLLISION");
 const variantNeuralCheckpointJson=variantNeuralCheckpoint?serializeRuntime30NeuralCheckpoint(variantNeuralCheckpoint)+"\n":null;
 const variantNeuralCheckpointSha256=variantNeuralCheckpointJson?sha256(variantNeuralCheckpointJson):null;
 const variantNeuralCheckpointBytes=variantNeuralCheckpointJson?Buffer.byteLength(variantNeuralCheckpointJson,"utf8"):0;
 const variantNeuralCheckpointPath=outputPath.replace(/\.json$/iu,".variant-neural-checkpoint.json");
 const checkpointBundle={
  schema:"runtime30-private-checkpoint-bundle/1",
  sourceVersionIdPolicy:"runtime30-source-version/2",
  sourceLedger:trainingSourceRows.map(row=>{
   const source=allowedSources.get(row.sourceId);
   const license=source?.workLicense??source?.collectionLicense??"";
   return {
    sourceVersionId:createRuntime30TrainingSourceVersionId(row),
    sourceId:row.sourceId,languageBase:row.languageBase,languageName:row.languageName,locale:row.locale,
    sourceType:row.sourceType,title:row.title,author:row.author,
    repositoryBookTitle:row.repositoryBookTitle,segmentTitle:row.segmentTitle,
    firstPublication:row.firstPublication,firstPublicationDate:row.firstPublicationDate,
    publicationProofUrl:row.publicationProofUrl,authorDeathYear:row.authorDeathYear,
    sourceVariety:row.sourceVariety,
    sourceUrl:row.sourceUrl,rightsProofUrl:row.rightsProofUrl,sourceProofUrl:row.sourceProofUrl,
    sentencePolicyUrl:row.sentencePolicyUrl,termsProofUrl:row.termsProofUrl,
    license,workLicense:row.workLicense,collectionLicense:row.collectionLicense,jurisdiction:row.jurisdiction,
    acquiredAtUtc:row.acquiredAtUtc,sourceVersion:row.sourceVersion,
    sourceCommit:row.sourceCommit,sourcePath:row.sourcePath,sourceEbookId:row.sourceEbookId,
    sourceBlobSha1:row.sourceBlobSha1,sourceBlobSha256:row.sourceBlobSha256,
    rawSourceSha256:row.rawSourceSha256,normalizedTextSha256:row.normalizedTextSha256,
    sampleSha256:row.sampleSha256,rawSourceBytes:row.rawSourceBytes,sampledCodePoints:row.sampledCodePoints,
    sourceReleaseDate:row.sourceReleaseDate,sourceLastUpdateDate:row.sourceLastUpdateDate
   };
  }).sort((a,b)=>a.sourceVersionId<b.sourceVersionId?-1:a.sourceVersionId>b.sourceVersionId?1:0),
  statisticalProfile:profile,
  neuralCheckpoint,
  variantNeuralCheckpoint,
  specialistCheckpoint:specialistCorpusCheckpoint,
  variantSpecialistCheckpoint:variantSpecialistCorpusCheckpoint
 };
 const variantSpecialistCheckpointPath=outputPath.replace(/\.json$/iu,".variant-specialist-checkpoint.json");
 const variantSpecialistCheckpointJson=variantSpecialistCorpusCheckpoint?JSON.stringify(variantSpecialistCorpusCheckpoint,null,2)+"\n":null;
 const variantSpecialistCheckpointSha256=variantSpecialistCheckpointJson?sha256(variantSpecialistCheckpointJson):null;
 const variantSpecialistCheckpointBytes=variantSpecialistCheckpointJson?Buffer.byteLength(variantSpecialistCheckpointJson,"utf8"):0;
 if(variantSpecialistCheckpointJson&&[outputPath,reportPath,neuralCheckpointPath,specialistCheckpointPath,checkpointBundlePath,variantNeuralCheckpointPath].includes(variantSpecialistCheckpointPath))fail("Variant specialist checkpoint path collides with another private output.","OUTPUT_PATH_COLLISION");
 if(variantNeuralCheckpointJson&&[outputPath,reportPath,neuralCheckpointPath,specialistCheckpointPath,checkpointBundlePath,variantSpecialistCheckpointPath].includes(variantNeuralCheckpointPath))fail("Variant neural checkpoint path collides with another private output.","OUTPUT_PATH_COLLISION");
 let checkpointBundleJson=JSON.stringify(checkpointBundle,null,2)+"\n";
 let checkpointBundleSha256=sha256(checkpointBundleJson);
 let checkpointBundleBytes=Buffer.byteLength(checkpointBundleJson,"utf8");
 let withinWorkHoldoutEvaluation=evaluateRuntime30StatisticalWithinWorkHoldout(profile,holdoutSamples);
 let statisticalIndependentHoldoutBaselineEvaluation=null,statisticalBaselineUnavailableReason=null;
 if(!baselineStatisticalProfile)statisticalBaselineUnavailableReason="no-previous-statistical-checkpoint";
 else{
  const previousStatisticalSources=new Set((baselineStatisticalProfile.languages??[]).flatMap(language=>language.sources??[]));
  if([...independentHoldoutSourceVersions].some(sourceVersionId=>previousStatisticalSources.has(sourceVersionId)))statisticalBaselineUnavailableReason="previous-checkpoint-trained-on-current-holdout-source";
  else statisticalIndependentHoldoutBaselineEvaluation=evaluateRuntime30StatisticalIndependentHoldout(baselineStatisticalProfile,independentHoldoutSamples,sourceRows);
 }
 // Internal interleaved training-only blocks may select profile adapters. The
 // whole-work independent holdout remains untouched and is never used for selection.
 let statisticalInternalHoldoutSelection=null;
 let statisticalScoringAlphaSelection=null;
 if(baselineStatisticalProfile){
  const internalBaseline=evaluateRuntime30StatisticalWithinWorkHoldout(baselineStatisticalProfile,holdoutSamples);
  statisticalInternalHoldoutSelection=selectRuntime30StatisticalProfileUsingInternalHoldout({
   candidateProfile:profile,
   baselineProfile:baselineStatisticalProfile,
   baselineEvaluation:internalBaseline,
   candidateEvaluation:withinWorkHoldoutEvaluation,
   evaluateProfile:candidate=>evaluateRuntime30StatisticalWithinWorkHoldout(candidate,holdoutSamples),
   manifestSha256For:rolledBackLanguageTags=>sha256(
    "runtime30-statistical-internal-holdout-selection-v1\\u0000"+
    String(baselineStatisticalProfile.manifestSha256)+"\\u0000"+
    String(profile.manifestSha256)+"\\u0000"+
    rolledBackLanguageTags.join("\\u0000")
   )
  });
  profile=statisticalInternalHoldoutSelection.profile;
  withinWorkHoldoutEvaluation=statisticalInternalHoldoutSelection.evaluation;
  if(statisticalInternalHoldoutSelection.rolledBackLanguageTags.length>0){
   profileJson=JSON.stringify(profile,null,2)+"\n";
   profileSha256=sha256(profileJson);
   profileBytes=Buffer.byteLength(profileJson,"utf8");
   checkpointBundle.statisticalProfile=profile;
   checkpointBundleJson=JSON.stringify(checkpointBundle,null,2)+"\n";
   checkpointBundleSha256=sha256(checkpointBundleJson);
   checkpointBundleBytes=Buffer.byteLength(checkpointBundleJson,"utf8");
   statisticalParameterDelta=measureRuntime30StatisticalParameterDelta(baselineStatisticalProfile,profile);
  }
  dependencies.onProgress?.(Object.freeze({
   event:"statistical-internal-holdout-adapter-selection",
   status:statisticalInternalHoldoutSelection.status,
   selectionScope:statisticalInternalHoldoutSelection.selectionScope,
   independentWholeWorkHoldoutUsedForSelection:false,
   languagesCompared:statisticalInternalHoldoutSelection.languagesCompared,
   iterations:statisticalInternalHoldoutSelection.iterations,
   rolledBackLanguageTags:statisticalInternalHoldoutSelection.rolledBackLanguageTags,
   retainedCandidateLanguageTags:statisticalInternalHoldoutSelection.retainedCandidateLanguageTags,
   rollbackHistory:statisticalInternalHoldoutSelection.rollbackHistory,
   finalStatisticalParameterDelta:statisticalParameterDelta
  }));
 }
 statisticalScoringAlphaSelection=selectRuntime30StatisticalScoringAlphaUsingInternalHoldout({
  profile,
  baselineEvaluation:withinWorkHoldoutEvaluation,
  evaluateAlpha:alpha=>evaluateRuntime30StatisticalWithinWorkHoldout(profile,holdoutSamples,{alpha}),
 });
 if(statisticalScoringAlphaSelection.changed){
  profile={
   ...profile,
   smoothing:{...profile.smoothing,alpha:statisticalScoringAlphaSelection.selectedAlpha},
   manifestSha256:sha256(
    "runtime30-statistical-scoring-alpha-calibration-v1\\u0000"+
    String(profile.manifestSha256)+"\\u0000"+
    String(statisticalScoringAlphaSelection.selectedAlpha)
   ),
  };
  withinWorkHoldoutEvaluation=statisticalScoringAlphaSelection.evaluation;
  profileJson=JSON.stringify(profile,null,2)+"\n";
  profileSha256=sha256(profileJson);
  profileBytes=Buffer.byteLength(profileJson,"utf8");
  checkpointBundle.statisticalProfile=profile;
  checkpointBundleJson=JSON.stringify(checkpointBundle,null,2)+"\n";
  checkpointBundleSha256=sha256(checkpointBundleJson);
  checkpointBundleBytes=Buffer.byteLength(checkpointBundleJson,"utf8");
 }
 dependencies.onProgress?.(Object.freeze({
  event:"statistical-scoring-alpha-calibration-completed",
  status:statisticalScoringAlphaSelection.status,
  selectionScope:statisticalScoringAlphaSelection.selectionScope,
  independentWholeWorkHoldoutUsedForSelection:false,
  baselineAlpha:statisticalScoringAlphaSelection.baselineAlpha,
  selectedAlpha:statisticalScoringAlphaSelection.selectedAlpha,
  changed:statisticalScoringAlphaSelection.changed,
  languagesCompared:statisticalScoringAlphaSelection.languagesCompared,
  baselineSummary:statisticalScoringAlphaSelection.baselineSummary,
  selectedSummary:statisticalScoringAlphaSelection.selectedSummary,
  candidateResults:statisticalScoringAlphaSelection.candidateResults,
 }));
 holdoutSamples.clear();
 dependencies.onProgress?.(Object.freeze({
  event:"runtime30-parameter-delta-measured",
  statistical:statisticalParameterDelta,
  neural:neuralParameterDelta,
  specialist:specialistParameterDelta
 }));
 dependencies.onProgress?.(Object.freeze({
  event:"statistical-profile-selected",
  languageCount:profile.languageCount,
  trainingRecords:profile.totalRecords,
  profileSha256,
  profileBytes,
  internalHoldoutRollbackCount:statisticalInternalHoldoutSelection?.rolledBackLanguageTags.length??0,
  scoringAlpha:profile.smoothing.alpha
 }));
 const independentSourceHoldoutEvaluation=evaluateRuntime30StatisticalIndependentHoldout(profile,independentHoldoutSamples,sourceRows);
 const specialistIndependentSourceDiagnostics=[];
 const specialistDiagnosticTrainingSourceIds=new Set(trainingSourceRows.map(row=>row.sourceId));
 for(const languageBase of EXPECTED_LANGUAGES){
  const specialistDiagnosticBundle=createRuntime30EngineBundle({
   statistical:{profileJson,profileSha256,projectId:"runtime30-specialist-independent-diagnostic",documentId:"runtime30-independent-specialist-"+languageBase,revision:1},
   neuralCheckpoint,
   ...(variantNeuralCheckpoint===null?{}:{variantNeuralCheckpoint}),
   specialistCorpusPretraining:specialistRuntimeCorpusCheckpoint,
   specialistCorpusPretrainingSha256:specialistRuntimeCheckpointSha256,
   ...specialistResourcesForExactLocale(ownLexiconPackages,ownSemanticContextPackages,ownPragmaticsPackages,languageBase)
  });
  const source=independentHoldoutSourceByLanguage.get(languageBase);
  const sample=independentHoldoutSamples.get(languageBase);
  if(!source||typeof sample!=="string"||sample.length===0){
   specialistIndependentSourceDiagnostics.push(Object.freeze({
    languageTag:languageBase,sourceId:source?.sourceId??null,executionStatus:"unavailable",
    failureCode:"INDEPENDENT_HOLDOUT_SAMPLE_MISSING",evidenceCount:0,layers:Object.freeze({}),
    outcome:"inconclusive",goldValidation:false,selectionEligible:false
   }));
   continue;
  }
  const sourceDisjoint=!specialistDiagnosticTrainingSourceIds.has(source.sourceId);
  if(!sourceDisjoint)fail("Specialist diagnostic holdout source overlaps training: "+source.sourceId,"SPECIALIST_DIAGNOSTIC_HOLDOUT_LEAKAGE");
  const requestText=Array.from(sample).slice(0,RUNTIME30_SPECIALIST_HOLDOUT_CODE_POINT_BUDGET).join("");
  try{
   const response=await specialistDiagnosticBundle.linguisticSpecialist.analyze(createRuntime30EngineRequest({
    text:requestText,languageTag:languageBase,requestedLayers:SPECIALIST_DIAGNOSTIC_LAYERS
   }));
   const layers={};
   for(const layer of SPECIALIST_DIAGNOSTIC_LAYERS){
    const layerEvidence=response.evidence.filter(item=>item.layer===layer);
    const statusCounts={};
    for(const item of layerEvidence)statusCounts[item.status]=(statusCounts[item.status]??0)+1;
    layers[layer]=Object.freeze({
     evidenceCount:layerEvidence.length,
     statusCounts:Object.freeze(statusCounts),
     candidateCount:statusCounts.candidate??0,
     supportedCount:statusCounts.supported??0,
     abstainedCount:statusCounts.abstained??0,
     unavailableCount:statusCounts.unavailable??0,
     contradictedCount:statusCounts.contradicted??0
    });
   }
   specialistIndependentSourceDiagnostics.push(Object.freeze({
    languageTag:languageBase,
    sourceId:source.sourceId,
    sourceDisjoint,
    sourceCodePoints:countUnicodeCodePoints(sample),
    probedCodePoints:countUnicodeCodePoints(requestText),
    inputSha256:sha256(requestText),
    engineVersion:response.engineVersion,
    executionStatus:"complete",
    evidenceCount:response.evidence.length,
    diagnosticLayerCount:SPECIALIST_DIAGNOSTIC_LAYERS.filter(layer=>layers[layer].evidenceCount>0).length,
    layers:Object.freeze(layers),
    outcome:"inconclusive",
    scenarioAssignment:"not-assigned-without-reviewed-case-labels",
    goldValidation:false,
    selectionEligible:false
   }));
  }catch(error){
   specialistIndependentSourceDiagnostics.push(Object.freeze({
    languageTag:languageBase,sourceId:source.sourceId,sourceDisjoint,
    sourceCodePoints:countUnicodeCodePoints(sample),
    probedCodePoints:countUnicodeCodePoints(requestText),
    inputSha256:sha256(requestText),
    executionStatus:"failed",
    failureCode:typeof error?.code==="string"?error.code:"SPECIALIST_DIAGNOSTIC_EXECUTION_FAILED",
    evidenceCount:0,layers:Object.freeze({}),
    outcome:"inconclusive",goldValidation:false,selectionEligible:false
   }));
  }
 }
 const specialistIndependentSourceDiagnosticLayerSummary=Object.freeze(SPECIALIST_DIAGNOSTIC_LAYERS.map(layer=>{
  const rows=specialistIndependentSourceDiagnostics;
  return Object.freeze({
   layer,
   languagesEvaluated:rows.filter(row=>row.executionStatus==="complete").length,
   languagesWithEvidence:rows.filter(row=>row.layers[layer]?.evidenceCount>0).length,
   totalEvidence:rows.reduce((sum,row)=>sum+(row.layers[layer]?.evidenceCount??0),0),
   candidateEvidence:rows.reduce((sum,row)=>sum+(row.layers[layer]?.candidateCount??0),0),
   supportedEvidence:rows.reduce((sum,row)=>sum+(row.layers[layer]?.supportedCount??0),0),
   abstainedEvidence:rows.reduce((sum,row)=>sum+(row.layers[layer]?.abstainedCount??0),0),
   unavailableEvidence:rows.reduce((sum,row)=>sum+(row.layers[layer]?.unavailableCount??0),0),
   contradictedEvidence:rows.reduce((sum,row)=>sum+(row.layers[layer]?.contradictedCount??0),0)
  });
 }));
 const specialistIndependentSourceDiagnosticsSummary=Object.freeze({
  status:specialistIndependentSourceDiagnostics.length===30&&specialistIndependentSourceDiagnostics.every(row=>row.executionStatus==="complete")
   ?"diagnostic-complete":"partial",
  languagesEvaluated:specialistIndependentSourceDiagnostics.filter(row=>row.executionStatus==="complete").length,
  completeLanguageCoverage:specialistIndependentSourceDiagnostics.length===30&&specialistIndependentSourceDiagnostics.every(row=>row.executionStatus==="complete"),
  sourceCount:specialistIndependentSourceDiagnostics.filter(row=>row.sourceDisjoint===true).length,
  trainingSourceOverlapCount:specialistIndependentSourceDiagnostics.filter(row=>row.sourceDisjoint===false).length,
  layerCount:SPECIALIST_DIAGNOSTIC_LAYERS.length,
  goldValidation:false,
  humanReviewed:false,
  correctnessAccuracy:null,
  outcome:"inconclusive",
  selectionEligible:false,
  rawTextStored:false,
  rawTextPrinted:false,
  perLayer:specialistIndependentSourceDiagnosticLayerSummary
 });
 dependencies.onProgress?.(Object.freeze({
  event:"specialist-independent-source-diagnostics-completed",
  ...specialistIndependentSourceDiagnosticsSummary,
  perLanguage:Object.freeze(specialistIndependentSourceDiagnostics.map(row=>Object.freeze({...row})))
 }));
 let specialistDistributionalHoldoutEvaluation=null;
 if(specialistTrainingMode!=="reused-unchanged-checkpoint"){
  if(!specialistEvaluationBaselineCheckpoint||!specialistEvaluationBaselineKind){
   fail("Changed specialist checkpoint has no independently evaluable baseline.","SPECIALIST_DISTRIBUTIONAL_BASELINE_MISSING");
  }
  const specialistHoldoutEvaluationDocuments=EXPECTED_LANGUAGES.map(languageTag=>{
   const source=independentHoldoutSourceByLanguage.get(languageTag);
   const sample=independentHoldoutSamples.get(languageTag);
   if(!source||source.independentHoldout!==true||typeof sample!=="string"||sample.length===0){
    fail("Specialist distributional holdout is missing a selected source or sample for "+languageTag+"; "+
     JSON.stringify({selectedSourceId:source?.sourceId??null,sourceMarkedIndependent:source?.independentHoldout===true,
      samplePresent:typeof sample==="string"&&sample.length>0,holdoutKind:source?.holdoutKind??null}),
     "SPECIALIST_DISTRIBUTIONAL_HOLDOUT_MISSING");
   }
   return {
    sourceId:source.sourceId,
    sourceVersionId:createRuntime30TrainingSourceVersionId(source),
    languageTag,
    text:Array.from(sample).slice(0,RUNTIME30_SPECIALIST_HOLDOUT_CODE_POINT_BUDGET).join("")
   };
  });
  const candidateSpecialistTrainingSources=trainingSourceRows.map(row=>({
   languageTag:row.languageBase,
   sourceId:row.sourceId,
   sourceVersionId:createRuntime30TrainingSourceVersionId(row)
  }));
  const specialistDistributionalMetrics=evaluateRuntime30SpecialistDistributionalHoldout({
   baselineCheckpoint:specialistEvaluationBaselineCheckpoint,
   candidateCheckpoint:specialistCorpusCheckpoint,
   holdoutDocuments:specialistHoldoutEvaluationDocuments,
   baselineTrainingSources:specialistEvaluationBaselineSources,
   candidateTrainingSources:candidateSpecialistTrainingSources,
   baselineKind:specialistEvaluationBaselineKind
  });
  specialistDistributionalHoldoutEvaluation=Object.freeze({
   ...specialistDistributionalMetrics,
   runtimeDiagnostic:specialistIndependentSourceDiagnosticsSummary
  });
  dependencies.onProgress?.(Object.freeze({
   event:"specialist-independent-distributional-holdout-completed",
   evaluationKind:specialistDistributionalHoldoutEvaluation.evaluationKind,
   baselineKind:specialistDistributionalHoldoutEvaluation.baselineKind,
   languagesCompared:specialistDistributionalHoldoutEvaluation.languagesCompared,
   completeLanguageCoverage:specialistDistributionalHoldoutEvaluation.completeLanguageCoverage,
   independentSourceCount:specialistDistributionalHoldoutEvaluation.independentSourceCount,
   trainingSourceOverlapCount:specialistDistributionalHoldoutEvaluation.trainingSourceOverlapCount,
   layerCount:specialistDistributionalHoldoutEvaluation.layerCount,
   independentFeatureCoverage:specialistDistributionalHoldoutEvaluation.comparisons.independentFeatureCoverage,
   independentCrossSourceFeatureCoverage:specialistDistributionalHoldoutEvaluation.comparisons.independentCrossSourceFeatureCoverage,
   perLanguage:specialistDistributionalHoldoutEvaluation.independentSourcesPerLanguage
  }));
 }
 const statisticalMetricRows=evaluation=>evaluation?.perLanguage.map(row=>({
  languageBase:row.languageBase,
  correctTop1:row.correctTop1,
  correctTop3:row.correctTop3,
  top1ScoreMargin:row.top1ScoreMargin,
  expectedLanguageScore:row.expectedLanguageScore,
  expectedLanguageScoreGap:row.expectedLanguageScoreGap
 }))??[];
 const neuralPrePost=neuralIndependentHoldoutPrePostEvaluation??Object.freeze({status:"unavailable",scope:"same deterministic complete-work holdout; next-codepoint prediction only",codePointsCompared:0,baselineUnavailableReason:"no-independent-neural-holdout",before:null,after:null,comparisons:null});
 const prePostHoldoutEvaluation=Object.freeze({
  schema:"runtime30-prepost-holdout-evaluation/1.0.0",
  statistical:Object.freeze({
   status:statisticalIndependentHoldoutBaselineEvaluation?"comparable":"after-only",
   baselineKind:statisticalBaselineEvaluationKind??"unavailable",
   languagesCompared:statisticalIndependentHoldoutBaselineEvaluation?Math.min(statisticalIndependentHoldoutBaselineEvaluation.languagesEvaluated,independentSourceHoldoutEvaluation.languagesEvaluated):0,
   completeLanguageCoverage:statisticalIndependentHoldoutBaselineEvaluation!==null&&statisticalIndependentHoldoutBaselineEvaluation.languagesEvaluated===30&&independentSourceHoldoutEvaluation.languagesEvaluated===30,
   scope:"same current complete-work holdout; orthographic ranking of 30 language profiles only",
   baselineUnavailableReason:statisticalBaselineUnavailableReason,
   before:statisticalIndependentHoldoutBaselineEvaluation?Object.freeze({languagesEvaluated:statisticalIndependentHoldoutBaselineEvaluation.languagesEvaluated,top1Accuracy:statisticalIndependentHoldoutBaselineEvaluation.top1Accuracy,top3Recall:statisticalIndependentHoldoutBaselineEvaluation.top3Recall,meanTop1ScoreMargin:statisticalIndependentHoldoutBaselineEvaluation.meanTop1ScoreMargin,perLanguage:Object.freeze(statisticalMetricRows(statisticalIndependentHoldoutBaselineEvaluation))}):null,
   after:Object.freeze({languagesEvaluated:independentSourceHoldoutEvaluation.languagesEvaluated,top1Accuracy:independentSourceHoldoutEvaluation.top1Accuracy,top3Recall:independentSourceHoldoutEvaluation.top3Recall,meanTop1ScoreMargin:independentSourceHoldoutEvaluation.meanTop1ScoreMargin,perLanguage:Object.freeze(statisticalMetricRows(independentSourceHoldoutEvaluation))}),
   comparisons:statisticalIndependentHoldoutBaselineEvaluation?Object.freeze({
    correctTop1:compareRuntime30PerLanguageMetrics(statisticalMetricRows(statisticalIndependentHoldoutBaselineEvaluation),statisticalMetricRows(independentSourceHoldoutEvaluation),"correctTop1","higher"),
    correctTop3:compareRuntime30PerLanguageMetrics(statisticalMetricRows(statisticalIndependentHoldoutBaselineEvaluation),statisticalMetricRows(independentSourceHoldoutEvaluation),"correctTop3","higher"),
    top1ScoreMargin:compareRuntime30PerLanguageMetrics(statisticalMetricRows(statisticalIndependentHoldoutBaselineEvaluation),statisticalMetricRows(independentSourceHoldoutEvaluation),"top1ScoreMargin","higher"),
    expectedLanguageScore:compareRuntime30PerLanguageMetrics(statisticalMetricRows(statisticalIndependentHoldoutBaselineEvaluation),statisticalMetricRows(independentSourceHoldoutEvaluation),"expectedLanguageScore","higher"),
    expectedLanguageScoreGap:compareRuntime30PerLanguageMetrics(statisticalMetricRows(statisticalIndependentHoldoutBaselineEvaluation),statisticalMetricRows(independentSourceHoldoutEvaluation),"expectedLanguageScoreGap","higher")
   }):null
  }),
  neural:neuralPrePost,
  specialist:specialistDistributionalHoldoutEvaluation??Object.freeze({status:"not-measured",reason:"The specialist checkpoint was unchanged and reused; no specialist learning is claimed.",runtimeDiagnostic:specialistIndependentSourceDiagnosticsSummary})
 });
 dependencies.onProgress?.(Object.freeze({
  event:"statistical-independent-source-holdout-completed",
  languagesEvaluated:independentSourceHoldoutEvaluation.languagesEvaluated,
  completeLanguageCoverage:independentSourceHoldoutEvaluation.completeLanguageCoverage,
  missingLanguages:independentSourceHoldoutEvaluation.missingLanguages,
  top1Accuracy:independentSourceHoldoutEvaluation.top1Accuracy,
  top3Recall:independentSourceHoldoutEvaluation.top3Recall,
  perLanguage:independentSourceHoldoutEvaluation.perLanguage
 }));
 independentHoldoutSamples.clear();
 dependencies.onProgress?.(Object.freeze({event:"runtime-engine-validation-started",baseLanguageCount:EXPECTED_LANGUAGES.length,variantNeuralCount:variantNeuralTrainingSummary.languagesTrained,variantSpecialistCount:variantSpecialistTrainingSummary.languagesTrained}));
 const runtimeProfileChecks=[];
 const runtimeEngineBundleChecks=[];
 const runtimeVariantNeuralChecks=[];
 const runtimeVariantSpecialistChecks=[];
 for(const languageBase of EXPECTED_LANGUAGES){
  dependencies.onProgress?.(Object.freeze({event:"runtime-base-language-probe-started",languageBase}));
  const probeText=probeSamples.get(languageBase);
  if(typeof probeText!=="string"||probeText.length===0)fail("Missing transient runtime probe for "+languageBase,"RUNTIME_PROFILE_PROBE_MISSING");
  const result=runtimeProbe({
   projectId:"runtime30-trained-profile-validation",
   documentId:"runtime30-profile-"+languageBase,
   revision:1,
   fileName:"transient-profile-probe.txt",
   bytes:new TextEncoder().encode(probeText),
   languageTag:languageBase,
   characterNgramProfileJson:profileJson,
   characterNgramProfileSha256:profileSha256
  });
  if(!result||!["complete","partial"].includes(result.status)||!Array.isArray(result.characterNgramEvidenceProfiles)||result.characterNgramEvidenceProfiles.length===0)fail("Trained profile was not consumed by runtime for "+languageBase,"RUNTIME_PROFILE_NOT_CONSUMED");
  const evidence=result.characterNgramEvidenceProfiles.map(item=>item?.evidence?.status);
  if(evidence.some(status=>status!=="complete"&&status!=="partial"))fail("Profile evidence was rejected or unavailable for "+languageBase+": "+JSON.stringify(evidence),"RUNTIME_PROFILE_EVIDENCE_INCOMPLETE");
  const evidenceStatusCounts=evidence.reduce((counts,status)=>{
   counts[status]=(counts[status]??0)+1;
   return counts;
  },{});
  runtimeProfileChecks.push({
   languageBase,
   status:result.status,
   profileEvidenceBlocks:evidence.length,
   evidenceStatusCounts,
   evidenceCoverageStatus:evidence.some(status=>status==="partial")?"partial":"complete"
  });
  const engineBundle=createRuntime30EngineBundle({
   statistical:{profileJson,profileSha256,projectId:"runtime30-trained-bundle",documentId:"runtime30-"+languageBase,revision:1},
   neuralCheckpoint,
   ...(variantNeuralCheckpoint===null?{}:{variantNeuralCheckpoint}),
   specialistCorpusPretraining:specialistRuntimeCorpusCheckpoint,
   specialistCorpusPretrainingSha256:specialistRuntimeCheckpointSha256,
    ...specialistResourcesForExactLocale(ownLexiconPackages,ownSemanticContextPackages,ownPragmaticsPackages,languageBase)
  });
  const engineRequest=createRuntime30EngineRequest({
   text:probeText.slice(0,1500),
   languageTag:languageBase,
   requestedLayers:["orthography","morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","idioms","cultural-pragmatics","ambiguity"]
  });
  const engineResult=await analyzeWithRuntime30Engines(engineBundle,engineRequest);
  const requiredEngines=["statistical","neural","linguistic-specialist"];
  const executedAll=requiredEngines.every(engine=>engineResult.executedEngines.includes(engine));
  if(!engineResult.executedEngines.includes("statistical")||!engineResult.executedEngines.includes("neural"))
   fail("Trained statistical/neural engine bundle was not consumed by runtime for "+languageBase,"RUNTIME_ENGINE_BUNDLE_NOT_CONSUMED");
  const engineEvidenceCounts={};
  const specialistLayerStatuses={};
  for(const item of engineResult.evidence){
   engineEvidenceCounts[item.engine]=(engineEvidenceCounts[item.engine]??0)+1;
   if(item.engine==="linguistic-specialist"){
    const statuses=specialistLayerStatuses[item.layer]??{};
    statuses[item.status]=(statuses[item.status]??0)+1;
    specialistLayerStatuses[item.layer]=statuses;
   }
  }
  runtimeEngineBundleChecks.push({
   languageBase,
   status:engineResult.status,
   executedEngines:engineResult.executedEngines,
   allThreeEnginesExecuted:executedAll,
   failureCount:engineResult.failures.length,
   evidenceCount:engineResult.evidence.length,
   engineEvidenceCounts,
   specialistLayerStatuses,
   reconciliationStatus:engineResult.reconciliation.status
  });
  dependencies.onProgress?.(Object.freeze({event:"runtime-base-language-probe-completed",languageBase,executedEngines:engineResult.executedEngines.length,evidenceCount:engineResult.evidence.length}));
 }
 for(const exactLocaleTag of variantNeuralCheckpoint?.languageTags??[]){
  dependencies.onProgress?.(Object.freeze({event:"runtime-variant-neural-probe-started",languageTag:exactLocaleTag}));
  const resolution=resolveLanguageTag(exactLocaleTag);
  if(resolution.status!=="catalogued"||resolution.canonicalTag!==exactLocaleTag||!resolution.baseLanguage)
   fail("Regional neural checkpoint contains a non-canonical locale tag: "+exactLocaleTag,"VARIANT_NEURAL_TAG_INVALID");
  const probeText=variantHoldoutProbeSamples.get(exactLocaleTag);
  if(typeof probeText!=="string"||probeText.length===0)
   fail("Missing exact-locale held-out runtime probe for regional neural locale "+exactLocaleTag,"VARIANT_NEURAL_PROBE_MISSING");
  const engineBundle=createRuntime30EngineBundle({
   statistical:{profileJson,profileSha256,projectId:"runtime30-regional-bundle",documentId:"runtime30-"+exactLocaleTag,revision:1},
   neuralCheckpoint,
   variantNeuralCheckpoint,
   specialistCorpusPretraining:specialistRuntimeCorpusCheckpoint,
   specialistCorpusPretrainingSha256:specialistRuntimeCheckpointSha256
  });
  const engineResult=await analyzeWithRuntime30Engines(engineBundle,createRuntime30EngineRequest({
   text:probeText.slice(0,1500),
   languageTag:exactLocaleTag,
   requestedLayers:["orthography"]
  }));
  const neuralEvidence=engineResult.evidence.find(item=>item.engine==="neural");
  const neuralPayload=neuralEvidence?.payload;
  if(!neuralEvidence||typeof neuralPayload!=="object"||neuralPayload===null||
     neuralPayload.languageResolution!=="exact-training-locale"||neuralPayload.modelLanguageTag!==exactLocaleTag)
   fail("Regional neural checkpoint was not selected for exact locale "+exactLocaleTag,"VARIANT_NEURAL_ROUTING_NOT_CONSUMED");
  runtimeVariantNeuralChecks.push({
   languageTag:exactLocaleTag,
   baseLanguage:resolution.baseLanguage,
   selectedModelLanguageTag:neuralPayload.modelLanguageTag,
   languageResolution:neuralPayload.languageResolution,
   engineVersion:neuralEvidence.engineVersion,
   provenance:neuralEvidence.provenance
  });
  dependencies.onProgress?.(Object.freeze({event:"runtime-variant-neural-probe-completed",languageTag:exactLocaleTag}));
 }
 
for(const exactLocaleTag of variantSpecialistTrainingSummary.exactVariantTags){
  dependencies.onProgress?.(Object.freeze({event:"runtime-variant-specialist-probe-started",languageTag:exactLocaleTag}));
  const resolution=resolveLanguageTag(exactLocaleTag);
  if(resolution.status!=="catalogued"||resolution.canonicalTag!==exactLocaleTag||!resolution.baseLanguage)
   fail("Regional specialist checkpoint contains a non-canonical locale tag: "+exactLocaleTag,"VARIANT_SPECIALIST_TAG_INVALID");
  const probeText=variantHoldoutProbeSamples.get(exactLocaleTag);
  if(typeof probeText!=="string"||probeText.length===0)
   fail("Missing exact-locale held-out runtime probe for regional specialist locale "+exactLocaleTag,"VARIANT_SPECIALIST_PROBE_MISSING");
  const engineBundle=createRuntime30EngineBundle({
   statistical:{profileJson,profileSha256,projectId:"runtime30-regional-specialist-bundle",documentId:"runtime30-"+exactLocaleTag,revision:1},
   neuralCheckpoint,
   ...(variantNeuralCheckpoint===null?{}:{variantNeuralCheckpoint}),
   specialistCorpusPretraining:specialistRuntimeCorpusCheckpoint,
   specialistCorpusPretrainingSha256:specialistRuntimeCheckpointSha256,
    ...specialistResourcesForExactLocale(ownLexiconPackages,ownSemanticContextPackages,ownPragmaticsPackages,exactLocaleTag)
  });
  const specialistLayers=["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","cultural-pragmatics","idioms","ambiguity"];
  const engineResult=await analyzeWithRuntime30Engines(engineBundle,createRuntime30EngineRequest({
   text:probeText.slice(0,1500),
   languageTag:exactLocaleTag,
   requestedLayers:specialistLayers
  }));
  const distributional=engineResult.evidence.filter(item=>
   item.engine==="linguistic-specialist"&&item.sourceKind==="authorized-statistical-profile");
  if(!engineResult.executedEngines.includes("linguistic-specialist")||distributional.length!==specialistLayers.length)
   fail("Regional specialist checkpoint was not consumed for every requested layer at "+exactLocaleTag,"VARIANT_SPECIALIST_ROUTING_NOT_CONSUMED");
  if(distributional.some(item=>item.payload?.profileLanguageTag!==exactLocaleTag||item.payload?.profileResolution!=="exact-locale"))
   fail("Regional specialist inference borrowed a base or sibling profile for "+exactLocaleTag,"VARIANT_SPECIALIST_EXACT_LOCALE_MISMATCH");
  runtimeVariantSpecialistChecks.push({
   languageTag:exactLocaleTag,
   baseLanguage:resolution.baseLanguage,
   profileLanguageTags:[...new Set(distributional.map(item=>item.payload.profileLanguageTag))],
   profileResolution:"exact-locale",
   layersVerified:distributional.map(item=>item.layer).sort(),
   matchedFeatureCounts:Object.fromEntries(distributional.map(item=>[item.layer,item.payload.matchedFeatureCount])),
   holdoutProbeCodePoints:Array.from(probeText.slice(0,1500)).length,
   executedEngines:engineResult.executedEngines
  });
  dependencies.onProgress?.(Object.freeze({event:"runtime-variant-specialist-probe-completed",languageTag:exactLocaleTag}));
 }
 const runtimeVariantSpecialistLanguagesVerified=runtimeVariantSpecialistChecks.length;
 if(runtimeVariantSpecialistLanguagesVerified!==variantSpecialistTrainingSummary.languagesTrained)
  fail("Not all trained regional specialist tags were selected by runtime inference.","VARIANT_SPECIALIST_ROUTING_INCOMPLETE");
 variantSpecialistTrainingSummary.runtimeIntegrated=runtimeVariantSpecialistLanguagesVerified>0;
 variantSpecialistTrainingSummary.runtimeIntegratedLanguages=runtimeVariantSpecialistLanguagesVerified;
 variantSpecialistTrainingSummary.holdoutProbedLanguages=runtimeVariantSpecialistLanguagesVerified;
 probeSamples.clear();
 variantHoldoutProbeSamples.clear();
 if(profile.languageCount!==30||profile.totalRecords<trainingSourceRows.length*3||!profile.languages.every(item=>item.recordCount>=3))fail("Derived profile coverage or record counts are invalid.","RUNTIME_PROFILE_SHAPE_INVALID");
 const runtimeEngineBundleLanguagesVerified=runtimeEngineBundleChecks.filter(item=>item.allThreeEnginesExecuted&&item.failureCount===0).length;
 const runtimeVariantNeuralLanguagesVerified=runtimeVariantNeuralChecks.length;
 if(runtimeVariantNeuralLanguagesVerified!==(variantNeuralCheckpoint?.languageTags.length??0))fail("Not all trained regional neural tags were selected by runtime inference.","VARIANT_NEURAL_ROUTING_INCOMPLETE");
 variantNeuralTrainingSummary.runtimeIntegrated=runtimeVariantNeuralLanguagesVerified>0;
 variantNeuralTrainingSummary.runtimeIntegratedLanguages=runtimeVariantNeuralLanguagesVerified;
 if(profileBytes>64*1024*1024)fail("Derived profile exceeds the runtime's 64 MiB validation limit.","RUNTIME_PROFILE_TOO_LARGE");
 const exactLocaleAcquisitionSummary=Object.fromEntries(
  [...sourceRows.reduce((summary,row)=>{
   const source=allowedSources.get(row.sourceId);
   const declaredTag=source?.locale??source?.languageBase;
   const resolution=resolveLanguageTag(declaredTag);
   if(resolution.status!=="catalogued"||resolution.canonicalTag!==declaredTag||!resolution.isVariant)return summary;
   const current=summary.get(declaredTag)??{languageTag:declaredTag,baseLanguage:resolution.baseLanguage,sourceCount:0,sampledCodePoints:0,trainingCodePoints:0,holdoutCodePoints:0,sourceIds:[]};
   current.sourceCount++;
   current.sampledCodePoints+=row.sampledCodePoints;
   current.trainingCodePoints+=row.trainingCodePoints;
   current.holdoutCodePoints+=row.holdoutCodePoints;
   current.sourceIds.push(row.sourceId);
   summary.set(declaredTag,current);
   return summary;
  },new Map()).entries()]
   .sort(([left],[right])=>left.localeCompare(right))
   .map(([tag,item])=>[tag,{...item,sourceIds:item.sourceIds.sort()}])
 );
 const exactLocaleAcquisitionSummaryRows=Object.values(exactLocaleAcquisitionSummary);
 const sourceLocaleDeclaredLabels=Object.fromEntries(
  [...sourceRows.reduce((counts,row)=>{
   const label=row.locale??row.languageBase;
   counts.set(label,(counts.get(label)??0)+1);
   return counts;
  },new Map()).entries()].sort(([left],[right])=>left.localeCompare(right))
 );
 const sourceLocaleUnmappedLabels=Object.fromEntries(
  [...sourceRows.reduce((counts,row)=>{
   const declared=row.locale??row.languageBase;
   const resolution=resolveLanguageTag(declared);
   if(resolution.status!=="catalogued"&&declared!==row.languageBase){
    counts.set(declared,(counts.get(declared)??0)+1);
   }
   return counts;
  },new Map()).entries()].sort(([left],[right])=>left.localeCompare(right))
 );
 const sourceLocaleCoverage=Object.fromEntries(
  [...sourceRows.reduce((counts,row)=>{
   const resolution=resolveLanguageTag(row.locale??row.languageBase);
   const locale=resolution.status==="catalogued"?resolution.canonicalTag:row.languageBase;
   counts.set(locale,(counts.get(locale)??0)+1);
   return counts;
  },new Map()).entries()].sort(([left],[right])=>left.localeCompare(right))
 );
 const variantSourceLocaleTags=Object.keys(sourceLocaleCoverage).filter(tag=>
  sourceRows.some(row=>{
   const resolution=resolveLanguageTag(row.locale??row.languageBase);
   return (resolution.status==="catalogued"?resolution.canonicalTag:row.languageBase)===tag&&tag!==row.languageBase;
  })
 ).sort();
 // Report all 97 catalogued tags explicitly. A locale-labelled source is not
 // silently counted as locale training: every variant remains marked
 // untrained until its own model/profile is trained and evaluated separately.
 const variantTrainingMatrix=LANGUAGE_CATALOG.flatMap(entry=>
  [entry.tag,...entry.variants].map(languageTag=>{
   const exactLocaleRows=sourceRows.filter(row=>{
    const resolution=resolveLanguageTag(row.locale??row.languageBase);
    const canonical=resolution.status==="catalogued"?resolution.canonicalTag:row.languageBase;
    return canonical===languageTag&&row.languageBase===entry.tag;
   });
   const baseRows=sourceRows.filter(row=>row.languageBase===entry.tag);
   const isBase=languageTag===entry.tag;
   return {
    languageBase:entry.tag,
    languageTag,
    isBaseLanguage:isBase,
    baseLanguageSourceCount:isBase?baseRows.length:0,
    exactLocaleSourceCount:exactLocaleRows.length,
    exactLocaleSampledCodePoints:exactLocaleRows.reduce((sum,row)=>sum+row.sampledCodePoints,0),
    exactLocaleTrainingCodePoints:exactLocaleRows.reduce((sum,row)=>sum+row.trainingCodePoints,0),
    exactLocaleHoldoutCodePoints:exactLocaleRows.reduce((sum,row)=>sum+row.holdoutCodePoints,0),
    exactLocaleAcquired:exactLocaleRows.length>0,
    specialistDistributionalPretrained:isBase||variantSpecialistTrainingSummary.exactVariantTags.includes(languageTag),
    specialistDistributionalHoldoutProbed:!isBase&&runtimeVariantSpecialistChecks.some(item=>item.languageTag===languageTag),
    neuralVariantPretrained:!isBase&&variantNeuralTrainingSummary.languageTags.includes(languageTag),
    neuralVariantHoldoutEvaluated:!isBase&&variantNeuralTrainingSummary.languageTags.includes(languageTag)&&variantNeuralTrainingSummary.holdoutLanguageTags.includes(languageTag),
    trainingStatus:isBase?"trained-in-base-language-model":variantNeuralTrainingSummary.languageTags.includes(languageTag)&&runtimeVariantNeuralChecks.some(item=>item.languageTag===languageTag)?"variant-neural-pretrained-holdout-evaluated-and-runtime-integrated":variantSpecialistTrainingSummary.exactVariantTags.includes(languageTag)&&runtimeVariantSpecialistChecks.some(item=>item.languageTag===languageTag)?"specialist-distributional-pretrained-holdout-probed-and-runtime-integrated":variantSpecialistTrainingSummary.exactVariantTags.includes(languageTag)?"specialist-distributional-pretrained-not-integrated-or-evaluated":exactLocaleRows.length>0?"locale-data-available-not-trained-separately":"no-locale-specific-source",
    independentlyEvaluated:false
   };
  })
 ).sort((left,right)=>left.languageTag.localeCompare(right.languageTag));
 if(variantTrainingMatrix.length!==97||new Set(variantTrainingMatrix.map(item=>item.languageTag)).size!==97){
  fail("Variant training matrix must enumerate the exact 97 catalogued language tags.","VARIANT_TRAINING_MATRIX_INVALID");
 }
 const statisticalTrainingMode=previousStatisticalProfile?(accumulator.totalRecords>0?"incremental-delta-merged":"reused-unchanged-checkpoint"):"full-rebuild";
 const statisticalCandidateNewSourceCount=[...accumulator.languages.values()].reduce((sum,bucket)=>sum+bucket.sources.size,0);
  const statisticalNewSourceCount=new Set(profile.languages.flatMap(language=>language.sources??[])
   .filter(sourceVersionId=>!previousStatisticalSourceIds.has(sourceVersionId))).size;
  const statisticalRecordsAddedThisCycle=Math.max(0,profile.totalRecords-(previousStatisticalProfile?.totalRecords??0));
 const neuralTrainingMode=neuralTrainingModeThisCycle;
 const neuralNewSourceCount=neuralNewSourceIdsThisCycle.size;
 const neuralReplayedSourceCount=replayCompatibleBaseline
  ?[...neuralProcessedSourceIdsThisCycle].filter(sourceId=>previousNeuralSources.has(sourceId)).length
  :0;
 const engineTrainingExecuted=Object.freeze({
  statistical:statisticalTrainingMode!=="reused-unchanged-checkpoint",
  neural:neuralTrainingMode!=="reused-unchanged-checkpoint",
  specialist:specialistTrainingMode!=="reused-unchanged-checkpoint"
 });
 const trainingExecuted=Object.values(engineTrainingExecuted).some(Boolean);
 const newlyTrainedSourceIds=new Set();
 if(engineTrainingExecuted.statistical){
  for(const bucket of accumulator.languages.values())for(const sourceId of bucket.sources)newlyTrainedSourceIds.add(sourceId);
 }
 if(engineTrainingExecuted.neural)for(const sourceId of neuralProcessedSourceIdsThisCycle){
  newlyTrainedSourceIds.add(sourceId);
 }
 if(engineTrainingExecuted.specialist)for(const sourceId of specialistTrainingSourceIdsThisCycle)newlyTrainedSourceIds.add(sourceId);
 const worksTrained=new Set(trainingSourceRows.map(row=>row.sourceId)).size;
 const worksTrainedThisCycle=new Set([...newlyTrainedSourceIds].map(sourceId=>sourceId.split("@")[0])).size;
 const neuralTrainingExamplesAddedThisCycle=engineTrainingExecuted.neural
  ?Math.max(0,neuralCheckpoint.training.examples-(previousNeuralCheckpoint?.training.examples??0)):0;
 if(!engineTrainingExecuted.neural){
  neuralTrainingExamplesNewSourceThisCycle=0;
  neuralTrainingExamplesReplayedThisCycle=0;
 }
 const neuralTrainingExamplesProcessedThisCycle=engineTrainingExecuted.neural
  ?neuralTrainingExamplesNewSourceThisCycle+neuralTrainingExamplesReplayedThisCycle:0;
 const specialistSubwordPerLanguage=specialistCorpusCheckpoint.languages.map(language=>{
  const morphology=language.layers.morphology;
  return Object.freeze({
   languageTag:language.languageTag,
   observations:morphology.subwordObservations,
   storedUniqueFeatures:morphology.storedSubwordFeatureCount,
   retainedCheckpointFeatures:morphology.retainedSubwordFeatureCount
  });
 });
 const specialistSubwordTrainingSummary=Object.freeze({
  languagesWithSubwordData:specialistSubwordPerLanguage.filter(row=>row.observations>0).length,
  totalObservations:specialistSubwordPerLanguage.reduce((sum,row)=>sum+row.observations,0),
  totalStoredUniqueFeatures:specialistSubwordPerLanguage.reduce((sum,row)=>sum+row.storedUniqueFeatures,0),
  totalRetainedCheckpointFeatures:specialistSubwordPerLanguage.reduce((sum,row)=>sum+row.retainedCheckpointFeatures,0),
  perLanguage:Object.freeze(specialistSubwordPerLanguage)
 });
 const parameterDeltas=Object.freeze({
  statistical:statisticalParameterDelta,
  neural:neuralParameterDelta,
  specialist:specialistParameterDelta
 });
 const learningAcceptanceSummary=summarizeRuntime30AcceptedLearning(
  parameterDeltas,prePostHoldoutEvaluation,trainingSourcesPerLanguage
 );
 const report={
  schemaVersion:"runtime30-authorized-literature-training-report/1.27.0",
  sourceVersionIdPolicy:"runtime30-source-version/2",
   sourceRegistryQualityDiagnostics:registryAudit.mcmQualityDiagnostics,
  sourceSampleFingerprintPolicy:"sampleSha256 identifies the exact sampled text and is not the immutable source identity",
  status:trainingExecuted?"trained-and-runtime-verified":"acquired-and-runtime-verified-checkpoints-reused",
  policyId:EXTERNAL_CORPUS_POLICY_ID,
  registryId:RUNTIME30_AUTHORIZED_REGISTRY_ID,
  acquisitionExecuted:true,
  trainingPipelineExecuted:true,
  trainingExecuted,
  allEngineCheckpointsReused:!trainingExecuted,
  engineTrainingExecuted,
  automaticFullRetrainTriggered,
  incrementalSourceDiversityPreflight,
  trainingKind:"statistical-profile-neural-next-codepoint-and-nine-layer-specialist-self-supervised-pretraining-with-hashed-subword-features",
   ownLexiconPackageCoverage,
   ownSemanticContextPackageCoverage,
   ownPragmaticsPackageCoverage,
  statisticalTrainingMode,
  statisticalNewSourceCount,
  statisticalCandidateNewSourceCount,
  neuralTrainingMode,
  neuralEmbeddingSize:neuralCheckpoint.embeddingSize,
  neuralNewSourceCount,
  neuralIncrementalUpdateScope,
  neuralAdapterLearningRateScale,
  neuralEffectiveLearningRate,
  neuralSelectedLearningRate:neuralCheckpoint.learningRate,
  neuralTrainingCodePointsUsed:sampledNeural.codePointsUsed,
  neuralTrainingCodePointBudget:neuralCodePointBudget,
   neuralTrainingBudgetByLanguage:sampledNeural.perLanguageBudgetByTag??Object.fromEntries(EXPECTED_LANGUAGES.map(language=>[language,0])),
  neuralHoldoutCodePointBudget:neuralHoldoutBudget,
  neuralTrainingSamplingPolicy:"balanced-by-language-then-source across training works only; one complete acquired source per base language is excluded from statistical, neural and specialist training when at least two works are available; remaining training works retain interleaved internal diagnostic blocks; up to 2000000 neural code points per full rebuild/replay; separate 24000 internal and whole-work holdout budgets; cumulative cap 2000000 examples",
  sourceIdentityMigrationSummary,
  neuralReplayCompatibleBaseline:replayCompatibleBaseline,
  neuralFullCorpusRebuild:forceNeuralRetrain&&neuralIncrementalUpdateScope==="all-parameters",
  neuralTrainingCheckpointResumed:previousNeuralCheckpoint!==null,
  neuralBaselinePreservedForEvaluation:forceNeuralRetrain&&neuralBaselineEvaluationKind==="previous-compatible-checkpoint",
  neuralBaselineEvaluationKind:neuralBaselineEvaluationKind??"unavailable",
  statisticalBaselineEvaluationKind:statisticalBaselineEvaluationKind??"unavailable",
  neuralBaselineSourceCount:baselineNeuralCheckpoint?.sourceIds.length??0,
  neuralReplayedSourceCount,
  neuralTrainingExamplesReplayedThisCycle,
  neuralTrainingLanguageCount:neuralTrainingLanguageCoverage.filter(item=>item.codePoints>0).length,
  neuralTrainingLanguagesWithNewData:neuralTrainingLanguageCoverage.filter(item=>item.codePoints>0).map(item=>item.languageTag),
  trainingCodePointsByLanguage:Object.fromEntries(EXPECTED_LANGUAGES.map(language=>[language,trainingCodePointsByLanguage.get(language)??0])),
  neuralTrainingByLanguage:neuralTrainingLanguageCoverage,
  specialistTrainingMode,
  specialistSubwordTrainingSummary,
  specialistDuplicateSegmentsSkipped,
  variantSpecialistTrainingSummary,
  variantNeuralTrainingSummary,
  variantNeuralCheckpointPath:variantNeuralCheckpointJson?variantNeuralCheckpointPath:null,
  variantNeuralCheckpointSha256,
  variantNeuralCheckpointBytes,
  variantSpecialistCheckpointPath:variantSpecialistCheckpointJson?variantSpecialistCheckpointPath:null,
  variantSpecialistCheckpointSha256,
  variantSpecialistCheckpointBytes,
  specialistRuntimeCheckpointSha256,
  specialistRuntimeProfileLanguages:specialistRuntimeCorpusCheckpoint.languagesTrained,
  checkpointBundlePath,
  checkpointBundleSha256,
  checkpointBundleBytes,
  checkpointBundleMustRemainPrivate:true,
  trainingComponents:["statistical-character-ngram-profile","position-aware-neural-next-codepoint-model","specialist-morphology-pretraining","specialist-syntax-pretraining","specialist-grammatical-relations-pretraining","specialist-semantic-context-pretraining","specialist-semantic-relations-pretraining","specialist-pragmatics-pretraining","specialist-cultural-pragmatics-pretraining","specialist-idiom-candidate-pretraining","specialist-ambiguity-context-pretraining"],
  specialistCorpusPretrainingTrained:specialistTrainingMode!=="reused-unchanged-checkpoint",
  specialistCorpusCheckpointReused:specialistTrainingMode==="reused-unchanged-checkpoint",
  specialistCorpusPretraining:{schema:specialistCorpusCheckpoint.schema,trainingMode:specialistCorpusCheckpoint.trainingMode,languagesTrained:specialistCorpusCheckpoint.languagesTrained,documentsTrained:specialistCorpusCheckpoint.documentsTrained,layersTrained:specialistCorpusCheckpoint.layersTrained,checkpointSha256:specialistCheckpointSha256,checkpointBytes:specialistCheckpointBytes,checkpointPath:specialistCheckpointPath,checkpointMustRemainPrivate:true,perLanguage:specialistCorpusCheckpoint.languages.map(language=>({languageTag:language.languageTag,documentCount:language.documentCount,tokenizationStrategy:language.tokenizationStrategy,tokenCount:language.tokenCount,sentenceCount:language.sentenceCount,layerObservations:Object.fromEntries(Object.entries(language.layers).map(([name,layer])=>[name,layer.observations])),morphologySubwordObservations:language.layers.morphology.subwordObservations,morphologySubwordStoredUniqueFeatures:language.layers.morphology.storedSubwordFeatureCount,morphologySubwordRetainedFeatures:language.layers.morphology.retainedSubwordFeatureCount}))},
  modelType:profile.modelType,
  targetLanguages:30,
  languagesTrained:profile.languageCount,
  recordsUsedForTraining:profile.totalRecords,
  statisticalRecordsAddedThisCycle,
  statisticalCandidateRecordsAddedThisCycle:accumulator.totalRecords,
  statisticalParameterDelta,
  neuralParameterDelta,
  specialistParameterDelta,
  learningAcceptanceSummary,
  neuralTrainingExamplesAddedThisCycle,
  neuralTrainingExamplesProcessedThisCycle,
  neuralTrainingExamplesNewSourceThisCycle,
  neuralTrainingExamplesRetainedThisCycle,
  neuralTrainingExamplesRolledBackThisCycle,
  neuralTrainingExamplesUnchangedThisCycle,
  neuralAdapterRollbackSummary,
  neuralAdapterCalibrationSummary,
  neuralEpochSelectionSummary,
  specialistIndependentSourceDiagnosticsSummary,
  specialistIndependentSourceDiagnostics,
  statisticalScoringAlphaSelection:statisticalScoringAlphaSelection?Object.freeze({
   status:statisticalScoringAlphaSelection.status,
   selectionScope:statisticalScoringAlphaSelection.selectionScope,
   independentWholeWorkHoldoutUsedForSelection:false,
   baselineAlpha:statisticalScoringAlphaSelection.baselineAlpha,
   selectedAlpha:statisticalScoringAlphaSelection.selectedAlpha,
   changed:statisticalScoringAlphaSelection.changed,
   languagesCompared:statisticalScoringAlphaSelection.languagesCompared,
   baselineSummary:statisticalScoringAlphaSelection.baselineSummary,
   selectedSummary:statisticalScoringAlphaSelection.selectedSummary,
   candidateResults:statisticalScoringAlphaSelection.candidateResults
  }):null,
  statisticalInternalHoldoutSelection:statisticalInternalHoldoutSelection?Object.freeze({
   status:statisticalInternalHoldoutSelection.status,
   selectionScope:statisticalInternalHoldoutSelection.selectionScope,
   independentWholeWorkHoldoutUsedForSelection:false,
   languagesCompared:statisticalInternalHoldoutSelection.languagesCompared,
   iterations:statisticalInternalHoldoutSelection.iterations,
   rolledBackLanguageTags:statisticalInternalHoldoutSelection.rolledBackLanguageTags,
   retainedCandidateLanguageTags:statisticalInternalHoldoutSelection.retainedCandidateLanguageTags,
   rollbackHistory:statisticalInternalHoldoutSelection.rollbackHistory
  }):null,
  specialistInternalHoldoutSelection:specialistInternalHoldoutSelection?Object.freeze({
   selectionKind:specialistInternalHoldoutSelection.selectionKind,
   selectionScope:specialistInternalHoldoutSelection.selectionScope,
   independentHoldoutUsedForSelection:specialistInternalHoldoutSelection.independentHoldoutUsedForSelection,
   promotionEligible:specialistInternalHoldoutSelection.promotionEligible,
   minimumHoldoutSources:specialistInternalHoldoutSelection.minimumHoldoutSources,
   internalHoldoutSourceCount:specialistInternalHoldoutSelection.internalHoldoutSourceCount,
   retainedLanguageTags:specialistInternalHoldoutSelection.retainedLanguageTags,
   rejectedLanguageTags:specialistInternalHoldoutSelection.rejectedLanguageTags,
   unchangedLanguageTags:specialistInternalHoldoutSelection.unchangedLanguageTags,
   perLanguage:specialistInternalHoldoutSelection.perLanguage
  }):null,
  specialistTrainingDocumentsUsedThisCycle,
  totalSampledCodePoints:sourceRows.reduce((sum,row)=>sum+row.sampledCodePoints,0),
  totalRawSourceBytes:sourceRows.reduce((sum,row)=>sum+row.rawSourceBytes,0),
  provenanceSha256,
  profileSha256,
  profileBytes,
  profileNgramOrders:profile.ngramOrders,
  runtimeProfileChecks,
  runtimeProfileLanguagesVerified:runtimeProfileChecks.length,
  runtimeProfileEvidenceFullyCompleteLanguages:runtimeProfileChecks.filter(item=>item.evidenceCoverageStatus==="complete").length,
  runtimeProfileEvidencePartialLanguages:runtimeProfileChecks.filter(item=>item.evidenceCoverageStatus==="partial").length,
  runtimeEngineBundleChecks,
  runtimeEngineBundleLanguagesVerified,
  runtimeVariantNeuralChecks,
  runtimeVariantNeuralLanguagesVerified,
  runtimeVariantNeuralRoutingIntegrated:runtimeVariantNeuralLanguagesVerified>0,
  runtimeVariantSpecialistChecks,
  runtimeVariantSpecialistLanguagesVerified,
  runtimeVariantSpecialistRoutingIntegrated:runtimeVariantSpecialistLanguagesVerified>0,
  exactLocaleAcquisitionSummary,
  exactLocaleAcquisitionSummaryRows,
  exactLocaleAcquisitionLanguages:exactLocaleAcquisitionSummaryRows.length,
  authorizedSourceCount:ownerRegistry.sources.length,
  worksAcquiredAndValidated:sourceRows.length,
  trainingSourceCount:trainingSourceRows.length,
  trainingSourceDiversityCount,
  worksTrained,
  worksTrainedThisCycle,
  sourcesPerLanguage:Object.fromEntries(EXPECTED_LANGUAGES.map(language=>[language,sourceRows.filter(row=>row.languageBase===language).length])),
  trainingSourcesPerLanguage,
  independentHoldoutSourceCount:independentHoldoutSelection.sourceCount,
  independentHoldoutLanguagesEvaluated:independentHoldoutSelection.languagesEvaluated,
  independentHoldoutBaselineCompatibleLanguages:independentHoldoutSelection.perLanguage.filter(item=>item.baselineIndependentHoldoutAvailable===true).length,
  independentHoldoutHoldoutAlreadyInBaselineLanguages:independentHoldoutSelection.perLanguage.filter(item=>item.holdoutSourcePreviouslyTrained===true).length,
  independentHoldoutMissingLanguages:independentHoldoutSelection.missingLanguages,
  sourceLocaleDeclaredLabels,
  sourceLocaleUnmappedLabels,
  sourceLocaleCoverage,
  sourceLocaleTags:Object.keys(sourceLocaleCoverage),
  variantSourceLocaleTags,
  variantTrainingMatrix,
  variantTrainingMatrixSummary:{
   cataloguedTags:variantTrainingMatrix.length,
   baseLanguageModelsTrained:variantTrainingMatrix.filter(item=>item.isBaseLanguage&&item.trainingStatus==="trained-in-base-language-model").length,
   variantsWithExactLocaleSourceData:variantTrainingMatrix.filter(item=>!item.isBaseLanguage&&item.exactLocaleSourceCount>0).length,
   variantsWithoutExactLocaleSourceData:variantTrainingMatrix.filter(item=>!item.isBaseLanguage&&item.exactLocaleSourceCount===0).length,
   variantsTrainedSeparately:variantTrainingMatrix.filter(item=>!item.isBaseLanguage&&item.trainingStatus==="trained-separately").length,
   specialistDistributionalVariantsPretrained:variantTrainingMatrix.filter(item=>!item.isBaseLanguage&&item.specialistDistributionalPretrained).length,
   specialistDistributionalVariantHoldoutProbes:variantTrainingMatrix.filter(item=>!item.isBaseLanguage&&item.specialistDistributionalHoldoutProbed).length,
   neuralVariantsPretrained:variantTrainingMatrix.filter(item=>!item.isBaseLanguage&&item.neuralVariantPretrained).length,
   neuralVariantHoldoutEvaluations:variantTrainingMatrix.filter(item=>!item.isBaseLanguage&&item.neuralVariantHoldoutEvaluated).length,
   independentVariantEvaluations:variantTrainingMatrix.filter(item=>!item.isBaseLanguage&&item.independentlyEvaluated).length
  },
  variantTrainingStatus:"Separate regional neural training covers "+variantNeuralTrainingSummary.languagesTrained+" exact catalogued locales; "+runtimeVariantNeuralLanguagesVerified+" neural locale tags are routed using exact-locale held-out probes. Regional specialist pretraining covers "+variantSpecialistTrainingSummary.languagesTrained+" exact locales; "+runtimeVariantSpecialistLanguagesVerified+" specialist profiles are consumed across all nine layers using exact-locale held-out probes. These are internal within-work diagnostics, not independent gold validation",
  allThreeEnginesExecutedPerLanguage:runtimeEngineBundleLanguagesVerified===30,
  withinWorkHoldoutEvaluation,
  independentSourceHoldoutSelection:independentHoldoutSelection,
  independentSourceHoldoutEvaluation,
  prePostHoldoutEvaluation,
  holdoutSplit:{
   strategy:"deterministic-complete-source-reservation-plus-within-source-internal-diagnostic",
   independentSourceHoldoutCount:independentHoldoutSelection.sourceCount,
   independentSourceHoldoutLanguages:independentHoldoutSelection.languagesEvaluated,
   independentSourceHoldoutMissingLanguages:independentHoldoutSelection.missingLanguages,
   trainingSourceCount:trainingSourceRows.length,
   trainingSourceDiversityCount,
   totalAcquiredSourceCount:sourceRows.length,
   trainingCodePoints:sourceRows.reduce((sum,row)=>sum+row.trainingCodePoints,0),
   holdoutCodePoints:sourceRows.reduce((sum,row)=>sum+row.holdoutCodePoints,0),
   scope:"whole-work holdout works are excluded from every training engine; other works retain interleaved internal holdout blocks",
   disjoint:true,
   withinSourceBlockCount:16,withinSourceHoldoutEvery:4,
   sequenceBoundaryPolicy:"source identity and contiguous block boundaries are preserved as separate training records and neural sequences"
  },
  neuralModelTrained:true,
  neuralModel:{
   modelId:neuralCheckpoint.modelId,
   modelVersion:neuralCheckpoint.modelVersion,
   schema:neuralCheckpoint.schema,
   sourceCount:neuralCheckpoint.sourceIds.length,
   languageCount:neuralCheckpoint.languageTags.length,
   trainingExamples:neuralCheckpoint.training.examples,
   epochs:neuralCheckpoint.epochs,
   finalLoss:neuralCheckpoint.training.finalLoss,
   lossByEpoch:neuralCheckpoint.training.lossByEpoch,
   trainingObjectiveByEpoch:neuralCheckpoint.training.objectiveByEpoch??[],
   outputCandidatesPerExample:neuralCheckpoint.training.outputCandidatesPerExample??neuralCheckpoint.vocabulary.length,
   negativeSamplesPerExample:neuralCheckpoint.training.negativeSamplesPerExample??neuralCheckpoint.vocabulary.length-1,
   outputCandidateReductionFactor:Number((neuralCheckpoint.vocabulary.length/(neuralCheckpoint.training.outputCandidatesPerExample??neuralCheckpoint.vocabulary.length)).toFixed(2)),
   holdoutEvaluation:neuralHoldoutEvaluation,
   holdoutScope:"the neural checkpoint has an interleaved same-work diagnostic and an independent-source holdout; each source is labelled whole-work or auxiliary sentence-domain, excluded from training, and has zero overlap",
   independentSourceHoldoutEvaluation:neuralIndependentHoldoutEvaluation,
   manifestSha256:neuralCheckpoint.manifestSha256,
   checkpointSha256:neuralCheckpointSha256,
   checkpointBytes:neuralCheckpointBytes,
   checkpointPath:neuralCheckpointPath,
   checkpointMustRemainPrivate:true
  },
  independentGoldValidation:false,
  independentHumanReview:false,
  productIncorporation:false,
  rawTextPersisted:false,
  rawTextPrinted:false,
  rawTextUploaded:false,
  rawTextCommitted:false,
  literalNgramStringsStored:false,
  sources:sourceRows,
  acquisitionRuntimeLayerCoverage:validation.layerCoverage,
  limitations:[
   "The statistical component is a hashed Unicode character n-gram profile; the separate own neural component is a small position-aware next-codepoint predictor, not an LLM or general language model.",
   "Neither statistical nor next-codepoint neural prediction establishes morphology, syntax, contextual semantics, semantic relations, idioms, pragmatics or cultural competence; those layers depend on the specialist runtime and reviewed resources.",
   "This run now creates self-supervised distributional pretraining profiles for all nine specialist layers; these profiles are not reviewed linguistic annotations and are not activated as production parses until exact-language specialist resources receive the required review.",
   "The statistical profile covers the 30 target languages but not every language in the broader catalog; runtime evidence is therefore correctly marked partial rather than complete.",
   "The three-engine bundle is exercised on real source-derived probes; specialist layers without reviewed resources emit explicit unavailable/abstained evidence rather than invented analyses.",
   "Own pragmatics coverage consists of exactly two AI-internally reviewed speech-act patterns per base language (acceptance with commitment and conditional refusal with an alternative); it is not a comprehensive idiom/cultural-pragmatics resource and has no human/native-speaker double review.",
   "The allowlist spans multiple works per base language, but its source selection still does not guarantee balanced dialect, period, genre or register diversity.",
   "Indonesian text is derived from OCR and has not received independent transcription review.",
   "Runtime profile checks prove format acceptance and evidence execution, not language identification accuracy or linguistic acceptance.",
   "The within-work holdout reserves every fourth block across 16 contiguous blocks from training works; it remains an internal diagnostic and is not cross-work generalization.",
   "A deterministic independent-source holdout reserves one successfully acquired source per base language, excluding it from all three engines and checkpoint source ledgers. Exact-base complete works are preferred; exact-base auxiliary sentence-domain sources are a separately labelled fallback to preserve regional works for training.",
   "Independent-source evaluation measures statistical language-profile ranking and neural next-codepoint prediction on disjoint source IDs. Whole-work and auxiliary sentence-domain results are reported separately; neither establishes morphology, syntax, contextual semantics, pragmatics or human-level comprehension.",
   "Exact-locale neural checkpoints are trained separately from the 30-language base checkpoint and are selected by runtime inference only for their exact canonical locale tags, with internal within-work holdout routing probes; they are not independently validated and these probes do not establish linguistic accuracy."
  ]
 };
 dependencies.onProgress?.(Object.freeze({event:"training-report-serialization-started",sourceCount:sourceRows.length,languageCount:report.languagesTrained}));
 const reportJson=JSON.stringify(report,null,2)+"\n";
 dependencies.onProgress?.(Object.freeze({event:"training-report-serialization-completed",reportBytes:Buffer.byteLength(reportJson,"utf8")}));
 const outputEntries=[
  {target:outputPath,content:profileJson},
  {target:neuralCheckpointPath,content:neuralCheckpointJson},
  {target:specialistCheckpointPath,content:specialistCheckpointJson},
  ...(variantSpecialistCheckpointJson?[{target:variantSpecialistCheckpointPath,content:variantSpecialistCheckpointJson}]:[]),
  ...(variantNeuralCheckpointJson?[{target:variantNeuralCheckpointPath,content:variantNeuralCheckpointJson}]:[]),
  {target:checkpointBundlePath,content:checkpointBundleJson},
  {target:reportPath,content:reportJson}
 ];
 dependencies.onProgress?.(Object.freeze({event:"private-training-output-transaction-started",artifactCount:outputEntries.length,totalBytes:outputEntries.reduce((sum,item)=>sum+Buffer.byteLength(item.content,"utf8"),0)}));
 await writePrivateFilesTransaction(outputEntries,overwrite,dependencies);
 dependencies.onProgress?.(Object.freeze({event:"private-training-output-transaction-completed",artifactCount:outputEntries.length}));
 return {
  status:report.status,
  sourceVersionIdPolicy:report.sourceVersionIdPolicy,
  sourceSampleFingerprintPolicy:report.sourceSampleFingerprintPolicy,
  acquisitionExecuted:report.acquisitionExecuted,
  trainingPipelineExecuted:report.trainingPipelineExecuted,
  trainingExecuted:report.trainingExecuted,
  allEngineCheckpointsReused:report.allEngineCheckpointsReused,
  engineTrainingExecuted:report.engineTrainingExecuted,
  automaticFullRetrainTriggered:report.automaticFullRetrainTriggered,
  incrementalSourceDiversityPreflight:report.incrementalSourceDiversityPreflight,
  neuralSelectedLearningRate:report.neuralSelectedLearningRate,
  trainingKind:report.trainingKind,
   ownLexiconPackageCoverage:report.ownLexiconPackageCoverage,
   ownSemanticContextPackageCoverage:report.ownSemanticContextPackageCoverage,
   ownPragmaticsPackageCoverage:report.ownPragmaticsPackageCoverage,
  specialistCorpusPretrainingTrained:report.specialistCorpusPretrainingTrained,
  specialistCorpusCheckpointReused:report.specialistCorpusCheckpointReused,
  specialistLayersTrained:specialistCorpusCheckpoint.layersTrained,
  specialistLanguagesTrained:specialistCorpusCheckpoint.languagesTrained,
  specialistDocumentsTrained:specialistCorpusCheckpoint.documentsTrained,
  specialistSubwordTrainingSummary:report.specialistSubwordTrainingSummary,
  specialistDuplicateSegmentsSkipped:report.specialistDuplicateSegmentsSkipped,
  specialistTokenizationByLanguage:specialistCorpusCheckpoint.languages.map(language=>({
   languageTag:language.languageTag,
   tokenizationStrategy:language.tokenizationStrategy,
   tokenCount:language.tokenCount,
   sentenceCount:language.sentenceCount
  })),
  specialistCheckpointPath,
  specialistCheckpointSha256,
  specialistCheckpointBytes,
  languagesTrained:report.languagesTrained,
  sourceRegistryQualityDiagnostics:report.sourceRegistryQualityDiagnostics,
  authorizedSourceCount:report.authorizedSourceCount,
  worksAcquiredAndValidated:report.worksAcquiredAndValidated,
  trainingSourceCount:report.trainingSourceCount,
  trainingSourceDiversityCount:report.trainingSourceDiversityCount,
  worksTrained:report.worksTrained,
  worksTrainedThisCycle:report.worksTrainedThisCycle,
  sourcesPerLanguage:report.sourcesPerLanguage,
  trainingSourcesPerLanguage:report.trainingSourcesPerLanguage,
  trainingCodePointsByLanguage:report.trainingCodePointsByLanguage,
  independentHoldoutSourceCount:report.independentHoldoutSourceCount,
  independentHoldoutLanguagesEvaluated:report.independentHoldoutLanguagesEvaluated,
  independentHoldoutBaselineCompatibleLanguages:report.independentHoldoutBaselineCompatibleLanguages,
  independentHoldoutHoldoutAlreadyInBaselineLanguages:report.independentHoldoutHoldoutAlreadyInBaselineLanguages,
  independentHoldoutMissingLanguages:report.independentHoldoutMissingLanguages,
  independentSourceHoldoutEvaluation:report.independentSourceHoldoutEvaluation,
  prePostHoldoutEvaluation:report.prePostHoldoutEvaluation,
  neuralIndependentHoldoutEvaluation:report.neuralIndependentHoldoutEvaluation,
  recordsUsedForTraining:report.recordsUsedForTraining,
  statisticalRecordsAddedThisCycle:report.statisticalRecordsAddedThisCycle,
  statisticalCandidateRecordsAddedThisCycle:report.statisticalCandidateRecordsAddedThisCycle,
  statisticalCandidateNewSourceCount:report.statisticalCandidateNewSourceCount,
  statisticalParameterDelta:report.statisticalParameterDelta,
  neuralParameterDelta:report.neuralParameterDelta,
  specialistParameterDelta:report.specialistParameterDelta,
  learningAcceptanceSummary:report.learningAcceptanceSummary,
  neuralTrainingExamplesAddedThisCycle:report.neuralTrainingExamplesAddedThisCycle,
  neuralTrainingExamplesProcessedThisCycle:report.neuralTrainingExamplesProcessedThisCycle,
  neuralTrainingExamplesNewSourceThisCycle:report.neuralTrainingExamplesNewSourceThisCycle,
  neuralTrainingExamplesReplayedThisCycle:report.neuralTrainingExamplesReplayedThisCycle,
  neuralTrainingExamplesRetainedThisCycle:report.neuralTrainingExamplesRetainedThisCycle,
  neuralTrainingExamplesRolledBackThisCycle:report.neuralTrainingExamplesRolledBackThisCycle,
  neuralTrainingExamplesUnchangedThisCycle:report.neuralTrainingExamplesUnchangedThisCycle,
  neuralAdapterRollbackSummary:report.neuralAdapterRollbackSummary,
  neuralReplayCompatibleBaseline:report.neuralReplayCompatibleBaseline,
  neuralFullCorpusRebuild:report.neuralFullCorpusRebuild,
  neuralTrainingCheckpointResumed:report.neuralTrainingCheckpointResumed,
  neuralBaselinePreservedForEvaluation:report.neuralBaselinePreservedForEvaluation,
  neuralBaselineEvaluationKind:report.neuralBaselineEvaluationKind,
  neuralBaselineSourceCount:report.neuralBaselineSourceCount,
  neuralIncrementalUpdateScope:report.neuralIncrementalUpdateScope,
  neuralReplayedSourceCount:report.neuralReplayedSourceCount,
  sourceIdentityMigrationSummary:report.sourceIdentityMigrationSummary,
  neuralAdapterCalibrationSummary:report.neuralAdapterCalibrationSummary,
  neuralEpochSelectionSummary:report.neuralEpochSelectionSummary,
  neuralAdapterCalibrationCodePointsProcessed:report.neuralAdapterCalibrationSummary?.codePointsProcessed??0,
  neuralAdapterCalibrationExamplesProcessed:report.neuralAdapterCalibrationSummary?.examplesProcessed??0,
  neuralAdapterCalibrationPerLanguage:report.neuralAdapterCalibrationSummary?.perLanguage??[],
  specialistIndependentSourceDiagnosticsSummary:report.specialistIndependentSourceDiagnosticsSummary,
  specialistIndependentSourceDiagnostics:report.specialistIndependentSourceDiagnostics,
  statisticalScoringAlphaSelection:report.statisticalScoringAlphaSelection,
  statisticalInternalHoldoutSelection:report.statisticalInternalHoldoutSelection,
  specialistInternalHoldoutSelection:report.specialistInternalHoldoutSelection,
  specialistTrainingDocumentsUsedThisCycle:report.specialistTrainingDocumentsUsedThisCycle,
  totalSampledCodePoints:report.totalSampledCodePoints,
  profileSha256,
  profileBytes,
  runtimeProfileLanguagesVerified:report.runtimeProfileLanguagesVerified,
  runtimeEngineBundleLanguagesVerified:report.runtimeEngineBundleLanguagesVerified,
  allThreeEnginesExecutedPerLanguage:report.allThreeEnginesExecutedPerLanguage,
  statisticalHoldoutTop1Accuracy:report.withinWorkHoldoutEvaluation.top1Accuracy,
  statisticalHoldoutTop3Recall:report.withinWorkHoldoutEvaluation.top3Recall,
  statisticalHoldoutLanguagesEvaluated:report.withinWorkHoldoutEvaluation.languagesEvaluated,
  statisticalHoldoutPerLanguage:report.withinWorkHoldoutEvaluation.perLanguage,
  statisticalIndependentHoldoutTop1Accuracy:report.independentSourceHoldoutEvaluation.top1Accuracy,
  statisticalIndependentHoldoutTop3Recall:report.independentSourceHoldoutEvaluation.top3Recall,
  statisticalIndependentHoldoutLanguagesEvaluated:report.independentSourceHoldoutEvaluation.languagesEvaluated,
  statisticalIndependentHoldoutPerLanguage:report.independentSourceHoldoutEvaluation.perLanguage,
  neuralHoldoutExamples:neuralHoldoutEvaluation.examples,
  neuralHoldoutLanguagesEvaluated:neuralHoldoutEvaluation.languagesEvaluated,
  neuralHoldoutPerLanguage:neuralHoldoutEvaluation.perLanguage,
  specialistLayerCoverageByLanguage:report.runtimeEngineBundleChecks.map(item=>({languageBase:item.languageBase,executedEngines:item.executedEngines,failureCount:item.failureCount,layerStatuses:item.specialistLayerStatuses})),
  neuralHoldoutMeanNegativeLogLikelihood:neuralHoldoutEvaluation.meanNegativeLogLikelihood,
  neuralHoldoutVocabularyCoverage,
  neuralIndependentHoldoutExamples:neuralIndependentHoldoutEvaluation?.examples??0,
  neuralIndependentHoldoutLanguagesEvaluated:neuralIndependentHoldoutEvaluation?.languagesEvaluated??0,
  neuralIndependentHoldoutMissingLanguages:neuralIndependentHoldoutEvaluation?.missingLanguages??EXPECTED_LANGUAGES,
  neuralIndependentHoldoutPerLanguage:neuralIndependentHoldoutEvaluation?.perLanguage??[],
  neuralIndependentHoldoutMeanNegativeLogLikelihood:neuralIndependentHoldoutEvaluation?.meanNegativeLogLikelihood??null,
  neuralIndependentHoldoutVocabularyCoverage,
  neuralIndependentHoldoutEvaluationCodePoints:sampledNeuralIndependentHoldout.codePointsUsed,
  trainingSequencesPerLanguage:12,
  trainingSequenceBoundaryPolicy:"each-contiguous-block-is-a-separate-training-record-and-neural-sequence",
  outputPath,
  reportPath,
  neuralCheckpointPath,
  checkpointBundlePath,
  checkpointBundleSha256,
  checkpointBundleBytes,
  sourceLocaleDeclaredLabels:report.sourceLocaleDeclaredLabels,
  sourceLocaleUnmappedLabels:report.sourceLocaleUnmappedLabels,
  sourceLocaleCoverage:report.sourceLocaleCoverage,
  sourceLocaleTags:report.sourceLocaleTags,
  variantSourceLocaleTags:report.variantSourceLocaleTags,
  variantTrainingMatrix:report.variantTrainingMatrix,
  variantTrainingMatrixSummary:report.variantTrainingMatrixSummary,
  variantTrainingStatus:report.variantTrainingStatus,
  statisticalTrainingMode:report.statisticalTrainingMode,
  statisticalNewSourceCount:report.statisticalNewSourceCount,
  neuralTrainingMode:report.neuralTrainingMode,
  neuralEmbeddingSize:report.neuralEmbeddingSize,
  specialistTrainingMode:report.specialistTrainingMode,
  variantSpecialistTrainingSummary:report.variantSpecialistTrainingSummary,
  runtimeVariantSpecialistRoutingIntegrated:report.runtimeVariantSpecialistRoutingIntegrated,
  runtimeVariantSpecialistLanguagesVerified:report.runtimeVariantSpecialistLanguagesVerified,
  variantNeuralTrainingSummary:report.variantNeuralTrainingSummary,
  variantNeuralEmbeddingSize:report.variantNeuralTrainingSummary?.embeddingSize??null,
  variantNeuralCheckpointPath:report.variantNeuralCheckpointPath,
  variantSpecialistCheckpointPath:report.variantSpecialistCheckpointPath,
  variantSpecialistCheckpointSha256:report.variantSpecialistCheckpointSha256,
  variantSpecialistCheckpointBytes:report.variantSpecialistCheckpointBytes,
  specialistRuntimeCheckpointSha256:report.specialistRuntimeCheckpointSha256,
  specialistRuntimeProfileLanguages:report.specialistRuntimeProfileLanguages,
  neuralNewSourceCount:report.neuralNewSourceCount,
  neuralCheckpointSha256,
  neuralCheckpointBytes,
  neuralTrainingExamples:neuralCheckpoint.training.examples,
  neuralTrainingObjectiveByEpoch:neuralCheckpoint.training.objectiveByEpoch??[],
  neuralOutputCandidatesPerExample:neuralCheckpoint.training.outputCandidatesPerExample??neuralCheckpoint.vocabulary.length,
  neuralNegativeSamplesPerExample:neuralCheckpoint.training.negativeSamplesPerExample??neuralCheckpoint.vocabulary.length-1,
  neuralOutputCandidateReductionFactor:Number((neuralCheckpoint.vocabulary.length/(neuralCheckpoint.training.outputCandidatesPerExample??neuralCheckpoint.vocabulary.length)).toFixed(2)),
  neuralVocabularyLimit:neuralVocabularyLimit,
  neuralVocabularyExpansionAudit,
  automaticNeuralVocabularyExpansionDetected,
  neuralVocabularyExpansionStatus:automaticNeuralVocabularyExpansionDetected
   ?"deferred-preserve-existing-checkpoint-and-adapter-update":"not-required",
   neuralHoldoutEvaluationCodePoints:sampledNeuralHoldout.codePointsUsed,
   neuralVocabularySize:neuralCheckpoint.vocabulary.length,
  neuralTrainingCodePointsUsed:report.neuralTrainingCodePointsUsed,
  neuralTrainingCodePointBudget:report.neuralTrainingCodePointBudget,
  neuralHoldoutCodePointBudget:report.neuralHoldoutCodePointBudget,
  neuralTrainingSamplingPolicy:report.neuralTrainingSamplingPolicy,
  neuralTrainingLanguageCount:report.neuralTrainingLanguageCount,
  neuralTrainingLanguagesWithNewData:report.neuralTrainingLanguagesWithNewData,
  neuralTrainingByLanguage:report.neuralTrainingByLanguage,
  neuralModelSchema:neuralCheckpoint.schema,
  neuralContextWindowSize:neuralCheckpoint.contextWindowSize,
  neuralLanguagesTrained:neuralCheckpoint.languageTags.length,
  rawTextPersisted:false,
  rawTextUploaded:false,
  neuralModelTrained:true,
  independentGoldValidation:false
 };
}
export function approvedTrainingUsage(){
 return [
  "Entrenamiento RUNTIME-30 de corpus autorizados CC0/dominio público con persistencia cifrada obligatoria:",
  "  RUNTIME30_CHECKPOINT_ENCRYPTION_KEY=<base64-32-bytes> npm run train:approved-literature-runtime30 --prefix 1 -- --max-code-points=4000 --output=RUTA_PRIVADA/runtime30-profile.json",
  "  RUNTIME30_CHECKPOINT_ENCRYPTION_KEY=<misma-clave> npm run train:approved-literature-runtime30 --prefix 1 -- --resume-checkpoint-bundle=RUTA_PRIVADA/runtime30-profile.checkpoint-bundle.enc.json --output=RUTA_PRIVADA/runtime30-profile.json",
  "La clave debe ser aleatoria, guardarse fuera del repositorio y conservarse para poder recuperar los checkpoints; nunca se escribe en archivos del proyecto.",
  "El entrypoint de producción entrena en un directorio temporal privado, cifra con AES-256-GCM el perfil, checkpoints y reporte, persiste sólo sobres cifrados y elimina el staging al finalizar.",
  "El registro de entrenamiento conserva procedencia y métricas, no texto bruto. Los perfiles especialistas son señales autosupervisadas, no anotaciones revisadas ni análisis de producción validados.",
  "El motor neuronal sigue siendo un predictor de siguiente punto de código, no un LLM; las capas sin recursos lingüísticos exactos revisados deben abstenerse."
 ].join("\n");
}
async function main(){
 const options=parseApprovedTrainingOptions(process.argv.slice(2));
 if(options.help){process.stdout.write(approvedTrainingUsage()+"\n");return;}
 const result=await trainApprovedLiteratureRuntime30(options,{onProgress:event=>process.stdout.write(JSON.stringify(event)+"\n")});
 process.stdout.write(JSON.stringify(result,null,2)+"\n");
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 main().catch(error=>{
  process.stderr.write(JSON.stringify({code:error?.code??"runtime30-training-error",message:String(error?.message??error),stack:String(error?.stack??"").split("\n").slice(0,16).join("\n")})+"\n");
  process.exitCode=1;
 });
}
