#!/usr/bin/env node
/**
 * Loads only exact-locale project-owned lexicons whose package bytes, SHA-256,
 * resource review and row-level review attestations pass the runtime loader.
 * Pending resources are reported but never partially promoted.
 */
import {lstat,readFile,realpath} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {LANGUAGE_CATALOG} from "../dist/language-catalog.js";
import {loadApprovedLanguageLexiconFromPackage} from "../dist/language-approved-lexicon-package.js";

const AREA=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const DATA_ROOT=path.join(AREA,"data","own-language-packs");

function isInside(root,candidate){
 const relative=path.relative(root,candidate);
 return relative!==""&&relative!==".."&&!relative.startsWith(".."+path.sep)&&!path.isAbsolute(relative);
}
function safeResolve(root,relativePath){
 if(typeof relativePath!=="string"||relativePath.length===0||relativePath.startsWith("/")||
    relativePath.includes("\\")||relativePath.includes(":"))throw new Error("Invalid package-relative path.");
 const resolved=path.resolve(root,relativePath);
 if(!isInside(root,resolved))throw new Error("Package path escapes its authorized directory.");
 return resolved;
}
async function readRegularFile(root,relativePath){
 const absolute=safeResolve(root,relativePath);
 const stat=await lstat(absolute);
 if(!stat.isFile()||stat.isSymbolicLink())throw new Error("Package asset is not a regular file: "+relativePath);
 const actual=await realpath(absolute);
 if(!isInside(root,actual))throw new Error("Package asset resolves outside its authorized directory: "+relativePath);
 return readFile(absolute);
}
function decodeJson(bytes,label){
 try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}
 catch{throw new Error("Invalid UTF-8 JSON in "+label);}
}

export async function loadRuntime30OwnApprovedLexiconPackages(){
 const registry=decodeJson(await readRegularFile(DATA_ROOT,"registry.json"),"own language pack registry");
 if(registry?.schemaVersion!=="1.0.0"||registry?.registryId!=="OWN-LANGUAGE-PACKS-30"||
    registry?.requiredLanguageCount!==30||!Array.isArray(registry.packages)||registry.packages.length!==30){
  throw new Error("The own-language package registry must declare exactly the 30 Runtime-30 languages.");
 }
 const manifestByLanguage=new Map();
 for(const item of registry.packages){
  if(!item||typeof item.baseLanguage!=="string"||typeof item.manifestPath!=="string"||
     manifestByLanguage.has(item.baseLanguage))throw new Error("Duplicate or malformed own-language package registry entry.");
  manifestByLanguage.set(item.baseLanguage,item.manifestPath);
 }
 const expectedTags=LANGUAGE_CATALOG.map(language=>language.tag).sort();
 if([...manifestByLanguage.keys()].sort().join("|")!==expectedTags.join("|")){
  throw new Error("Own-language package registry does not exactly match the Runtime-30 language catalog.");
 }
 const entriesByLanguage=new Map();
 const perLanguage=[];
 for(const language of LANGUAGE_CATALOG){
  const manifestPath=safeResolve(DATA_ROOT,manifestByLanguage.get(language.tag));
  const manifestStat=await lstat(manifestPath);
  if(!manifestStat.isFile()||manifestStat.isSymbolicLink())throw new Error("Language package manifest is not a regular file: "+language.tag);
  const manifestRealPath=await realpath(manifestPath);
  if(!isInside(DATA_ROOT,manifestRealPath))throw new Error("Language package manifest escapes the own-data directory: "+language.tag);
  const manifest=decodeJson(await readFile(manifestPath),"manifest "+language.tag);
  if(manifest.baseLanguage!==language.tag||!Array.isArray(manifest.targetVariantTags)||
     !manifest.targetVariantTags.includes(language.tag)||!Array.isArray(manifest.resources)){
   throw new Error("Language package manifest does not declare its exact base language: "+language.tag);
  }
  const exactResources=manifest.resources.filter(resource=>
   resource?.family==="lexicon"&&Array.isArray(resource.variantTags)&&resource.variantTags.includes(language.tag)
  );
  if(exactResources.length===0){
   perLanguage.push(Object.freeze({languageTag:language.tag,status:"unavailable",reviewMode:null,entryCount:0,resources:Object.freeze([])}));
   continue;
  }
  const rejected=exactResources.find(resource=>resource.review?.status==="rejected");
  if(rejected)throw new Error("A rejected lexicon resource is declared for "+language.tag+": "+rejected.resourceId);
  const pending=exactResources.filter(resource=>resource.review?.status!=="approved");
  if(pending.length>0){
   perLanguage.push(Object.freeze({
    languageTag:language.tag,status:"pending",reviewMode:null,entryCount:0,
    pendingResourceIds:Object.freeze(pending.map(resource=>resource.resourceId).sort()),
    resources:Object.freeze([])
   }));
   continue;
  }
  const assets=[];
  for(const resource of exactResources){
   if(resource.format!=="jsonl"||typeof resource.relativePath!=="string"||
      typeof resource.resourceId!=="string")throw new Error("Approved exact-locale lexicon resource has an unsupported format or identity: "+language.tag);
   const bytes=await readRegularFile(path.dirname(manifestPath),resource.relativePath);
   assets.push({resourceId:resource.resourceId,bytes});
  }
  const loaded=await loadApprovedLanguageLexiconFromPackage({manifest,languageTag:language.tag,assets});
  if(loaded.status!=="loaded"){
   throw new Error("An approved exact-locale lexicon failed runtime verification for "+language.tag+": "+
    loaded.status+"/"+loaded.error?.code);
  }
  if(loaded.entries.some(entry=>entry.languageTag!==language.tag||entry.variantTag!==language.tag)){
   throw new Error("Exact-locale lexicon loader returned a sibling locale for "+language.tag);
  }
  entriesByLanguage.set(language.tag,loaded.entries);
  perLanguage.push(Object.freeze({
   languageTag:language.tag,status:"loaded",packageId:loaded.packageId,
   reviewMode:loaded.reviewMode,entryCount:loaded.entryCount,
   resources:Object.freeze(loaded.resourceIntegrity.map(resource=>Object.freeze({
    resourceId:resource.resourceId,sha256:resource.actualSha256,actualSha256:resource.actualSha256,
    byteLength:resource.actualByteLength,actualByteLength:resource.actualByteLength
   })))
  }));
 }
 const loadedRows=perLanguage.filter(item=>item.status==="loaded");
 const pendingRows=perLanguage.filter(item=>item.status==="pending");
 const unavailableRows=perLanguage.filter(item=>item.status==="unavailable");
 const reviewModeCounts=Object.freeze({
  "ai-internal":loadedRows.filter(item=>item.reviewMode==="ai-internal").length,
  "human-double":loadedRows.filter(item=>item.reviewMode==="human-double").length
 });
 const coverage=Object.freeze({
  cataloguedLanguageCount:30,
  loadedLanguageCount:loadedRows.length,
  loadedLanguages:Object.freeze(loadedRows.map(item=>item.languageTag).sort()),
  loadedEntryCount:loadedRows.reduce((sum,item)=>sum+item.entryCount,0),
  aiInternalLanguageCount:reviewModeCounts["ai-internal"],
  humanDoubleLanguageCount:reviewModeCounts["human-double"],
  pendingLanguages:Object.freeze(pendingRows.map(item=>item.languageTag).sort()),
  unavailableLanguages:Object.freeze(unavailableRows.map(item=>item.languageTag).sort()),
  reviewModeCounts,
  perLanguage:Object.freeze(perLanguage)
 });
 return Object.freeze({coverage,entriesByLanguage});
}
