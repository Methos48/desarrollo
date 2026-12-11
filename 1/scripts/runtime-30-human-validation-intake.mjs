import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { LANGUAGE_CATALOG } from "../dist/language-catalog.js";

export const RUNTIME30_HUMAN_REVIEW_SCHEMA_VERSION="1.0.0";
export const RUNTIME30_HUMAN_REVIEW_DIMENSIONS=Object.freeze(["morphology","syntax","contextual-sense","semantics","contextual-disambiguation","semantic-relations","complex-syntax","idiom","discourse-coherence","pragmatics"]);
export const RUNTIME30_HUMAN_REVIEW_SCENARIOS=Object.freeze(["ordinary","negative","ambiguous","adversarial","abstention"]);
export const RUNTIME30_HUMAN_REVIEW_LANGUAGES=Object.freeze(LANGUAGE_CATALOG.map(language=>language.tag));
export const RUNTIME30_HUMAN_REVIEW_TAGS=Object.freeze(LANGUAGE_CATALOG.flatMap(language=>[language.tag,...language.variants]));
const CASE_KEYS=["schemaVersion","caseId","languageTag","dimension","scenario","inputText","expectedValue","sourceReference"];
const REVIEW_KEYS=["schemaVersion","caseId","languageTag","dimension","scenario","reviewerSlot","reviewerReference","competenceEvidenceReference","variantExpertiseEvidenceReference","reviewEvidenceReference","independenceDeclaration","decision","reviewedAt"];
const ADJ_KEYS=["schemaVersion","caseId","languageTag","dimension","scenario","adjudicatorReference","competenceEvidenceReference","variantExpertiseEvidenceReference","adjudicationEvidenceReference","decision","reviewedAt"];
const DECISIONS=new Set(["accept","revise","reject","ambiguous"]),UTC=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;
const isRecord=v=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const ref=v=>typeof v==="string"&&v.length>2&&v.length<=512&&v.trim()===v&&!/[\r\n\t]/u.test(v);
const time=v=>typeof v==="string"&&UTC.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v;
const key=x=>x.languageTag+"|"+x.dimension+"|"+(x.scenario??"ordinary")+"|"+x.caseId;
const COVERAGE_SEPARATOR=String.fromCharCode(31);
const EMPTY_COVERAGE=Object.freeze({caseCount:0,reviewConsensusCount:0,awaitingTwoReviewsCount:0,awaitingAdjudicationCount:0,correctionOrDisagreementCount:0});
function aggregateCoverage(rows,dimensions){
 const counts=new Map();
 for(const row of rows){
  const bucketKey=dimensions.map(name=>row[name]??"ordinary").join(COVERAGE_SEPARATOR);
  let bucket=counts.get(bucketKey);
  if(!bucket){
   bucket={caseCount:0,reviewConsensusCount:0,awaitingTwoReviewsCount:0,awaitingAdjudicationCount:0,correctionOrDisagreementCount:0};
   counts.set(bucketKey,bucket);
  }
  bucket.caseCount++;
  if(row.status==="review-consensus-awaiting-external-authentication")bucket.reviewConsensusCount++;
  else if(row.status==="awaiting-two-independent-reviews")bucket.awaitingTwoReviewsCount++;
  else if(row.status==="awaiting-independent-adjudication")bucket.awaitingAdjudicationCount++;
  else if(row.status==="review-requires-correction-or-adjudication")bucket.correctionOrDisagreementCount++;
 }
 return counts;
}
function coverageBucket(counts,...values){return counts.get(values.join(COVERAGE_SEPARATOR))??EMPTY_COVERAGE;}

function parse(text,label){
 if(typeof text!=="string"||text.length>64*1024*1024)throw Error(label+" missing/too large");
 if(!text)return [];
 if(!text.endsWith("\n")||text.startsWith("\uFEFF"))throw Error(label+" must be UTF-8 JSONL ending LF without BOM");
 return text.slice(0,-1).split("\n").map((s,i)=>{if(!s)throw Error(label+" blank line "+(i+1));try{return JSON.parse(s)}catch{throw Error(label+" invalid JSON line "+(i+1))}});
}
function validCase(x){
 if(!isRecord(x)||Object.keys(x).some(k=>!CASE_KEYS.includes(k))||x.schemaVersion!=="1.0.0"||!ref(x.caseId)||
 !RUNTIME30_HUMAN_REVIEW_TAGS.includes(x.languageTag)||!RUNTIME30_HUMAN_REVIEW_DIMENSIONS.includes(x.dimension)||
 (x.scenario!==undefined&&!RUNTIME30_HUMAN_REVIEW_SCENARIOS.includes(x.scenario))||
 typeof x.inputText!=="string"||!x.inputText.trim()||x.inputText.length>16384||!ref(x.sourceReference)||x.expectedValue===undefined)throw Error("invalid gold case/source/language/dimension");
 return Object.freeze({...x,scenario:x.scenario??"ordinary"});
}
function validReview(x){
 if(!isRecord(x)||Object.keys(x).some(k=>!REVIEW_KEYS.includes(k))||x.schemaVersion!=="1.0.0"||!ref(x.caseId)||
 !RUNTIME30_HUMAN_REVIEW_TAGS.includes(x.languageTag)||!RUNTIME30_HUMAN_REVIEW_DIMENSIONS.includes(x.dimension)||
 (x.scenario!==undefined&&!RUNTIME30_HUMAN_REVIEW_SCENARIOS.includes(x.scenario))||
 ![1,2].includes(x.reviewerSlot)||!ref(x.reviewerReference)||!ref(x.competenceEvidenceReference)||
 !ref(x.variantExpertiseEvidenceReference)||!ref(x.reviewEvidenceReference)||x.independenceDeclaration!==true||
 !DECISIONS.has(x.decision)||!time(x.reviewedAt))throw Error("invalid review/competence/variant/independence evidence");
 return Object.freeze({...x,scenario:x.scenario??"ordinary"});
}
function validAdjudication(x){
 if(!isRecord(x)||Object.keys(x).some(k=>!ADJ_KEYS.includes(k))||x.schemaVersion!=="1.0.0"||!ref(x.caseId)||
 !RUNTIME30_HUMAN_REVIEW_TAGS.includes(x.languageTag)||!RUNTIME30_HUMAN_REVIEW_DIMENSIONS.includes(x.dimension)||
 (x.scenario!==undefined&&!RUNTIME30_HUMAN_REVIEW_SCENARIOS.includes(x.scenario))||
 !ref(x.adjudicatorReference)||!ref(x.competenceEvidenceReference)||
 (!RUNTIME30_HUMAN_REVIEW_LANGUAGES.includes(x.languageTag)&&!ref(x.variantExpertiseEvidenceReference))||
 (x.variantExpertiseEvidenceReference!==undefined&&!ref(x.variantExpertiseEvidenceReference))||
 !ref(x.adjudicationEvidenceReference)||!DECISIONS.has(x.decision)||!time(x.reviewedAt))throw Error("invalid adjudication/competence/exact-variant expertise evidence");
 return Object.freeze({...x,scenario:x.scenario??"ordinary"});
}
export function buildRuntime30HumanValidationKit(input){
 const cases=(input?.casesText!==undefined?parse(input.casesText,"cases"):input?.cases??[]).map(validCase);
 if(!cases.length)throw Error("at least one case required");
 const ids=new Set();for(const x of cases){if(ids.has(key(x)))throw Error("duplicate case "+x.caseId);ids.add(key(x));}
 const reviewerTemplate=cases.flatMap(x=>[1,2].map(reviewerSlot=>({schemaVersion:"1.0.0",caseId:x.caseId,languageTag:x.languageTag,dimension:x.dimension,scenario:x.scenario,reviewerSlot,reviewerReference:"",competenceEvidenceReference:"",variantExpertiseEvidenceReference:"",reviewEvidenceReference:"",independenceDeclaration:false,decision:"",reviewedAt:""})));
 const adjudicationTemplate=cases.map(x=>({schemaVersion:"1.0.0",caseId:x.caseId,languageTag:x.languageTag,dimension:x.dimension,scenario:x.scenario,adjudicatorReference:"",competenceEvidenceReference:"",...(RUNTIME30_HUMAN_REVIEW_LANGUAGES.includes(x.languageTag)?{}:{variantExpertiseEvidenceReference:""}),adjudicationEvidenceReference:"",decision:"",reviewedAt:""}));
 const dimensionCounts=aggregateCoverage(cases,["languageTag","dimension"]);
 const scenarioCounts=aggregateCoverage(cases,["languageTag","scenario"]);
 const scenarioDimensionCounts=aggregateCoverage(cases,["languageTag","dimension","scenario"]);
 const coverageMatrix=RUNTIME30_HUMAN_REVIEW_TAGS.flatMap(languageTag=>RUNTIME30_HUMAN_REVIEW_DIMENSIONS.map(dimension=>({languageTag,dimension,caseCount:coverageBucket(dimensionCounts,languageTag,dimension).caseCount})));
 const scenarioCoverageMatrix=RUNTIME30_HUMAN_REVIEW_TAGS.flatMap(languageTag=>RUNTIME30_HUMAN_REVIEW_SCENARIOS.map(scenario=>({languageTag,scenario,caseCount:coverageBucket(scenarioCounts,languageTag,scenario).caseCount})));
 const scenarioDimensionCoverageMatrix=RUNTIME30_HUMAN_REVIEW_TAGS.flatMap(languageTag=>
  RUNTIME30_HUMAN_REVIEW_DIMENSIONS.flatMap(dimension=>
   RUNTIME30_HUMAN_REVIEW_SCENARIOS.map(scenario=>({languageTag,dimension,scenario,caseCount:coverageBucket(scenarioDimensionCounts,languageTag,dimension,scenario).caseCount}))
  )
 );
 return Object.freeze({schemaVersion:"1.0.0",languageCount:RUNTIME30_HUMAN_REVIEW_LANGUAGES.length,tagCount:RUNTIME30_HUMAN_REVIEW_TAGS.length,dimensionCount:RUNTIME30_HUMAN_REVIEW_DIMENSIONS.length,scenarioCount:RUNTIME30_HUMAN_REVIEW_SCENARIOS.length,caseCount:cases.length,requiredIndependentReviews:cases.length*2,requiredAdjudications:cases.length,humanValidationStatus:"pending-external-review",reviewerTemplate:Object.freeze(reviewerTemplate),adjudicationTemplate:Object.freeze(adjudicationTemplate),coverageMatrix:Object.freeze(coverageMatrix),scenarioCoverageMatrix:Object.freeze(scenarioCoverageMatrix),scenarioDimensionCoverageMatrix:Object.freeze(scenarioDimensionCoverageMatrix)});
}
export function auditRuntime30HumanValidation(input){
 const cases=parse(input?.casesText,"cases").map(validCase),reviews=parse(input?.reviewsText??"","reviews").map(validReview),adjudications=parse(input?.adjudicationsText??"","adjudications").map(validAdjudication);
 if(!cases.length)throw Error("no cases supplied");
 const cm=new Map();for(const x of cases){if(cm.has(key(x)))throw Error("duplicate case "+x.caseId);cm.set(key(x),x);}
 const rm=new Map();for(const x of reviews){const k=key(x);if(!cm.has(k))throw Error("unknown case/locale/dimension "+x.caseId);const group=rm.get(k)??[];if(group.some(r=>r.reviewerSlot===x.reviewerSlot))throw Error("duplicate reviewer slot "+x.caseId);if(group.some(r=>r.reviewerReference===x.reviewerReference))throw Error("duplicate reviewer identity "+x.caseId);group.push(x);rm.set(k,group);}
 const am=new Map();for(const x of adjudications){const k=key(x);if(!cm.has(k))throw Error("unknown adjudication case "+x.caseId);if(am.has(k))throw Error("duplicate adjudication "+x.caseId);am.set(k,x);}
 const rows=[];
 for(const [k,x] of cm){
  const pair=rm.get(k)??[];
  if(pair.length!==2||new Set(pair.map(r=>r.reviewerSlot)).size!==2){rows.push({caseId:x.caseId,languageTag:x.languageTag,dimension:x.dimension,scenario:x.scenario,status:"awaiting-two-independent-reviews"});continue;}
  if(new Set(pair.map(r=>r.reviewerReference)).size!==2||new Set(pair.map(r=>r.competenceEvidenceReference)).size!==2)throw Error("distinct reviewers/competence proof required "+x.caseId);
  const adj=am.get(k);if(!adj){rows.push({caseId:x.caseId,languageTag:x.languageTag,dimension:x.dimension,scenario:x.scenario,status:"awaiting-independent-adjudication"});continue;}
  if(pair.some(r=>r.reviewerReference===adj.adjudicatorReference||r.competenceEvidenceReference===adj.competenceEvidenceReference))throw Error("adjudicator must be independent "+x.caseId);
  const ok=pair.every(r=>r.decision==="accept")&&adj.decision==="accept";
  rows.push({caseId:x.caseId,languageTag:x.languageTag,dimension:x.dimension,scenario:x.scenario,status:ok?"review-consensus-awaiting-external-authentication":"review-requires-correction-or-adjudication",reviewerCount:2,adjudicatorReference:adj.adjudicatorReference,decision:adj.decision});
 }
 const dimensionCounts=aggregateCoverage(rows,["languageTag","dimension"]);
 const scenarioCounts=aggregateCoverage(rows,["languageTag","scenario"]);
 const scenarioDimensionCounts=aggregateCoverage(rows,["languageTag","dimension","scenario"]);
 const coverageMatrix=RUNTIME30_HUMAN_REVIEW_TAGS.flatMap(languageTag=>RUNTIME30_HUMAN_REVIEW_DIMENSIONS.map(dimension=>({languageTag,dimension,...coverageBucket(dimensionCounts,languageTag,dimension)})));
 const scenarioCoverageMatrix=RUNTIME30_HUMAN_REVIEW_TAGS.flatMap(languageTag=>RUNTIME30_HUMAN_REVIEW_SCENARIOS.map(scenario=>({languageTag,scenario,...coverageBucket(scenarioCounts,languageTag,scenario)})));
 const scenarioDimensionCoverageMatrix=RUNTIME30_HUMAN_REVIEW_TAGS.flatMap(languageTag=>
  RUNTIME30_HUMAN_REVIEW_DIMENSIONS.flatMap(dimension=>
   RUNTIME30_HUMAN_REVIEW_SCENARIOS.map(scenario=>({languageTag,dimension,scenario,...coverageBucket(scenarioDimensionCounts,languageTag,dimension,scenario)}))
  )
 );
 const consensus=rows.filter(x=>x.status==="review-consensus-awaiting-external-authentication").length,ready=coverageMatrix.filter(x=>x.caseCount>=50&&x.reviewConsensusCount>=50).length,scenarioReady=scenarioCoverageMatrix.filter(x=>x.caseCount>=50&&x.reviewConsensusCount>=50).length,scenarioDimensionReady=scenarioDimensionCoverageMatrix.filter(x=>x.caseCount>=50&&x.reviewConsensusCount>=50).length;
 return Object.freeze({schemaVersion:"1.0.0",status:"audited-process-evidence",languageCount:RUNTIME30_HUMAN_REVIEW_LANGUAGES.length,tagCount:RUNTIME30_HUMAN_REVIEW_TAGS.length,dimensionCount:RUNTIME30_HUMAN_REVIEW_DIMENSIONS.length,scenarioCount:RUNTIME30_HUMAN_REVIEW_SCENARIOS.length,caseCount:rows.length,reviewRecords:reviews.length,adjudicationRecords:adjudications.length,reviewConsensusAwaitingExternalAuthentication:consensus,dimensionsMeetingMinimum50ReviewedCases:ready,scenariosMeetingMinimum50ReviewedCases:scenarioReady,scenarioDimensionsMeetingMinimum50ReviewedCases:scenarioDimensionReady,coverageMatrix:Object.freeze(coverageMatrix),scenarioCoverageMatrix:Object.freeze(scenarioCoverageMatrix),scenarioDimensionCoverageMatrix:Object.freeze(scenarioDimensionCoverageMatrix),cases:Object.freeze(rows),speakerValidation:Object.freeze({status:"not-certified",reason:"identity and competence evidence require independent external authentication",evidenceReferencesAudited:false,nativeSpeakerStatusAuthenticated:false,minimumCasesPerLanguageDimension:50,languageDimensionsAtMinimum:ready,totalLanguageDimensions:RUNTIME30_HUMAN_REVIEW_TAGS.length*RUNTIME30_HUMAN_REVIEW_DIMENSIONS.length,minimumCasesPerLanguageScenario:50,languageScenariosAtMinimum:scenarioReady,totalLanguageScenarios:RUNTIME30_HUMAN_REVIEW_TAGS.length*RUNTIME30_HUMAN_REVIEW_SCENARIOS.length,minimumCasesPerLanguageDimensionScenario:50,languageDimensionScenariosAtMinimum:scenarioDimensionReady,totalLanguageDimensionScenarios:RUNTIME30_HUMAN_REVIEW_TAGS.length*RUNTIME30_HUMAN_REVIEW_DIMENSIONS.length*RUNTIME30_HUMAN_REVIEW_SCENARIOS.length}),acceptance:Object.freeze({accreditedLanguages:0,accreditedDimensions:0,goldPackagesReleased:0,reason:"the intake cannot authenticate identities, credentials or native-speaker competence"})});
}
async function main(){
 const args=new Map();for(const a of process.argv.slice(2)){const m=/^--(cases|reviews|adjudications|output)=(.*)$/u.exec(a);if(!m||args.has(m[1]))throw Error("invalid arg "+a);args.set(m[1],m[2]);}
 if(!args.get("cases")||!args.get("output"))throw Error("Usage: node scripts/runtime-30-human-validation-intake.mjs --cases=CASES.jsonl --reviews=REVIEWS.jsonl --adjudications=ADJ.jsonl --output=REPORT.json");
 const [casesText,reviewsText,adjudicationsText]=await Promise.all([readFile(path.resolve(args.get("cases")),"utf8"),args.get("reviews")?readFile(path.resolve(args.get("reviews")),"utf8"):"",args.get("adjudications")?readFile(path.resolve(args.get("adjudications")),"utf8"):""]);
 const report=auditRuntime30HumanValidation({casesText,reviewsText,adjudicationsText});await writeFile(path.resolve(args.get("output")),JSON.stringify(report,null,2)+"\n",{flag:"wx",mode:0o600});process.stdout.write(JSON.stringify({cases:report.caseCount,reviewConsensus:report.reviewConsensusAwaitingExternalAuthentication,accreditedLanguages:0,speakerValidation:report.speakerValidation.status})+"\n");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(e=>{process.stderr.write(String(e?.message??e)+"\n");process.exitCode=1;});
