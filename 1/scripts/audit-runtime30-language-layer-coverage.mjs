#!/usr/bin/env node
/**
 * RUNTIME-30 registered language-layer coverage audit.
 *
 * This reports package registrations, manifest review posture, on-disk hashes,
 * narrowly scoped semantic resources, and unapproved draft candidates.
 * It does not promote drafts, infer language rules, or claim runtime quality.
 */
import {createHash} from "node:crypto";
import {readdir,readFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {RUNTIME30_BASE_LANGUAGES} from "./audit-runtime30-authorized-registry.mjs";

const AREA=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const BASE_PACKAGE_ROOT=path.join(AREA,"data","own-language-packs","packages");
const SEMANTIC_PACKAGE_ROOT=path.join(AREA,"data","own-language-packs","semantic-context","packages");
const DRAFT_ROOT=path.join(AREA,"data","own-language-packs","drafts");
const SPECIALIST_GAP_FAMILIES=Object.freeze(["morphology","syntax","semantic-relations","pragmatics"]);
const PACKAGE_KINDS=Object.freeze(["base-language","semantic-context","pragmatics"]);

function fail(message,code="RUNTIME30_LANGUAGE_LAYER_AUDIT_INVALID"){
  const error=new Error(message);error.code=code;throw error;
}
function isRecord(value){return value!==null&&typeof value==="object"&&!Array.isArray(value);}
function hasPending(value){return typeof value==="string"&&value.toLowerCase().includes("pending");}
function normalizedFamily(value){
  if(typeof value!=="string"||!value.trim())return "unclassified";
  const family=value.trim().toLowerCase();
  if(family==="morphology"||family.startsWith("morphology-"))return "morphology";
  if(family==="syntax"||family.startsWith("syntax-"))return "syntax";
  if(family==="semantic-context")return "semantic-context";
  if(family==="semantic-relations"||family==="lexical-semantics"||family==="lexical-semantic-relations")return "semantic-relations";
  if(family==="pragmatics"||family.startsWith("literary-pragmatics")||family.includes("speech-act"))return "pragmatics";
  return family;
}
function draftBaseLanguage(record,languages){
  const code=typeof record.languageCode==="string"?record.languageCode:null;
  if(code&&languages.includes(code))return code;
  const tag=typeof record.languageTag==="string"?record.languageTag:null;
  if(tag&&languages.includes(tag))return tag;
  if(tag){
    const base=tag.split("-",1)[0];
    if(languages.includes(base))return base;
  }
  return null;
}
function resourceSummary(resource,packageKind){
  const review=isRecord(resource.review)?resource.review:{};
  const reviewers=Array.isArray(review.reviewerReferences)?review.reviewerReferences:[];
  return Object.freeze({
    packageKind,
    resourceId:typeof resource.resourceId==="string"?resource.resourceId:"unknown",
    family:packageKind==="pragmatics"?"pragmatics":normalizedFamily(resource.family),
    scope:packageKind==="pragmatics"?"speech-act-only":null,
    relativePath:typeof resource.relativePath==="string"?resource.relativePath:null,
    reviewStatus:typeof review.status==="string"?review.status:"missing",
    reviewMode:typeof review.mode==="string"?review.mode:"unspecified",
    reviewerCount:reviewers.length,
    aiInternalApproved:review.status==="approved"&&review.mode==="ai-internal",
    humanReviewedApproved:review.status==="approved"&&review.mode!=="ai-internal"&&reviewers.length>0,
    integrityStatus:resource.integrityStatus??"not-checked",
    integrityError:resource.integrityError??null,
    entryCount:Number.isSafeInteger(resource.entryCount)?resource.entryCount:null
  });
}
export function createRuntime30LanguageLayerCoverage({
  languages=RUNTIME30_BASE_LANGUAGES,
  basePackages=[],
  semanticContextPackages=[],
  pragmaticsPackages=[],
  draftRows=[],
  draftFilesScanned=0,
  draftParseErrorCount=0
}={}){
  if(!Array.isArray(languages)||languages.length===0||new Set(languages).size!==languages.length||
     languages.some(language=>typeof language!=="string"||!language.trim())||
     !Array.isArray(basePackages)||!Array.isArray(semanticContextPackages)||!Array.isArray(pragmaticsPackages)||!Array.isArray(draftRows)||
     !Number.isSafeInteger(draftFilesScanned)||draftFilesScanned<0||
     !Number.isSafeInteger(draftParseErrorCount)||draftParseErrorCount<0){
    fail("Language-layer audit inputs are malformed.");
  }
  const baseMap=new Map();
  const semanticMap=new Map();
  const pragmaticsMap=new Map();
  for(const item of basePackages){
    if(!isRecord(item)||!isRecord(item.manifest)||typeof item.manifest.baseLanguage!=="string"||!Array.isArray(item.resources)){
      fail("Base language package audit input is malformed.");
    }
    if(baseMap.has(item.manifest.baseLanguage))fail("Duplicate base language package: "+item.manifest.baseLanguage);
    baseMap.set(item.manifest.baseLanguage,item);
  }
  for(const item of semanticContextPackages){
    if(!isRecord(item)||!isRecord(item.manifest)||typeof item.manifest.baseLanguage!=="string"||!Array.isArray(item.resources)){
      fail("Semantic-context package audit input is malformed.");
    }
    if(semanticMap.has(item.manifest.baseLanguage))fail("Duplicate semantic-context package: "+item.manifest.baseLanguage);
    semanticMap.set(item.manifest.baseLanguage,item);
  }
  for(const item of pragmaticsPackages){
    if(!isRecord(item)||!isRecord(item.manifest)||typeof item.manifest.baseLanguage!=="string"||!Array.isArray(item.resources)){
      fail("Pragmatics package audit input is malformed.");
    }
    if(pragmaticsMap.has(item.manifest.baseLanguage))fail("Duplicate pragmatics package: "+item.manifest.baseLanguage);
    pragmaticsMap.set(item.manifest.baseLanguage,item);
  }
  const draftByLanguage=new Map(languages.map(language=>[language,[]]));
  for(const row of draftRows){
    if(!isRecord(row))fail("Draft candidate row is malformed.");
    if(!languages.includes(row.languageBase))continue;
    draftByLanguage.get(row.languageBase).push(row);
  }
  const familyLanguageCoverage=new Map();
  const perLanguage=languages.map(language=>{
    const base=baseMap.get(language)??null;
    const semantic=semanticMap.get(language)??null;
    const pragmatics=pragmaticsMap.get(language)??null;
    const resources=[
      ...(base?.resources??[]).map(item=>resourceSummary(item,"base-language")),
      ...(semantic?.resources??[]).map(item=>resourceSummary(item,"semantic-context")),
      ...(pragmatics?.resources??[]).map(item=>resourceSummary(item,"pragmatics"))
    ];
    const families=[...new Set(resources.map(item=>item.family))].sort();
    for(const family of families){
      const set=familyLanguageCoverage.get(family)??new Set();
      set.add(language);familyLanguageCoverage.set(family,set);
    }
    const familyEvidence={};
    for(const resource of resources){
      const row=familyEvidence[resource.family]??{
        resourceCount:0,approvedCount:0,aiInternalApprovedCount:0,
        humanReviewedApprovedCount:0,pendingCount:0,integrityFailureCount:0,entryCount:0
      };
      row.resourceCount++;
      if(resource.reviewStatus==="approved")row.approvedCount++;
      if(resource.aiInternalApproved)row.aiInternalApprovedCount++;
      if(resource.humanReviewedApproved)row.humanReviewedApprovedCount++;
      if(resource.reviewStatus!=="approved")row.pendingCount++;
      if(resource.integrityStatus!=="verified")row.integrityFailureCount++;
      if(resource.entryCount!==null)row.entryCount+=resource.entryCount;
      familyEvidence[resource.family]=row;
    }
    const semanticResources=resources.filter(item=>item.family==="semantic-context");
    const semanticContextScope=semanticResources.length===0?"absent":
      semanticResources.every(item=>String(item.relativePath??"").includes("open-polysemy"))
        ?"single-open-polysemy-pattern-only":"registered-scope-not-classified";
    const drafts=draftByLanguage.get(language)??[];
    const draftFamilyCounts={};
    for(const draft of drafts){
      const family=normalizedFamily(draft.family);
      draftFamilyCounts[family]=(draftFamilyCounts[family]??0)+1;
    }
    const candidateDrafts=drafts.filter(item=>item.annotationStatus==="candidate"||item.annotationStatus==="draft");
    return Object.freeze({
      languageBase:language,
      basePackagePresent:base!==null,
      semanticContextPackagePresent:semantic!==null,
      pragmaticsPackagePresent:pragmatics!==null,
      registeredResourceCount:resources.length,
      registeredFamilies:Object.freeze(families),
      familyEvidence:Object.freeze(familyEvidence),
      resources:Object.freeze(resources),
      missingSpecialistFamilies:Object.freeze(SPECIALIST_GAP_FAMILIES.filter(family=>!families.includes(family))),
      semanticContextScope,
      semanticContextResourceCount:semanticResources.length,
      semanticContextEntryCount:semanticResources.reduce((sum,item)=>sum+(item.entryCount??0),0),
      aiInternalApprovedResourceCount:resources.filter(item=>item.aiInternalApproved).length,
      humanReviewedApprovedResourceCount:resources.filter(item=>item.humanReviewedApproved).length,
      pendingReviewResourceCount:resources.filter(item=>item.reviewStatus!=="approved").length,
      draftRowCount:drafts.length,
      draftCandidateRowCount:candidateDrafts.length,
      draftNativeSpeakerPendingCount:candidateDrafts.filter(item=>item.nativeSpeakerPending).length,
      draftRightsPendingCount:candidateDrafts.filter(item=>item.rightsPending).length,
      draftNotGoldCount:candidateDrafts.filter(item=>item.notGold).length,
      draftRegionalRowCount:candidateDrafts.filter(item=>item.isRegional).length,
      draftFamilyCounts:Object.freeze(draftFamilyCounts)
    });
  });
  const allResources=perLanguage.flatMap(row=>row.resources);
  const allDraftRows=draftRows.filter(row=>languages.includes(row.languageBase));
  const familyCoverage=Object.fromEntries([...familyLanguageCoverage.entries()].map(([family,set])=>[family,set.size]));
  const countDraftFamily=family=>allDraftRows.filter(row=>normalizedFamily(row.family)===family).length;
  const missingBaseLanguages=perLanguage.filter(row=>!row.basePackagePresent).map(row=>row.languageBase);
  const missingSemanticContextLanguages=perLanguage.filter(row=>!row.semanticContextPackagePresent).map(row=>row.languageBase);
  const missingPragmaticsLanguages=perLanguage.filter(row=>!row.pragmaticsPackagePresent).map(row=>row.languageBase);
  const assetIntegrityFailureCount=allResources.filter(item=>item.integrityStatus!=="verified").length;
  const semanticContextSinglePhenomenonLanguages=perLanguage.filter(row=>row.semanticContextScope==="single-open-polysemy-pattern-only").map(row=>row.languageBase);
  const integrityStatus=missingBaseLanguages.length===0&&missingSemanticContextLanguages.length===0&&missingPragmaticsLanguages.length===0&&assetIntegrityFailureCount===0&&draftParseErrorCount===0
    ?"valid":"invalid";
  const specialistResourceCoverage=Object.fromEntries(SPECIALIST_GAP_FAMILIES.map(family=>[
    family,perLanguage.filter(row=>row.resources.some(resource=>
      resource.family===family&&resource.integrityStatus==="verified"&&resource.reviewStatus==="approved"
    )).length
  ]));
  const humanReviewedSpecialistResourceCoverage=Object.fromEntries(SPECIALIST_GAP_FAMILIES.map(family=>[
    family,perLanguage.filter(row=>row.resources.some(resource=>
      resource.family===family&&resource.integrityStatus==="verified"&&resource.humanReviewedApproved
    )).length
  ]));
  const languagesMissingSpecialistResources=Object.fromEntries(SPECIALIST_GAP_FAMILIES.map(family=>[
    family,perLanguage.filter(row=>!row.resources.some(resource=>
      resource.family===family&&resource.integrityStatus==="verified"&&resource.reviewStatus==="approved"
    )).map(row=>row.languageBase)
  ]));
  const specialistResourceCoverageComplete=SPECIALIST_GAP_FAMILIES.every(family=>
    specialistResourceCoverage[family]===languages.length
  );
  const report={
    schema:"runtime30-registered-language-layer-coverage/1.2.0",
    status:integrityStatus!=="valid"?"invalid":specialistResourceCoverageComplete?"complete":"incomplete",
    integrityStatus,
    specialistResourceCoverage,
    humanReviewedSpecialistResourceCoverage,
    languagesMissingSpecialistResources,
    specialistResourceCoverageComplete,
    runtimeCapabilityStatus:"not-evaluated-by-package-registry-audit",
    languageCount:languages.length,
    basePackageCount:perLanguage.filter(row=>row.basePackagePresent).length,
    semanticContextPackageCount:perLanguage.filter(row=>row.semanticContextPackagePresent).length,
    pragmaticsPackageCount:perLanguage.filter(row=>row.pragmaticsPackagePresent).length,
    registeredResourceCount:allResources.length,
    assetIntegrityFailureCount,
    draftFilesScanned,
    draftParseErrorCount,
    aiInternalApprovedResourceCount:allResources.filter(item=>item.aiInternalApproved).length,
    humanReviewedApprovedResourceCount:allResources.filter(item=>item.humanReviewedApproved).length,
    pendingReviewResourceCount:allResources.filter(item=>item.reviewStatus!=="approved").length,
    familyCoverage,
    languagesMissingMorphology:perLanguage.filter(row=>row.missingSpecialistFamilies.includes("morphology")).map(row=>row.languageBase),
    languagesMissingSyntax:perLanguage.filter(row=>row.missingSpecialistFamilies.includes("syntax")).map(row=>row.languageBase),
    languagesMissingSemanticRelations:perLanguage.filter(row=>row.missingSpecialistFamilies.includes("semantic-relations")).map(row=>row.languageBase),
    languagesMissingPragmatics:perLanguage.filter(row=>row.missingSpecialistFamilies.includes("pragmatics")).map(row=>row.languageBase),
    semanticContextSinglePhenomenonLanguages,
    draftRows:allDraftRows.length,
    draftCandidateRows:allDraftRows.filter(row=>row.annotationStatus==="candidate"||row.annotationStatus==="draft").length,
    draftNativeSpeakerPendingRows:allDraftRows.filter(row=>(row.annotationStatus==="candidate"||row.annotationStatus==="draft")&&row.nativeSpeakerPending).length,
    draftRightsPendingRows:allDraftRows.filter(row=>(row.annotationStatus==="candidate"||row.annotationStatus==="draft")&&row.rightsPending).length,
    draftNotGoldRows:allDraftRows.filter(row=>(row.annotationStatus==="candidate"||row.annotationStatus==="draft")&&row.notGold).length,
    draftRowsByFamily:Object.freeze({
      morphology:countDraftFamily("morphology"),
      syntax:countDraftFamily("syntax"),
      semantics:countDraftFamily("semantic-relations"),
      pragmatics:countDraftFamily("pragmatics")
    }),
    missingBaseLanguages:Object.freeze(missingBaseLanguages),
    missingSemanticContextLanguages:Object.freeze(missingSemanticContextLanguages),
    missingPragmaticsLanguages:Object.freeze(missingPragmaticsLanguages),
    thresholdsAreDiagnosticOnly:true,
    draftsPromoted:false,
    perLanguage:Object.freeze(perLanguage)
  };
  return Object.freeze({...report});
}
async function listJsonlFiles(directory){
  let entries;
  try{entries=await readdir(directory,{withFileTypes:true});}
  catch(error){if(error?.code==="ENOENT")return [];throw error;}
  const result=[];
  for(const entry of entries){
    const fullPath=path.join(directory,entry.name);
    if(entry.isDirectory())result.push(...await listJsonlFiles(fullPath));
    else if(entry.isFile()&&entry.name.endsWith(".jsonl"))result.push(fullPath);
  }
  return result.sort();
}
async function inspectPackage(packageRoot,language,packageKind){
  if(!PACKAGE_KINDS.includes(packageKind))fail("Unsupported language package kind: "+packageKind,"RUNTIME30_LANGUAGE_PACKAGE_INVALID");
  const manifestPath=path.join(packageRoot,language,"manifest.json");
  const manifest=JSON.parse(await readFile(manifestPath,"utf8"));
  if(manifest.baseLanguage!==language||!Array.isArray(manifest.resources)){
    fail(packageKind+" manifest language/resources mismatch for "+language,"RUNTIME30_LANGUAGE_PACKAGE_INVALID");
  }
  const resources=[];
  for(const source of manifest.resources){
    let integrityStatus="verified",integrityError=null,entryCount=null;
    if(typeof source.relativePath!=="string"||path.isAbsolute(source.relativePath)||
       source.relativePath.split(/[\\/]/u).includes("..")){
      integrityStatus="invalid-path";integrityError="invalid-relative-path";
    }else{
      try{
        const bytes=await readFile(path.join(packageRoot,language,source.relativePath));
        const digest=createHash("sha256").update(bytes).digest("hex");
        if(!Number.isSafeInteger(source.byteLength)||bytes.length!==source.byteLength){
          integrityStatus="byte-length-mismatch";integrityError="manifest-byte-length-mismatch";
        }else if(typeof source.sha256!=="string"||digest!==source.sha256){
          integrityStatus="sha256-mismatch";integrityError="manifest-sha256-mismatch";
        }
        if(source.format==="jsonl"){
          const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
          const lines=text.split(/\r?\n/u).filter(line=>line.trim().length>0);
          entryCount=lines.length;
          for(const line of lines)JSON.parse(line);
        }
      }catch(error){
        integrityStatus=error?.code==="ENOENT"?"missing-resource":"invalid-resource";
        integrityError=error?.code??"resource-read-or-parse-failed";
      }
    }
    resources.push({...source,integrityStatus,integrityError,entryCount});
  }
  return {manifest,resources,packageKind};
}
async function scanDraftCandidates(directory,languages){
  const files=await listJsonlFiles(directory);
  const rows=[];
  let parseErrorCount=0;
  for(const file of files){
    const content=await readFile(file,"utf8");
    const lines=content.split(/\r?\n/u);
    for(let lineNumber=0;lineNumber<lines.length;lineNumber++){
      if(!lines[lineNumber].trim())continue;
      let record;
      try{record=JSON.parse(lines[lineNumber]);}
      catch{parseErrorCount++;continue;}
      const code=typeof record.languageCode==="string"?record.languageCode:null;
      const tag=typeof record.languageTag==="string"?record.languageTag:null;
      const prefix=tag?tag.split("-",1)[0]:null;
      const languageBase=code&&languages.includes(code)?code:
        tag&&languages.includes(tag)?tag:
        prefix&&languages.includes(prefix)?prefix:null;
      if(!languageBase)continue;
      const review=isRecord(record.review)?record.review:{};
      rows.push(Object.freeze({
        languageBase,
        languageTag:tag??languageBase,
        isRegional:(tag??languageBase)!==languageBase,
        family:record.family??"unclassified",
        annotationStatus:record.annotationStatus??"unspecified",
        nativeSpeakerPending:hasPending(review.nativeSpeakerStatus),
        rightsPending:hasPending(review.rightsStatus),
        notGold:review.goldStatus==="not-gold"||review.empiricalCorpusStatus==="not-empirical-corpus",
        packageIntegration:record.packageIntegration===true,
        sourceFile:path.relative(directory,file)
      }));
    }
  }
  return {rows,filesScanned:files.length,parseErrorCount};
}
export async function auditRuntime30LanguageLayerCoverage({root=AREA,languages=RUNTIME30_BASE_LANGUAGES}={}){
  if(typeof root!=="string"||!Array.isArray(languages))fail("Audit root/languages are invalid.");
  const dataRoot=path.join(root,"data","own-language-packs");
  const baseRoot=path.join(dataRoot,"packages");
  const semanticRoot=path.join(dataRoot,"semantic-context","packages");
  const pragmaticsRoot=path.join(dataRoot,"pragmatics","packages");
  const basePackages=await Promise.all(languages.map(language=>inspectPackage(baseRoot,language,"base-language")));
  const semanticContextPackages=await Promise.all(languages.map(language=>inspectPackage(semanticRoot,language,"semantic-context")));
  const pragmaticsPackages=await Promise.all(languages.map(language=>inspectPackage(pragmaticsRoot,language,"pragmatics")));
  const drafts=await scanDraftCandidates(path.join(dataRoot,"drafts"),languages);
  return createRuntime30LanguageLayerCoverage({
    languages,basePackages,semanticContextPackages,pragmaticsPackages,draftRows:drafts.rows,
    draftFilesScanned:drafts.filesScanned,draftParseErrorCount:drafts.parseErrorCount
  });
}
async function main(){
  const report=await auditRuntime30LanguageLayerCoverage();
  process.stdout.write(JSON.stringify(report,null,2)+"\n");
  if(report.integrityStatus!=="valid")process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  main().catch(error=>{
    process.stderr.write(String(error?.code??"RUNTIME30_LANGUAGE_LAYER_AUDIT_FAILED")+": "+String(error?.message??error)+"\n");
    process.exitCode=1;
  });
}
