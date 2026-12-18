#!/usr/bin/env node
import {createHash} from "node:crypto";
import {execFile as execCb} from "node:child_process";
import {chmod,mkdtemp,readFile,readdir,rm,writeFile} from "node:fs/promises";
import path from "node:path";
import {tmpdir} from "node:os";
import {promisify} from "node:util";
import {fileURLToPath,pathToFileURL} from "node:url";
import {LANGUAGE_CATALOG,processLanguageDocument} from "../dist/index.js";
import {assertApprovedTestValidationSource,EXTERNAL_CORPUS_POLICY_ID} from "./external-corpus-policy.mjs";
import {resolveRuntime30ContentDispositionFilename} from "./runtime30-content-disposition-filename.mjs";
import {acquireRuntime30MaCoCuParallelCorpus,verifyRuntime30MaCoCuRightsProof,RUNTIME30_MACOCU_PARSER_POLICY_ID,resolveRuntime30MaCoCuQuarantineLimit} from "./runtime30-macocu-ingest.mjs";
import {auditRuntime30AuthorizedRegistry,RUNTIME30_AUTHORIZED_REGISTRY_ID,RUNTIME30_AUTHORIZED_REGISTRY_PURPOSE,RUNTIME30_AUTHORIZED_SOURCE_COUNT} from "./audit-runtime30-authorized-registry.mjs";
import {RUNTIME30_THAI_OLDBOOKS_SOURCE,RUNTIME30_THAI_OLDBOOK_SOURCE_SCOPE,RUNTIME30_THAI_OLDBOOK_TITLES} from "./runtime30-thai-oldbooks-manifest.mjs";

const execFile=promisify(execCb);
export const RUNTIME30_OCR_COMMAND_TIMEOUT_MS=900_000;
const RABI_CHAYA_REPOSITORY="protibimbo/RabiChaya";
const RABI_CHAYA_COMMIT="b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad";
const RABI_CHAYA_PARQUET_PATH="data/train-00000-of-00001.parquet";
const RABI_CHAYA_PARQUET_SHA256="edbc5c8742db043bc760d77952c31a938b72fd8b45aaa1aa5b3ccf453984855e";
const RABI_CHAYA_XET_HASH="3114b1e3ca095e74930f4405a16c6a2285748651c521deb70d2d127721cc4d6f";
const RABI_CHAYA_README_URL="https://huggingface.co/datasets/protibimbo/RabiChaya/raw/"+RABI_CHAYA_COMMIT+"/README.md";
const RABI_CHAYA_PARQUET_URL="https://huggingface.co/datasets/protibimbo/RabiChaya/resolve/"+RABI_CHAYA_COMMIT+"/"+RABI_CHAYA_PARQUET_PATH;
const DRACOR_REPOSITORY="dracor-org/rodracor";
const DRACOR_COMMIT="973767c79485fc66d27c13cb0b87b798c6481dfc";
const DRACOR_PATH="tei/negruzzi-carlanii.xml";
const DRACOR_BLOB_SHA1="a7634f1fbc02787fbf8d8448f16e6ef83a867c0c";
const DRACOR_BLOB_BYTES=57124;
const DRACOR_LICENSE_BLOB_SHA1="0e259d42c996742e9e3cba14c677129b2c1b6311";
const DRACOR_LICENSE_BLOB_BYTES=7048;
const DRACOR_RAW_URL="https://raw.githubusercontent.com/dracor-org/rodracor/973767c79485fc66d27c13cb0b87b798c6481dfc/tei/negruzzi-carlanii.xml";
const DRACOR_LICENSE_RAW_URL="https://raw.githubusercontent.com/dracor-org/rodracor/973767c79485fc66d27c13cb0b87b798c6481dfc/LICENSE";
const DRACOR_MIN_CODE_POINTS=4000;
const RABI_CHAYA_DEFAULT_SIGNAL=Object.freeze({});
const rabiChayaRowsCache=new WeakMap();
const THAI_OLDBOOK_DEFAULT_SIGNAL=Object.freeze({});
const thaiOldBooksRowsCache=new WeakMap();
const verifiedThaiOldBooksRowMaps=new WeakSet();

/** FIFO serialization for requests to public corpus hosts. */
export function createRuntime30SerialQueue(){
 let tail=Promise.resolve();
 return async function run(task){
  if(typeof task!=="function")throw new TypeError("Serial queue task must be a function.");
  const previous=tail;
  let release;
  tail=new Promise(resolve=>{release=resolve;});
  await previous;
  try{return await task();}
  finally{release();}
 };
}
/**
 * Serialize work per upstream host, not globally. Distinct approved mirrors can
 * progress in parallel while each host still receives at most one acquisition
 * operation at a time.
 */
export function createRuntime30KeyedSerialQueue(){
 const queues=new Map();
 return async function run(key,task){
  if(typeof key!=="string"||key.trim().length===0)throw new TypeError("Keyed serial queue requires a non-empty host key.");
  if(typeof task!=="function")throw new TypeError("Keyed serial queue task must be a function.");
  let queue=queues.get(key);
  if(!queue){queue=createRuntime30SerialQueue();queues.set(key,queue);}
  return queue(task);
 };
}
const gutenbergMirrorRequestQueue=createRuntime30KeyedSerialQueue();
const brazilianRightsProofCache=new WeakMap();
const indonesianRightsProofCache=new WeakMap();
const DEFAULT_INDONESIAN_LAW_EXTRACTOR_CACHE_KEY=Object.freeze({});
const DEFAULT_INDONESIAN_LAW_SIGNAL_CACHE_KEY=Object.freeze({});
const BRAZILIAN_COPYRIGHT_STATUTE_PRIMARY_URL="https://www.planalto.gov.br/ccivil_03/leis/l9610.htm";
const BRAZILIAN_COPYRIGHT_STATUTE_FALLBACK_URL="https://www2.camara.leg.br/legin/fed/lei/1998/lei-9610-19-fevereiro-1998-365399-publicacaooriginal-1-pl.html";
const BRAZILIAN_COPYRIGHT_STATUTE_ANTT_URL="https://anttlegis.antt.gov.br/action/ActionDatalegis.php?acao=abrirTextoAto&cod_menu=7145&cod_modulo=420&nomeTitulo=codigos&numeroAto=00009610&orgao=NI&seqAto=000&tipo=LEI&valorAno=1998";
const INDONESIAN_COPYRIGHT_STATUTE_BPK_URL="https://peraturan.bpk.go.id/Download/28018/UU%20Nomor%2028%20Tahun%202014.pdf";
function isRetryableIndonesianLawProofFailure(error){
 const code=String(error?.code??"");
 return code==="SOURCE_NETWORK_RETRIES_EXHAUSTED"||
  /^SOURCE_HTTP_(?:401|403|404|408|410|425|429|5[0-9]{2})$/u.test(code);
}
/** Verify that the cited statute actually covers literary works for 70 years after an author's death. */
export function verifyRuntime30IndonesianCopyrightLawText(value,{officialIndonesianPdf=false}={}){
 const law=htmlText(value).normalize("NFKC");
 if(officialIndonesianPdf){
  return /undang.?undang\s+republik\s+indonesia\s+nomor\s+28\s+tahun\s+2014/iu.test(law)&&
   /pasal\s*58\b/iu.test(law)&&/\bbuku\b/iu.test(law)&&
   /hasil\s+karya\s+tulis/iu.test(law)&&
   /70\s*\(\s*tujuh\s+puluh\s*\)\s*tahun/iu.test(law)&&
   /meninggal\s+dunia/iu.test(law);
 }
 return /(?:article|pasal)\s*58\b/iu.test(law)&&
  /\bbooks?\b/iu.test(law)&&/written\s+works/iu.test(law)&&
  /\b70\b/iu.test(law)&&/(?:death|meninggal)/iu.test(law);
}
/**
 * WIPO Lex is the primary law citation. If it is unavailable at the transport
 * layer, retrieve the same statute from the official Indonesian BPK legal
 * repository and verify the act, Article 58, covered work class and term.
 * A bad/contradictory primary response is never hidden by the fallback.
 */
async function fetchRuntime30IndonesianLawProofUncached(source,deps={}){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="commons-public-domain-scan"||
    source?.lawProofUrl!=="https://www.wipo.int/wipolex/en/legislation/details/15600"){
  fail("Indonesian law fallback requires the exact owner-approved source record.","SOURCE_NOT_ALLOWLISTED");
 }
 let primaryFailureReason=null;
 try{
  const law=await getText(source.lawProofUrl,"Indonesian copyright law",2*1024*1024,{
   ...deps,maxAttempts:deps.lawProofMaxAttempts??2,requestTimeoutMs:deps.lawProofTimeoutMs??15000
  });
  if(!verifyRuntime30IndonesianCopyrightLawText(law.text)){
   fail("WIPO Lex response does not verify Indonesian Copyright Act Article 58 and its author-death term.","SOURCE_LICENSE_UNVERIFIED");
  }
  deps.onProgress?.(Object.freeze({event:"indonesian-copyright-proof-verified",provider:"wipo-lex",article:58}));
  return {...law,sourceUrl:source.lawProofUrl,proofProvider:"wipo-lex",proofFallbackReason:null};
 }catch(error){
  if(error?.code==="SOURCE_ACQUISITION_ABORTED"||deps.signal?.aborted)throw error;
  if(!isRetryableIndonesianLawProofFailure(error))throw error;
  primaryFailureReason=String(error?.code??"SOURCE_NETWORK_RETRIES_EXHAUSTED");
  deps.onProgress?.(Object.freeze({event:"indonesian-copyright-proof-primary-failed",
   provider:"wipo-lex",errorCode:primaryFailureReason,fallbackProvider:"indonesia-bpk-official-pdf"}));
 }
 const pdf=await getBytes(INDONESIAN_COPYRIGHT_STATUTE_BPK_URL,"Indonesian official Copyright Act No. 28/2014 PDF",8*1024*1024,{
  ...deps,maxAttempts:deps.lawFallbackMaxAttempts??3,requestTimeoutMs:deps.lawFallbackTimeoutMs??30000
 });
 if(new TextDecoder().decode(pdf.slice(0,5))!=="%PDF-"){
  fail("Indonesian BPK legal fallback is not a PDF.","SOURCE_LAW_PROOF_INVALID");
 }
 const directory=await mkdtemp(path.join(tmpdir(),"runtime30-id-law-"));
 let text;
 try{
  await chmod(directory,0o700);
  const pdfPath=path.join(directory,"copyright-law.pdf");
  await writeFile(pdfPath,pdf,{flag:"wx",mode:0o600});
  let extraction;
  try{
   extraction=deps.pdfToTextImpl
    ? await deps.pdfToTextImpl(pdfPath)
    : await runRuntime30OcrCommand("pdftotext",[pdfPath,"-"],{encoding:"utf8",maxBuffer:4_000_000});
  }catch(error){
   if(error?.code==="SOURCE_ACQUISITION_ABORTED"||deps.signal?.aborted)throw error;
   fail("Unable to extract text from the official Indonesian BPK statute PDF.","SOURCE_LAW_PROOF_EXTRACTION_FAILED");
  }
  text=typeof extraction==="string"?extraction:String(extraction?.stdout??"");
 }finally{
  await rm(directory,{recursive:true,force:true});
 }
 if(!verifyRuntime30IndonesianCopyrightLawText(text,{officialIndonesianPdf:true})){
  fail("Official Indonesian BPK PDF does not prove Act No. 28/2014 Article 58 for books and other written works.","SOURCE_LICENSE_UNVERIFIED");
 }
 deps.onProgress?.(Object.freeze({event:"indonesian-copyright-proof-fallback-verified",
  provider:"indonesia-bpk-official-pdf",article:58,primaryFailureReason,
  proofUrl:INDONESIAN_COPYRIGHT_STATUTE_BPK_URL}));
 return {bytes:new Uint8Array(pdf),text,sourceUrl:INDONESIAN_COPYRIGHT_STATUTE_BPK_URL,
  proofProvider:"indonesia-bpk-official-pdf",proofFallbackReason:primaryFailureReason};
}

/**
 * Share the exact verified Indonesian Article 58 proof across the four
 * Commons scans in one acquisition process. The cache is scoped to the HTTP
 * client, PDF extractor and abort signal; rejected promises are evicted.
 * Per-work author, origin-rights and PDF pin checks still run independently.
 */
export async function fetchRuntime30IndonesianLawProof(source,deps={}){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="commons-public-domain-scan"||
    source?.lawProofUrl!=="https://www.wipo.int/wipolex/en/legislation/details/15600"){
  fail("Indonesian law fallback requires the exact owner-approved source record.","SOURCE_NOT_ALLOWLISTED");
 }
 if(deps.signal?.aborted){
  throw Object.assign(new Error("Indonesian copyright proof acquisition was cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"});
 }
 const fetchImpl=deps.fetchImpl??fetch;
 if(typeof fetchImpl!=="function")return fetchRuntime30IndonesianLawProofUncached(source,deps);
 let byExtractor=indonesianRightsProofCache.get(fetchImpl);
 if(!byExtractor){
  byExtractor=new Map();
  indonesianRightsProofCache.set(fetchImpl,byExtractor);
 }
 const extractorKey=deps.pdfToTextImpl??DEFAULT_INDONESIAN_LAW_EXTRACTOR_CACHE_KEY;
 let bySignal=byExtractor.get(extractorKey);
 if(!bySignal){
  bySignal=new Map();
  byExtractor.set(extractorKey,bySignal);
 }
 const signalKey=deps.signal??DEFAULT_INDONESIAN_LAW_SIGNAL_CACHE_KEY;
 let byUrl=bySignal.get(signalKey);
 if(!byUrl){
  byUrl=new Map();
  bySignal.set(signalKey,byUrl);
 }
 const proofUrl=source.lawProofUrl;
 let promise=byUrl.get(proofUrl);
 const reused=Boolean(promise);
 if(!promise){
  promise=fetchRuntime30IndonesianLawProofUncached(source,deps);
  byUrl.set(proofUrl,promise);
  void promise.catch(()=>{
   if(byUrl.get(proofUrl)===promise)byUrl.delete(proofUrl);
  });
 }
 const result=await promise;
 if(reused){
  try{
   deps.onProgress?.(Object.freeze({
    event:"indonesian-copyright-proof-cache-reused",
    provider:result.proofProvider,
    article:58,
    proofUrl
   }));
  }catch{/* Progress observers cannot change proof verification. */}
 }
 return result;
}

function isBrazilianCopyrightStatuteProof(text){
 const statute=htmlText(text);
 return /lei\s+n(?:º|&ordm;|o|°|\.)?\s*9[.,]610/iu.test(statute)&&
  /Art\.\s*41\b/iu.test(statute)&&/Art\.\s*42\b/iu.test(statute)&&
  /setenta\s+anos/iu.test(statute)&&/falecimento/iu.test(statute)&&
  /co[-\s]?autoria/iu.test(statute)&&/último dos co[-\s]?autores sobreviventes/iu.test(statute);
}
function isRetryableBrazilianRightsProofFailure(error){
 const code=String(error?.code??"");
 return code==="SOURCE_NETWORK_RETRIES_EXHAUSTED"||
  /^SOURCE_HTTP_(?:401|403|404|408|410|425|429|5[0-9]{2})$/u.test(code);
}
/** Use an alternate official publisher only for transport failures; verify the full Article 41/42 rules. */
export async function fetchRuntime30BrazilianRightsProof(source,deps={}){
 assertApprovedTestValidationSource(source);
 if(source?.additionalRightsEvidence?.proofUrl!==BRAZILIAN_COPYRIGHT_STATUTE_PRIMARY_URL)
  fail("Brazilian territorial rights proof is not the exact owner-pinned Lei 9.610/1998 source.","SOURCE_LICENSE_UNVERIFIED");
 const candidates=[
  {provider:"planalto",url:BRAZILIAN_COPYRIGHT_STATUTE_PRIMARY_URL},
  {provider:"camara",url:BRAZILIAN_COPYRIGHT_STATUTE_FALLBACK_URL},
  // ANTT's official legal database publishes the full Lei 9.610/1998 text.
  {provider:"antt",url:BRAZILIAN_COPYRIGHT_STATUTE_ANTT_URL}
 ];
 let primaryFailureReason=null;
 for(let index=0;index<candidates.length;index++){
  const candidate=candidates[index];
  try{
   const law=await getText(candidate.url,"Brazilian copyright statute",2*1024*1024,{
    ...deps,maxAttempts:2,requestTimeoutMs:15000
   });
   if(!isBrazilianCopyrightStatuteProof(law.text))
    fail("Retrieved Brazilian legal proof does not contain verified Lei 9.610/1998 Articles 41 and 42 wording.","SOURCE_LICENSE_UNVERIFIED");
   deps.onProgress?.(Object.freeze({
    event:index===0?"brazilian-copyright-proof-verified":"brazilian-copyright-proof-fallback-used",
    provider:candidate.provider,primaryProvider:"planalto",primaryFailureReason,
    verifiedArticle:source.additionalRightsEvidence.article,verifiedArticles:[41,42],law:"Lei 9.610/1998"
   }));
   return {...law,sourceUrl:candidate.url,proofProvider:candidate.provider,
    proofFallbackReason:index===0?null:primaryFailureReason};
  }catch(error){
   if(error?.code==="SOURCE_ACQUISITION_ABORTED"||deps.signal?.aborted)throw error;
   if(index===candidates.length-1||!isRetryableBrazilianRightsProofFailure(error))throw error;
   const failureReason=String(error?.code??"SOURCE_NETWORK_RETRIES_EXHAUSTED");
   if(index===0)primaryFailureReason=failureReason;
   deps.onProgress?.(Object.freeze({
    event:index===0?"brazilian-copyright-proof-primary-failed":"brazilian-copyright-proof-fallback-failed",
    provider:candidate.provider,errorCode:failureReason,
    fallbackProvider:candidates[index+1].provider
   }));
  }
 }
 fail("No registered official Brazilian legal source could validate Lei 9.610/1998 Articles 41 and 42.","SOURCE_LICENSE_UNVERIFIED");
}
/**
 * Validate territorial protection against the exact pinned authorship category.
 * Article 41 applies to individual authors; Article 42 applies only to an
 * explicitly registered indivisible co-authored work and uses the latest
 * co-author death. The official full statute must prove both clauses.
 */
export function validateRuntime30BrazilianGutenbergRights(source,lawText){
 assertApprovedTestValidationSource(source);
 const evidence=source?.additionalRightsEvidence;
 const indivisible=source?.authorshipType==="coauthored-indivisible";
 const authorDeathYears=Array.isArray(source?.authorDeathYears)?source.authorDeathYears:[];
 const additionalRightsHolders=Array.isArray(source?.additionalRightsHolders)?source.additionalRightsHolders:[];
 const validCoauthors=authorDeathYears.length>=2&&authorDeathYears.every(item=>
  item&&typeof item.author==="string"&&item.author.trim().length>0&&
  Number.isInteger(item.deathYear)&&item.deathYear>=1&&item.deathYear<=9999);
 if(indivisible&&!validCoauthors){
  fail("Indivisible co-authored work is missing complete author-death evidence.","SOURCE_LICENSE_UNVERIFIED");
 }
 if(!indivisible&&authorDeathYears.length>0){
  fail("A work without the indivisible co-authorship designation cannot use co-author rights evidence.","SOURCE_LICENSE_UNVERIFIED");
 }
 if(indivisible&&additionalRightsHolders.length>0){
  fail("Independent derivative-work rightsholders cannot be folded into Article 42 co-authorship.","SOURCE_LICENSE_UNVERIFIED");
 }
 const validIndependentHolders=additionalRightsHolders.every(item=>
  item&&typeof item.name==="string"&&item.name.trim().length>0&&
  item.role==="translator"&&Number.isInteger(item.deathYear)&&item.deathYear>=1&&item.deathYear<=9999);
 if(!validIndependentHolders||new Set(additionalRightsHolders.map(item=>item.name)).size!==additionalRightsHolders.length){
  fail("Independent derivative-work rightsholders require unique names, explicit roles and verified death years.","SOURCE_LICENSE_UNVERIFIED");
 }
 if(source.translator!==undefined){
  const translatorMatches=additionalRightsHolders.length===1&&
   additionalRightsHolders[0]?.role==="translator"&&additionalRightsHolders[0]?.name===source.translator;
  const hasGrant=typeof source.translatorGrantStatement==="string"&&source.translatorGrantStatement.length>0;
  if(hasGrant&&additionalRightsHolders.length>0){
   fail("A translator grant and an independent translator-rights term must not be double-counted.","SOURCE_LICENSE_UNVERIFIED");
  }
  if(!hasGrant&&!translatorMatches){
   fail("Translator rights are neither covered by an exact public-domain grant nor an individually expired Article 41 term.","SOURCE_LICENSE_UNVERIFIED");
  }
 }else if(additionalRightsHolders.length>0){
  fail("Independent translation rightsholder is present without a matching pinned translator identity.","SOURCE_LICENSE_UNVERIFIED");
 }
 const expectedArticle=indivisible?42:41;
 const latestAuthorDeathYear=indivisible
  ?Math.max(...authorDeathYears.map(item=>item.deathYear))
  :["Compiler","Editor"].includes(source.creatorMetadataField)
   ?source.creatorDeathYear
   :source.authorDeathYear;
 if(!Number.isInteger(latestAuthorDeathYear)||latestAuthorDeathYear<1||latestAuthorDeathYear>9999||
    (indivisible&&source.authorDeathYear!==latestAuthorDeathYear)){
  fail("Pinned author-death year does not match the complete co-author rights record.","SOURCE_LICENSE_UNVERIFIED");
 }
 const latestAdditionalRightsHolderDeathYear=additionalRightsHolders.length>0
  ?Math.max(...additionalRightsHolders.map(item=>item.deathYear))
  :null;
 const latestRightsHolderDeathYear=latestAdditionalRightsHolderDeathYear===null
  ?latestAuthorDeathYear
  :Math.max(latestAuthorDeathYear,latestAdditionalRightsHolderDeathYear);
 const expectedPublicDomainFrom=String(latestRightsHolderDeathYear+71)+"-01-01";
 const publicDomainFrom=Date.parse(String(evidence?.publicDomainFrom??"")+"T00:00:00.000Z");
 const statute=htmlText(lawText);
 const articlePresent=expectedArticle===42?/Art\.\s*42\b/u.test(statute):/Art\.\s*41\b/u.test(statute);
 if(!isBrazilianCopyrightStatuteProof(lawText)||!articlePresent||
    evidence?.jurisdiction!=="Brazil"||evidence?.law!=="Lei 9.610/1998"||
    evidence?.article!==expectedArticle||evidence?.termYears!==70||
    evidence?.publicDomainFrom!==expectedPublicDomainFrom||
    !Number.isFinite(publicDomainFrom)||publicDomainFrom>Date.now()||
    evidence?.proofUrl!==BRAZILIAN_COPYRIGHT_STATUTE_PRIMARY_URL){
  fail("Brazilian territorial public-domain evidence does not validate for "+source.sourceId+".","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({
  article:expectedArticle,
  latestAuthorDeathYear,
  ...(latestAdditionalRightsHolderDeathYear===null?{}:{
   latestAdditionalRightsHolderDeathYear,
   latestRightsHolderDeathYear,
   additionalRightsHolders:Object.freeze(additionalRightsHolders.map(item=>Object.freeze({...item})))
  }),
  publicDomainFrom:expectedPublicDomainFrom
 });
}

async function getCachedBrazilianRightsProof(source,deps){
 const fetchImpl=deps.fetchImpl??fetch;
 let byUrl=brazilianRightsProofCache.get(fetchImpl);
 if(!byUrl){byUrl=new Map();brazilianRightsProofCache.set(fetchImpl,byUrl);}
 const proofUrl=source.additionalRightsEvidence?.proofUrl;
 let promise=byUrl.get(proofUrl);
 if(!promise){
  promise=fetchRuntime30BrazilianRightsProof(source,deps);
  byUrl.set(proofUrl,promise);
  void promise.catch(()=>{if(byUrl.get(proofUrl)===promise)byUrl.delete(proofUrl);});
 }
 return promise;
}

// Two scanned documents may run concurrently, each with at most two Tesseract
// page workers. Queued acquisitions are cancellable and cannot hold a slot.
const MAX_CONCURRENT_INDONESIAN_OCR_DOCUMENTS=2;
let activeIndonesianOcrDocuments=0;
const queuedIndonesianOcrDocuments=[];
function runtime30OcrAbortError(){
 return Object.assign(new Error("RUNTIME-30 OCR acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"});
}
export async function withRuntime30IndonesianOcrSlot(signal,worker){
 if(typeof worker!=="function")throw new TypeError("OCR slot worker must be a function.");
 if(signal?.aborted)throw runtime30OcrAbortError();
 let acquired=false;
 if(activeIndonesianOcrDocuments<MAX_CONCURRENT_INDONESIAN_OCR_DOCUMENTS){
  activeIndonesianOcrDocuments++;
  acquired=true;
 }else{
  await new Promise((resolve,reject)=>{
   const entry={signal,resolve:null,reject,onAbort:null};
   entry.resolve=()=>{
    signal?.removeEventListener("abort",entry.onAbort);
    acquired=true;
    resolve();
   };
   entry.onAbort=()=>{
    const index=queuedIndonesianOcrDocuments.indexOf(entry);
    if(index<0)return;
    queuedIndonesianOcrDocuments.splice(index,1);
    signal?.removeEventListener("abort",entry.onAbort);
    reject(runtime30OcrAbortError());
   };
   queuedIndonesianOcrDocuments.push(entry);
   signal?.addEventListener("abort",entry.onAbort,{once:true});
   if(signal?.aborted)entry.onAbort();
  });
 }
 const release=()=>{
  if(!acquired)return;
  acquired=false;
  activeIndonesianOcrDocuments--;
  while(queuedIndonesianOcrDocuments.length){
   const next=queuedIndonesianOcrDocuments.shift();
   next.signal?.removeEventListener("abort",next.onAbort);
   if(next.signal?.aborted){
    next.reject(runtime30OcrAbortError());
    continue;
   }
   activeIndonesianOcrDocuments++;
   next.resolve();
   break;
  }
 };
 if(signal?.aborted){
  release();
  throw runtime30OcrAbortError();
 }
 try{return await worker();}
 finally{release();}
}
export const RUNTIME30_INDONESIAN_OCR_PAGE_WORKERS=2;

/**
 * Run page OCR with a strict two-process per-document limit.
 * Page text is returned in source order even when workers finish out of order.
 * A caller abort or first worker failure cancels remaining workers; all workers
 * settle before the caller can remove the temporary page-image directory.
 */
export async function runRuntime30IndonesianOcrPagesWithConcurrency(
 images,
 worker,
 {signal,pageFrom=1,onPageStarted,onPageCompleted}={}
){
 if(!Array.isArray(images)||images.some(image=>typeof image!=="string"||image.length===0)){
  throw new TypeError("Indonesian OCR pages must be non-empty image paths.");
 }
 if(typeof worker!=="function")throw new TypeError("Indonesian OCR page worker must be a function.");
 if(!Number.isSafeInteger(pageFrom)||pageFrom<1)throw new TypeError("Indonesian OCR page range must start at a positive integer.");
 if(onPageStarted!==undefined&&typeof onPageStarted!=="function")throw new TypeError("OCR page-start callback must be a function.");
 if(onPageCompleted!==undefined&&typeof onPageCompleted!=="function")throw new TypeError("OCR page-completion callback must be a function.");
 if(images.length===0)return Object.freeze([]);
 if(signal?.aborted)throw runtime30OcrAbortError();

 const controller=new AbortController();
 const textPages=new Array(images.length);
 let nextIndex=0;
 let completedPages=0;
 let firstFailure;
 const abortForCaller=()=>{
  if(firstFailure===undefined)firstFailure=runtime30OcrAbortError();
  if(!controller.signal.aborted)controller.abort();
 };
 signal?.addEventListener("abort",abortForCaller,{once:true});
 if(signal?.aborted)abortForCaller();

 const runWorker=async()=>{
  while(!controller.signal.aborted&&firstFailure===undefined){
   const index=nextIndex++;
   if(index>=images.length)return;
   const pageNumber=pageFrom+index;
   const progress=Object.freeze({index,pageNumber,completedPages,totalPages:images.length});
   try{
    onPageStarted?.(progress);
    const pageText=await worker(images[index],index,controller.signal);
    if(controller.signal.aborted)throw runtime30OcrAbortError();
    if(typeof pageText!=="string")throw new TypeError("Tesseract page worker must return UTF-8 text.");
    textPages[index]=pageText;
    completedPages++;
    onPageCompleted?.(Object.freeze({
     index,pageNumber,completedPages,totalPages:images.length
    }));
   }catch(error){
    if(firstFailure===undefined)firstFailure=error;
    if(!controller.signal.aborted)controller.abort();
    return;
   }
  }
 };

 try{
  const workerCount=Math.min(RUNTIME30_INDONESIAN_OCR_PAGE_WORKERS,images.length);
  await Promise.all(Array.from({length:workerCount},()=>runWorker()));
  if(firstFailure!==undefined)throw firstFailure;
  if(signal?.aborted)throw runtime30OcrAbortError();
  if(completedPages!==images.length||textPages.some(page=>typeof page!=="string")){
   throw Object.assign(new Error("Indonesian OCR page pool ended without producing every page."),{code:"SOURCE_SCAN_INCOMPLETE"});
  }
  return Object.freeze(textPages);
 }finally{
  signal?.removeEventListener("abort",abortForCaller);
 }
}
export async function runRuntime30OcrCommand(command,args,options={},execute=execFile){
 try{
  // Each Tesseract child is one page worker. Limit OpenMP to one thread so
  // concurrent page/document workers do not oversubscribe the runner's CPUs.
  // Keep the caller's environment (including PATH and tessdata settings) intact.
  const executionOptions={...options};
  if(command==="tesseract"){
   executionOptions.env={...process.env,...(options.env??{}),OMP_THREAD_LIMIT:"1"};
  }
  return await execute(command,args,{...executionOptions,timeout:RUNTIME30_OCR_COMMAND_TIMEOUT_MS,killSignal:"SIGKILL"});
 }catch(error){
  if(options?.signal?.aborted||error?.name==="AbortError"||error?.code==="ABORT_ERR"){
   throw Object.assign(new Error(command+" was cancelled during RUNTIME-30 OCR acquisition."),{code:"SOURCE_ACQUISITION_ABORTED"});
  }
  if(error?.code==="ETIMEDOUT"||error?.killed===true){
   throw Object.assign(new Error(command+" exceeded the bounded RUNTIME-30 OCR command timeout."),{code:"SOURCE_OCR_TIMEOUT"});
  }
  throw error;
 }
}
const AREA=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const REGISTRY=path.join(AREA,"data","external-corpus","authorized-literature-sources-v1.json");
const MCM="tideswellgroup/multilingual-classics-markdown";
const PIN="9b46e42725b2a7409d057eed93498682a3801099";
const COMMON_VOICE="common-voice/common-voice";
const COMMON_VOICE_PIN="f7f266927a264bdaa0b4c9e495f8ab0bb4aba4b8";
const SORANOHA_REPOSITORY="borh/soranoha-chain";
const SORANOHA_COMMIT="db0366c8fe211a16fc15053b0a581d456fa1101e";
const SORANOHA_RELEASE="c373bb085971c6a88d8aa1c164788c53ebf304ab501a6f5188c3077ac5482916";
const SORANOHA_CATALOG_SHA256="2ee50a2c19cfa3edad5040654c16b48fa6610eabbc41064ae75f2d52d659cc89";
const SORANOHA_RIGHTS_REPOSITORY="borh/soranoha";
const SORANOHA_RIGHTS_COMMIT="a14db35a69b81c3cefa088ecc4967be056f6dfd2";

const MIN=4000,MIN_SOURCE_SAMPLE=16,DEFAULT_MAX=120000,RUNTIME_CHUNK=12000;
const LANGS=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
const HOSTS=new Set(["creativecommons.org","raw.githubusercontent.com","api.github.com","www.gutenberg.org","gutenberg.org","gutenberg.pglaf.org","www.amu.ac.in","www.wikidata.org","ci.nii.ac.jp","pares.cultura.gob.es","boe.es","www.boe.es","www.rekhta.org","mirror.cs.odu.edu","mirror.csclub.uwaterloo.ca","mirrors.xmission.com","upload.wikimedia.org","commons.wikimedia.org","id.wikisource.org","hi.wikisource.org","vi.wikisource.org","ipindia.gov.in","www.wipo.int","commonvoice.mozilla.org","www.planalto.gov.br","www2.camara.leg.br","anttlegis.antt.gov.br","peraturan.bpk.go.id","www.ipthailand.go.th","www.clarin.si","clarin.si","huggingface.co","us.aws.cdn.hf.co","cdn-lfs.huggingface.co","cas-bridge.xethub.hf.co","transfer.xethub.hf.co","gongu.copyright.or.kr","library.ltikorea.or.kr","www.copyright.or.kr"]);
// This owner-approved biographical record is allowed by exact URL only; do not open its host broadly.
const EXACT_APPROVED_HTTPS_URLS=new Set([
 "https://www.encyclopediaofukraine.com/display.asp?linkpath=pagesS%5CT%5CStefanykVasyl",
 // Exact owner-approved primary sources for the single 1928 Stefanyk edition; no wildcard host access.
 "https://uk.wikisource.org/wiki/%D0%86%D0%BD%D0%B4%D0%B5%D0%BA%D1%81:%D0%A1%D1%82%D0%B5%D1%84%D0%B0%D0%BD%D0%B8%D0%BA_%D0%92._%D0%97%D0%BB%D0%BE%D0%B4%D1%96%D0%B9._%D0%9A%D0%BB%D0%B5%D0%BD%D0%BE%D0%B2%D1%96_%D0%BB%D0%B8%D1%81%D1%82%D0%BA%D0%B8_%281928%29.pdf",
 "https://data.rada.gov.ua/ogd/zak/perv/text/d521966.htm",
 // Exact Iranica authority records used for the 1927 Persian work; never wildcard this host.
 "https://www.iranicaonline.org/articles/cahar-maqala/",
 "https://www.iranicaonline.org/articles/qazvini-mohammad/",
 // Exact official German §64 proof URLs; do not wildcard the legal host.
 "https://www.gesetze-im-internet.de/urhg/__64.html",
 "https://www.gesetze-im-internet.de/urhg/BJNR012730965.html",
 // Exact owner-approved biography for the author of the 1920 Tamil DjVu edition; never wildcard tamil.wiki.
 "https://tamil.wiki/wiki/A._Muthuthambi_Pillai",
 // Exact transport-only mirrors for two already-authorized Urdu Commons scans.
 // They do not change the canonical Commons rights proof or source identity.
 "https://www.urduchannel.in/wp-content/uploads/2018/09/Asbab-e-Baghawat-e-Hind.pdf",
 "https://archive.org/download/in.ernet.dli.2015.398193/2015.398193.Deewan-E-Muneer.pdf"
]);
// Pinned alternate transports for three owner-authorized Urdu works. These are
// retrieval mirrors only: the original Commons work metadata, rights evidence,
// byte length, SHA-1, PDF page count and Urdu OCR gates remain authoritative.
const RUNTIME30_URDU_SCAN_TRANSPORT_FALLBACKS = new Map([
 ["commons-ur-asbab-e-baghawat-e-hind-1864", Object.freeze({
  canonicalSourceUrl:"https://upload.wikimedia.org/wikipedia/commons/6/6d/Asbab-e-Baghawat-e-Hind.pdf",
  fallbackUrl:"https://www.urduchannel.in/wp-content/uploads/2018/09/Asbab-e-Baghawat-e-Hind.pdf"
 })],
 ["commons-ur-deewan-e-muneer-1847", Object.freeze({
  canonicalSourceUrl:"https://upload.wikimedia.org/wikipedia/commons/0/0e/Deewan-e-muneer_%28IA_in.ernet.dli.2015.398193%29.pdf",
  fallbackUrl:"https://archive.org/download/in.ernet.dli.2015.398193/2015.398193.Deewan-E-Muneer.pdf",
  archiveIdentifier:"in.ernet.dli.2015.398193",
  archiveFilename:"2015.398193.Deewan-E-Muneer.pdf"
 })],
 ["commons-ur-huqooq-e-niswan-1898", Object.freeze({
  canonicalSourceUrl:"https://upload.wikimedia.org/wikipedia/commons/f/f5/Huqooq_-_E_-_Niswan_%28IA_HuqooqENiswan%29.pdf",
  fallbackUrl:"https://archive.org/download/HuqooqENiswan/HuqooqENiswan.pdf",
  archiveIdentifier:"HuqooqENiswan",
  archiveFilename:"HuqooqENiswan.pdf"
 })]
]);

function fail(message,code="RUNTIME30_TEXT_VALIDATION_FAILED"){throw Object.assign(new Error(message),{code});}

/** Keep the acquired sample's primary license identical to the owner-approved per-work label.
 * Supplemental territorial evidence is recorded separately and must never rewrite workLicense. */
export function resolveRuntime30AcquiredWorkLicense(source){
 assertApprovedTestValidationSource(source);
 if(typeof source.workLicense!=="string"||source.workLicense.trim().length===0){
  fail("Acquired source has no exact owner-approved primary work-license label.","SOURCE_LICENSE_UNVERIFIED");
 }
 return source.workLicense;
}

/** Run independent source acquisitions with a bounded worker pool.
 * Only exhausted transient upstream HTTP 408/425/429/5xx and network retry failures are quarantined per source; rights,
 * integrity, parsing and runtime-validation failures remain fatal. */
function waitForRuntime30SourceRetry(milliseconds,signal){
 return new Promise(resolve=>{
  if(signal?.aborted){resolve(false);return;}
  let settled=false;
  let timer;
  const finish=completed=>{
   if(settled)return;
   settled=true;
   if(timer!==undefined)clearTimeout(timer);
   signal?.removeEventListener("abort",onAbort);
   resolve(completed);
  };
  const onAbort=()=>finish(false);
  timer=setTimeout(()=>finish(true),milliseconds);
  signal?.addEventListener("abort",onAbort,{once:true});
 });
}

/** Run independent source acquisitions with a bounded worker pool.
 * Exhausted transient network/408/5xx and Indonesian OCR timeouts get a bounded
 * source-level retry after their transport-level retries. MaCoCu may use one
 * additional retry because its large pinned archives have previously exhausted
 * transport retries; permanent rights, hash, language, format and 404/410 errors
 * are never retried. All sources retain the same concurrency and abort signal. */
export const RUNTIME30_MAX_CONCURRENT_SOURCES=5;

/**
 * Validate an owner-recorded source-local quarantine against the exact data
 * version and parser policy. A changed checksum or parser policy is re-evaluated.
 * This never changes the source's CC0/public-domain authorization.
 */
export function resolveRuntime30SourcePreflightQuarantine(source){
 if(source?.acquisitionQuarantine===undefined)return null;
 const q=source.acquisitionQuarantine;
 let expectedLimit=null;
 try{expectedLimit=resolveRuntime30MaCoCuQuarantineLimit(source?.expectedEntries);}catch{}
 const valid=source?.sourceId==="macocu-uk-en-10"&&
  source?.sourceType==="macocu-parallel-sentence-tsv"&&
  q&&typeof q==="object"&&
  q.schemaVersion==="runtime30-source-acquisition-quarantine/1"&&
  q.parserPolicyId===RUNTIME30_MACOCU_PARSER_POLICY_ID&&
  q.errorCode==="SOURCE_QUARANTINE_LIMIT_EXCEEDED"&&
  q.checksumVerified===true&&
  typeof source.expectedMd5==="string"&&q.expectedMd5===source.expectedMd5&&
  q.observedMd5===source.expectedMd5&&q.expectedEntries===source.expectedEntries&&
  q.maximumQuarantinedRows===expectedLimit&&
  q.dataRowsSeen===2_516_300&&q.parsedRows===2_509_892&&
  q.malformedRowsQuarantined===6_408&&q.dataRowsSeen===q.parsedRows+q.malformedRowsQuarantined&&
  q.malformedRowsQuarantined>q.maximumQuarantinedRows&&
  q.quotedLineBreaks===43_929&&q.recordSeparatorsTotal===2_516_301&&
  q.blankPhysicalRowsSkipped===0&&
  q.reason==="The complete checksum-verified file version exceeds the pinned malformed-row ceiling."&&
  q.recheckWhen==="source-md5-or-parser-policy-changes";
 if(!valid)fail("Source preflight quarantine does not match its exact owner-pinned checksum, parser policy and measured rejection.","SOURCE_REGISTRY_INVALID");
 return Object.freeze({...q});
}

export async function mapSourcesWithConcurrency(sources,concurrency,worker,signal,retryOptions={}){
 if(!Number.isInteger(concurrency)||concurrency<1||concurrency>RUNTIME30_MAX_CONCURRENT_SOURCES){
  fail("maxConcurrentSources must be an integer between 1 and "+RUNTIME30_MAX_CONCURRENT_SOURCES+".","INVALID_ARGUMENT");
 }
 const maxSourceRetries=retryOptions.maxSourceRetries??1;
 const maxMacocuSourceRetries=retryOptions.maxMacocuSourceRetries??maxSourceRetries;
 const retryDelayMs=retryOptions.retryDelayMs??1500;
 if(!Number.isInteger(maxSourceRetries)||maxSourceRetries<0||maxSourceRetries>2||
    !Number.isInteger(maxMacocuSourceRetries)||maxMacocuSourceRetries<0||maxMacocuSourceRetries>2||
    !Number.isInteger(retryDelayMs)||retryDelayMs<0||retryDelayMs>30000||
    (retryOptions.onRetry!==undefined&&typeof retryOptions.onRetry!=="function")||
    (retryOptions.onPreflightQuarantine!==undefined&&typeof retryOptions.onPreflightQuarantine!=="function")||
    (retryOptions.applyPreflightQuarantines!==undefined&&typeof retryOptions.applyPreflightQuarantines!=="boolean")){
  fail("Source-level retry options are outside the bounded acquisition policy.","INVALID_ARGUMENT");
 }
 const results=new Array(sources.length).fill(undefined),failures=[];
 const controller=new AbortController();
 const abortError=()=>Object.assign(new Error("RUNTIME-30 source acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"});
 const relayCallerAbort=()=>{if(!controller.signal.aborted)controller.abort(signal?.reason);};
 if(signal?.aborted)relayCallerAbort();
 else signal?.addEventListener("abort",relayCallerAbort,{once:true});
 let nextIndex=0,firstFatalError=null;
 const throwIfAborted=()=>{
  if(signal?.aborted&&firstFatalError===null){
   firstFatalError=abortError();
   relayCallerAbort();
  }
 };
 const workers=Array.from({length:Math.min(concurrency,sources.length)},async()=>{
  while(firstFatalError===null){
   throwIfAborted();
   if(firstFatalError!==null)return;
   const index=nextIndex++;
   if(index>=sources.length)return;
   const source=sources[index];
   const sourceMetadata=source?.source&&typeof source.source==="object"?source.source:source;
   let sourceRetries=0;
   while(firstFatalError===null){
    try{
     const preflightQuarantine=retryOptions.applyPreflightQuarantines===false
      ?null:resolveRuntime30SourcePreflightQuarantine(sourceMetadata);
     if(preflightQuarantine){
      failures.push({
       sourceId:sourceMetadata.sourceId??source.sourceId,
       languageBase:sourceMetadata.languageBase??source.languageBase,
       errorCode:preflightQuarantine.errorCode
      });
      try{retryOptions.onPreflightQuarantine?.(source,preflightQuarantine);}catch{/* Observers cannot change acquisition outcome. */}
      break;
     }
     results[index]=await worker(source,index,controller.signal);
     break;
    }catch(error){
     if(firstFatalError!==null)return;
     const code=String(error?.code??"");
     // Coverage-prioritized acquisition passes queue envelopes containing the
     // immutable source under `.source`. Classify failures from that source
     // record, not the envelope: otherwise narrow quality quarantines and
     // MaCoCu-specific retry budgets silently become fatal/default behavior.
     if(code==="SOURCE_ACQUISITION_ABORTED"||signal?.aborted){
      firstFatalError=abortError();
      relayCallerAbort();
      return;
     }
     const retryableOcrTimeout=code==="SOURCE_OCR_TIMEOUT"&&(
      (sourceMetadata.sourceType==="commons-public-domain-scan"&&sourceMetadata.languageBase==="id")||
      (sourceMetadata.sourceType==="commons-hindi-public-domain-scan"&&sourceMetadata.languageBase==="hi")||
      (sourceMetadata.sourceType==="commons-urdu-public-domain-scan"&&sourceMetadata.languageBase==="ur")||
      (sourceMetadata.sourceType==="commons-vietnamese-public-domain-scan"&&sourceMetadata.languageBase==="vi")||
      (sourceMetadata.sourceType==="commons-tamil-public-domain-scan"&&sourceMetadata.languageBase==="ta")||
      (sourceMetadata.sourceType==="commons-arabic-public-domain-scan"&&sourceMetadata.languageBase==="ar")||
      (sourceMetadata.sourceType==="commons-thai-public-domain-scan"&&sourceMetadata.languageBase==="th")||
      (sourceMetadata.sourceType==="commons-ukrainian-public-domain-scan"&&sourceMetadata.languageBase==="uk")||
      (sourceMetadata.sourceType==="commons-farsi-public-domain-scan"&&sourceMetadata.languageBase==="fa"));
     const retryableNetworkFailure=code==="SOURCE_NETWORK_RETRIES_EXHAUSTED"||
      /^SOURCE_HTTP_(?:408|425|429|5[0-9]{2})$/u.test(code);
     // Wikimedia can briefly return 404 while a pinned file is still listed
     // in Commons. Retry this only for the closed, individually rights-audited
     // scan families; a persistent 404 remains a source-local failure.
     const retryableCommonsFileNotFound=code==="SOURCE_HTTP_404"&&[
      "commons-public-domain-scan",
      "commons-hindi-public-domain-scan",
      "commons-urdu-public-domain-scan",
      "commons-vietnamese-public-domain-scan",
      "commons-tamil-public-domain-scan",
      "commons-arabic-public-domain-scan",
      "commons-thai-public-domain-scan",
      "commons-ukrainian-public-domain-scan",
      "commons-farsi-public-domain-scan"
     ].includes(sourceMetadata.sourceType);
     // Project Gutenberg already exhausts three registered rsync mirrors, two
     // official HTTPS mirrors and the bounded curl fallback inside its adapter.
     // Replaying that entire transport chain at source level duplicated 2-4 minutes
     // per unavailable title in the observed runner logs without recovering a title.
     // Keep the bounded internal failover, then quarantine this title and continue.
     const sourceLevelRetryAllowed=sourceMetadata.sourceType!=="project-gutenberg";
     const sourceRetryLimit=sourceMetadata.sourceType==="macocu-parallel-sentence-tsv"
      ?maxMacocuSourceRetries:maxSourceRetries;
     if((retryableNetworkFailure||retryableOcrTimeout||retryableCommonsFileNotFound)&&sourceLevelRetryAllowed&&sourceRetries<sourceRetryLimit){
      sourceRetries++;
      try{retryOptions.onRetry?.(source,sourceRetries,code);}catch{/* Observers cannot change acquisition outcome. */}
      const retryWaitCompleted=await waitForRuntime30SourceRetry(retryDelayMs,controller.signal);
      if(!retryWaitCompleted||signal?.aborted){
       if(firstFatalError===null)firstFatalError=abortError();
       relayCallerAbort();
       return;
      }
      continue;
     }
     const rejectedGutenbergPayload=sourceMetadata.sourceType==="project-gutenberg"&&["SOURCE_FORMAT_INVALID","SOURCE_METADATA_MISMATCH"].includes(code);
     // A MaCoCu source that passes byte integrity but yields too little text
     // after its unchanged quality/PII/direction/domain filters is source-local.
     // Quarantine that work and continue other independent acquisitions; later
     // language-coverage and holdout gates still decide whether training can run.
     const insufficientMaCoCuSample=sourceMetadata.sourceType==="macocu-parallel-sentence-tsv"&&code==="SOURCE_TEXT_TOO_SHORT";
     // A pinned MaCoCu object can be byte-correct yet exceed the strict
     // wrong-width-row ceiling. Reject only that source after checksum
     // verification; do not cancel independent language data.
     const exceededMaCoCuQuarantineLimit=sourceMetadata.sourceType==="macocu-parallel-sentence-tsv"&&code==="SOURCE_QUARANTINE_LIMIT_EXCEEDED";
     // A pinned MCM work explicitly marked unproofread/review-required is a
     // source-local quality quarantine. Reject that work, not every independent
     // language acquisition already running in this bounded batch.
     const rejectedMcmEditorialQuality=sourceMetadata.sourceType==="cc0-repository-file"&&
      isRuntime30McmEditorialQualityBlocked(sourceMetadata.textQuality)&&code==="SOURCE_QUALITY_REVIEW_REQUIRED";
     const rejectedHindiOcrQuality=sourceMetadata.sourceType==="commons-hindi-public-domain-scan"&&
      sourceMetadata.languageBase==="hi"&&["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"].includes(code);
     const rejectedUrduOcrQuality=sourceMetadata.sourceType==="commons-urdu-public-domain-scan"&&
      sourceMetadata.languageBase==="ur"&&["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"].includes(code);
     const rejectedVietnameseOcrQuality=sourceMetadata.sourceType==="commons-vietnamese-public-domain-scan"&&
      sourceMetadata.languageBase==="vi"&&["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"].includes(code);
     const rejectedTamilOcrQuality=sourceMetadata.sourceType==="commons-tamil-public-domain-scan"&&
      sourceMetadata.languageBase==="ta"&&["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"].includes(code);
     const rejectedArabicOcrQuality=sourceMetadata.sourceType==="commons-arabic-public-domain-scan"&&
      sourceMetadata.languageBase==="ar"&&["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"].includes(code);
     const rejectedThaiOcrQuality=sourceMetadata.sourceType==="commons-thai-public-domain-scan"&&
      sourceMetadata.languageBase==="th"&&["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"].includes(code);
     const rejectedUkrainianOcrQuality=sourceMetadata.sourceType==="commons-ukrainian-public-domain-scan"&&
      sourceMetadata.languageBase==="uk"&&["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"].includes(code);
     const rejectedFarsiOcrQuality=sourceMetadata.sourceType==="commons-farsi-public-domain-scan"&&
      sourceMetadata.languageBase==="fa"&&["SOURCE_TEXT_TOO_SHORT","SOURCE_LANGUAGE_MISMATCH"].includes(code);
     if(/^(?:SOURCE_HTTP_(?:404|408|410|425|429|5[0-9]{2})|SOURCE_NETWORK_RETRIES_EXHAUSTED)$/u.test(code)||retryableOcrTimeout||rejectedGutenbergPayload||insufficientMaCoCuSample||exceededMaCoCuQuarantineLimit||rejectedMcmEditorialQuality||rejectedHindiOcrQuality||rejectedUrduOcrQuality||rejectedVietnameseOcrQuality||rejectedTamilOcrQuality||rejectedArabicOcrQuality||rejectedThaiOcrQuality||rejectedUkrainianOcrQuality||rejectedFarsiOcrQuality){
      failures.push({sourceId:sourceMetadata.sourceId??source.sourceId,languageBase:sourceMetadata.languageBase??source.languageBase,errorCode:code});
      break;
     }
     // Rights, integrity, parsing and other permanent failures invalidate the
     // acquisition batch. Abort in-flight downloads instead of wasting bandwidth.
     firstFatalError=error;
     if(!controller.signal.aborted)controller.abort(error);
     return;
    }
   }
  }
 });
 try{
  await Promise.all(workers);
 }finally{
  signal?.removeEventListener("abort",relayCallerAbort);
 }
 if(firstFatalError!==null)throw firstFatalError;
 failures.sort((a,b)=>sources.findIndex(item=>(item?.source?.sourceId??item?.sourceId)===a.sourceId)-sources.findIndex(item=>(item?.source?.sourceId??item?.sourceId)===b.sourceId));
 return {results,failures};
}
function hash(value){return createHash("sha256").update(value).digest("hex");}
export function resolveRuntime30SourceVersion(source,rawSha256){
 if(source?.sourceType==="cc0-bengali-rabichaya-work"&&typeof source.workTitleEn==="string"){
  return "rabi-chaya:"+String(source.sourceCommit)+":"+String(source.path)+"#work:"+
   encodeURIComponent(source.workTitleEn)+":"+String(rawSha256);
 }
 if(typeof source?.sourceCommit==="string"&&source.sourceCommit.length>0&&
    typeof source?.path==="string"&&source.path.length>0){
  const base="git:"+source.sourceCommit+":"+source.path;
  return typeof source.segmentTitle==="string"&&source.segmentTitle.trim()
   ?base+"#story:"+encodeURIComponent(source.segmentTitle.normalize("NFC").trim())
   :base;
 }
 if(Number.isSafeInteger(source?.ebookId)&&source.ebookId>0){
  return "project-gutenberg:"+source.ebookId+":"+(source.lastUpdateDate??source.releaseDate??"release-date-unknown");
 }
 if(typeof rawSha256==="string"&&/^[0-9a-f]{64}$/iu.test(rawSha256)){
  return "sha256:"+rawSha256.toLowerCase();
 }
 fail("Acquired source has no immutable version fingerprint.","SOURCE_VERSION_MISSING");
}
function nameTokens(value){return String(value).normalize("NFC").toLocaleLowerCase("und").match(/[\p{L}\p{M}\p{N}]+/gu)??[];}
export function authorIdentityMatches(pageText,expectedAuthor){
 const observed=nameTokens(pageText);
 if(observed.length===0)return false;
 // Parentheses in bibliographic identities may contain aliases or life dates,
 // not additional mandatory name tokens. Require every token in one complete
 // identity form: primary name, alias plus surname, or the full form.
 const rawExpected=String(expectedAuthor);
 const expectedVariants=[
  nameTokens(rawExpected),
  nameTokens(rawExpected.replace(/\([^()]*\)/gu," "))
 ].filter(tokens=>tokens.length>0);
 for(const match of rawExpected.matchAll(/\(([^()]*)\)/gu)){
  const suffix=rawExpected.slice((match.index??0)+match[0].length);
  const alias=[...nameTokens(match[1]),...nameTokens(suffix)];
  if(alias.length>0)expectedVariants.push(alias);
 }
 const matchesIdentity=expected=>{
  const used=new Set();
  const ordered=[...expected].sort((left,right)=>right.length-left.length);
  for(const token of ordered){
   const match=observed.findIndex((candidate,index)=>!used.has(index)&&(
    candidate===token||
    (token.length===1&&candidate.startsWith(token))||
    (candidate.length===1&&token.startsWith(candidate))
   ));
   if(match<0)return false;
   used.add(match);
  }
  return true;
 };
 return expectedVariants.some(matchesIdentity);
}
export function parseOptions(args){
 const values=new Map();
 for(const arg of args){
  const option=/^--max-code-points=(.*)$/u.exec(arg);
  if(!option||values.has("max-code-points"))fail("Only --max-code-points=N is supported; output/model paths are not accepted.","INVALID_ARGUMENT");
  values.set("max-code-points",option[1]);
 }
 const max=values.has("max-code-points")?Number(values.get("max-code-points")):DEFAULT_MAX;
 if(!Number.isSafeInteger(max)||max<MIN||max>500000)fail("Invalid max-code-points.","INVALID_ARGUMENT");
 return {maxCodePoints:max};
}
function validatePinnedRuntime30GutenbergSource(source,label){
 if(!source||source.sourceType!=="project-gutenberg"||
    !Number.isSafeInteger(source.ebookId)||source.ebookId<1||
    typeof source.sourceUrl!=="string"){
  fail(label+" requires a pinned Project Gutenberg ebook ID and canonical source URL.","SOURCE_URL_INVALID");
 }
 let canonicalUrl;
 try{canonicalUrl=new URL(source.sourceUrl);}catch{fail("Project Gutenberg canonical source URL is invalid.","SOURCE_URL_INVALID");}
 const expectedPaths=[
  "/cache/epub/"+source.ebookId+"/pg"+source.ebookId+".txt",
  "/ebooks/"+source.ebookId+".txt.utf-8",
 ];
 if(canonicalUrl.protocol!=="https:"||
    !["www.gutenberg.org","gutenberg.org"].includes(canonicalUrl.hostname)||
    canonicalUrl.username||canonicalUrl.password||canonicalUrl.port||
    canonicalUrl.search||canonicalUrl.hash||
    !expectedPaths.includes(canonicalUrl.pathname)){
  fail(label+" must match the exact official HTTPS ebook endpoint and pinned ID.","SOURCE_HOST_NOT_ALLOWLISTED");
 }
}
export function resolveRuntime30GutenbergMirrorUrl(source){
  validatePinnedRuntime30GutenbergSource(source,"Project Gutenberg ODU main-collection mirror routing");
  // The main collection's UTF-8 text file is conventionally named {ebookId}-0.txt.
  const digits=String(source.ebookId).padStart(4,"0").slice(0,4);
  return "https://mirror.cs.odu.edu/gutenberg/"+[...digits].join("/")+"/"+source.ebookId+"/"+source.ebookId+"-0.txt";
}
export function resolveRuntime30GutenbergWaterlooMirrorUrl(source){
  validatePinnedRuntime30GutenbergSource(source,"Project Gutenberg Waterloo main-collection mirror routing");
  // Waterloo is listed by Project Gutenberg and exposes the same sharded main collection.
  const digits=String(source.ebookId).padStart(4,"0").slice(0,4);
  return "https://mirror.csclub.uwaterloo.ca/gutenberg/"+[...digits].join("/")+"/"+source.ebookId+"/"+source.ebookId+"-0.txt";
}
export function resolveRuntime30GutenbergXmissionMirrorUrl(source,variant="0"){
  validatePinnedRuntime30GutenbergSource(source,"Project Gutenberg XMission main-collection mirror routing");
  if(variant!=="0"&&variant!=="8")fail("XMission text variant must be -0 or -8.","SOURCE_HOST_NOT_ALLOWLISTED");
  const digits=String(source.ebookId).padStart(4,"0").slice(0,4);
  return "https://mirrors.xmission.com/gutenberg/"+[...digits].join("/")+"/"+source.ebookId+"/"+source.ebookId+"-"+variant+".txt";
}
export function resolveRuntime30GutenbergFallbackMirrorUrl(source){
 validatePinnedRuntime30GutenbergSource(source,"Project Gutenberg fallback mirror routing");
 // Project Gutenberg's own high-speed PGLAF mirror exposes this collection
 // under cache/epub; do not automate downloads from the human-facing main site.
 return "https://gutenberg.pglaf.org/cache/epub/"+source.ebookId+"/pg"+source.ebookId+".txt";
}

const RUNTIME30_GUTENBERG_RSYNC_MIRRORS = Object.freeze({
 ibiblio:Object.freeze({
  remoteRoot:"rsync.ibiblio.org::gutenberg",
  sourceRoot:"rsync://rsync.ibiblio.org/gutenberg"
 }),
 mirrorservice:Object.freeze({
  remoteRoot:"rsync.mirrorservice.org::gutenberg",
  sourceRoot:"rsync://rsync.mirrorservice.org/gutenberg"
 }),
 pglaf:Object.freeze({
  remoteRoot:"gutenberg.pglaf.org::gutenberg",
  sourceRoot:"rsync://gutenberg.pglaf.org/gutenberg"
 })
});

/**
 * Resolve one ebook's exact path within the official Project Gutenberg main
 * collection. Its documented layout is d1/d2/d3/d4/{ebookId}/.
 * Only registered official rsync mirrors are accepted.
 */
export function resolveRuntime30GutenbergRsyncDirectory(source,mirrorName="ibiblio"){
 validatePinnedRuntime30GutenbergSource(source,"Project Gutenberg rsync routing");
 const mirror=RUNTIME30_GUTENBERG_RSYNC_MIRRORS[mirrorName];
 if(!mirror)fail("Project Gutenberg rsync mirror is not in the official mirror allowlist.","SOURCE_HOST_NOT_ALLOWLISTED");
 const digits=String(source.ebookId).padStart(4,"0").slice(0,4);
 return mirror.remoteRoot+"/"+[...digits].join("/")+"/"+source.ebookId+"/";
}

/** Parse only text files whose names carry the exact pinned ebook ID. */
export function parseRuntime30GutenbergRsyncTextFiles(listing,ebookId){
 if(typeof listing!=="string"||!Number.isSafeInteger(ebookId)||ebookId<1){
  fail("Project Gutenberg rsync listing and ebook ID are invalid.","SOURCE_RSYNC_LISTING_INVALID");
 }
 const id=String(ebookId);
 const allowedName=new RegExp("^(?:pg)?"+id+"(?:-[0-9]+)?\\.txt(?:\\.utf-8)?$","u");
 const names=new Set();
 for(const line of listing.split(/\r?\n/u)){
  const name=line.trim().split(/\s+/u).at(-1);
  if(name&&allowedName.test(name))names.add(name);
 }
 const priority=name=>name===id+"-0.txt"?0:name===id+"-8.txt"?1:name===id+".txt"?2:name==="pg"+id+".txt"?3:4;
 return Object.freeze([...names].sort((left,right)=>priority(left)-priority(right)||left.localeCompare(right)));
}

/**
 * Fetch one pinned Project Gutenberg text from the official rsync mirrors.
 * Listing and download are bounded; every fetched file is size-checked and the
 * caller still verifies exact title, author, language, ebook ID and rights.
 */
export async function fetchRuntime30GutenbergRsyncSource(source,deps={}){
 const maxBytes=12*1024*1024;
 deps.onProgress?.(Object.freeze({event:"gutenberg-rsync-acquisition-started",sourceId:source.sourceId,mirrors:["ibiblio","mirrorservice","pglaf"]}));
 for(const mirrorName of ["ibiblio","mirrorservice","pglaf"]){
  const remoteDirectory=resolveRuntime30GutenbergRsyncDirectory(source,mirrorName);
  const mirror=RUNTIME30_GUTENBERG_RSYNC_MIRRORS[mirrorName];
  let temporaryDirectory=null;
  try{
   if(deps.signal?.aborted){
    throw Object.assign(new Error("Project Gutenberg rsync acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"});
   }
   let bytes,filename;
   if(typeof deps.runtime30GutenbergRsyncImpl==="function"){
    const result=await gutenbergMirrorRequestQueue("rsync:"+mirrorName,()=>deps.runtime30GutenbergRsyncImpl({
     source,mirror:mirrorName,remoteDirectory,signal:deps.signal,maxBytes
    }));
    bytes=result?.bytes;
    filename=result?.filename;
   }else{
    temporaryDirectory=await mkdtemp(path.join(tmpdir(),"runtime30-gutenberg-rsync-"));
    await chmod(temporaryDirectory,0o700);
    const listing=await gutenbergMirrorRequestQueue("rsync:"+mirrorName,()=>execFile("rsync",[
     "--list-only","--timeout=12","--no-motd",remoteDirectory
    ],{
     encoding:"utf8",maxBuffer:1_000_000,timeout:15_000,killSignal:"SIGKILL",
     ...(deps.signal?{signal:deps.signal}:{})
    }));
    const candidates=parseRuntime30GutenbergRsyncTextFiles(listing.stdout,source.ebookId);
    if(candidates.length===0){
     throw Object.assign(new Error("Official rsync mirror has no exact-ID Project Gutenberg text file."),{code:"SOURCE_RSYNC_TEXT_FILE_NOT_FOUND"});
    }
    let lastCandidateError=null;
    for(const candidate of candidates){
     const outputPath=path.join(temporaryDirectory,"source-"+candidate);
     try{
      await gutenbergMirrorRequestQueue("rsync:"+mirrorName,()=>execFile("rsync",[
       "--timeout=20","--no-motd","--max-size="+String(maxBytes),
       remoteDirectory+candidate,outputPath
      ],{
       encoding:"utf8",maxBuffer:100_000,timeout:25_000,killSignal:"SIGKILL",
       ...(deps.signal?{signal:deps.signal}:{})
      }));
      bytes=await readFile(outputPath);
      filename=candidate;
      break;
     }catch(error){
      lastCandidateError=error;
      await rm(outputPath,{force:true});
     }
    }
    if(!bytes)throw lastCandidateError??new Error("No exact-ID Project Gutenberg text file could be downloaded.");
   }
   if(typeof filename!=="string"||!parseRuntime30GutenbergRsyncTextFiles(filename,source.ebookId).includes(filename)){
    fail("Official Project Gutenberg rsync adapter returned a filename outside the pinned ebook ID.","SOURCE_RSYNC_FILENAME_INVALID");
   }
   if(!(bytes instanceof Uint8Array))fail("Official Project Gutenberg rsync adapter did not return bytes.","SOURCE_RSYNC_BYTES_INVALID");
   const acquiredBytes=new Uint8Array(bytes);
   if(acquiredBytes.length===0||acquiredBytes.length>maxBytes){
    fail("Official Project Gutenberg rsync source size is invalid.","SOURCE_SIZE_INVALID");
   }
   const relativePath=remoteDirectory.slice(mirror.remoteRoot.length+1)+filename;
   return Object.freeze({
    bytes:acquiredBytes,
    filename,
    mirror:mirrorName,
    sourceUrl:mirror.sourceRoot+"/"+relativePath,
    acquisitionRoute:"project-gutenberg-official-rsync-"+mirrorName
   });
  }catch(error){
   if(error?.code==="SOURCE_ACQUISITION_ABORTED"||deps.signal?.aborted)throw error;
   if(["SOURCE_RSYNC_FILENAME_INVALID","SOURCE_RSYNC_BYTES_INVALID","SOURCE_SIZE_INVALID","SOURCE_RSYNC_LISTING_INVALID"].includes(error?.code))throw error;
   deps.onProgress?.(Object.freeze({
    event:"gutenberg-rsync-mirror-failed",
    sourceId:source.sourceId,
    mirror:mirrorName,
    errorCode:typeof error?.code==="string"?error.code:"RSYNC_MIRROR_UNAVAILABLE"
   }));
   // A temporarily unavailable mirror is not a rights or content failure.
   // Try the next registered mirror, then the two pinned official HTTPS mirrors.
  }finally{
   if(temporaryDirectory)await rm(temporaryDirectory,{recursive:true,force:true});
  }
 }
 return null;
}

function isRetryableGutenbergEndpointError(error){
 const code=String(error?.code??"");
 return code==="SOURCE_NETWORK_RETRIES_EXHAUSTED"||
  /^SOURCE_HTTP_(?:404|408|410|425|429|5[0-9]{2})$/u.test(code);
}
/** Acquire from registered official HTTPS mirrors; never scrape the human-facing catalog site. */
export async function fetchRuntime30GutenbergSource(source,deps={}){
 assertApprovedTestValidationSource(source);
 let lastRetryableError=null,lastMetadataMismatch=null,lastFormatInvalid=null,lastLicenseError=null;
 let acquisitionFallbackReason;
 if(deps.enableOfficialRsyncFallback!==false){
  const rsyncFile=await fetchRuntime30GutenbergRsyncSource(source,deps);
  if(rsyncFile){
   let text=null;
   try{
    text=new TextDecoder("utf-8",{fatal:true}).decode(rsyncFile.bytes);
   }catch{
    // Encoding is a property of this mirror payload, not a rights failure.
    // Reject these bytes and verify a separate official HTTPS replica.
    lastFormatInvalid=Object.assign(
     new Error("Official Project Gutenberg rsync text is not valid UTF-8."),
     {code:"SOURCE_FORMAT_INVALID"}
    );
    deps.onProgress?.(Object.freeze({
     event:"gutenberg-rsync-content-rejected",
     sourceId:source.sourceId,
     mirror:rsyncFile.mirror,
     errorCode:"SOURCE_FORMAT_INVALID",
     transportErrorCode:"SOURCE_ENCODING_INVALID",
     fallback:"pinned-official-https-mirrors"
    }));
   }
   if(text!==null){
    let rsyncHeaderValid=true;
    try{
     verifyRuntime30GutenbergTextHeader(source,text);
    }catch(error){
     // Exact-ID files may still contain stale metadata or malformed content.
     // Reject only this candidate; never relax title, author, language, ID or rights.
     if(!["SOURCE_METADATA_MISMATCH","SOURCE_FORMAT_INVALID","SOURCE_LICENSE_UNVERIFIED"].includes(error?.code))throw error;
     rsyncHeaderValid=false;
     if(error.code==="SOURCE_METADATA_MISMATCH")lastMetadataMismatch=error;
     else if(error.code==="SOURCE_LICENSE_UNVERIFIED")lastLicenseError=error;
     else lastFormatInvalid=error;
     deps.onProgress?.(Object.freeze({
      event:"gutenberg-rsync-content-rejected",
      sourceId:source.sourceId,
      mirror:rsyncFile.mirror,
      errorCode:error.code,
      fallback:"pinned-official-https-mirrors"
     }));
    }
    if(rsyncHeaderValid){
     deps.onProgress?.(Object.freeze({event:"gutenberg-rsync-acquisition-completed",sourceId:source.sourceId,mirror:rsyncFile.mirror,filename:rsyncFile.filename}));
     return {bytes:rsyncFile.bytes,text,sourceUrl:rsyncFile.sourceUrl,acquisitionRoute:rsyncFile.acquisitionRoute};
    }
   }
  }
 }else{
  deps.onProgress?.(Object.freeze({event:"gutenberg-rsync-acquisition-skipped",sourceId:source.sourceId,reason:"explicitly-disabled-by-caller"}));
 }
 const boundedRetry={...deps,maxAttempts:2,requestTimeoutMs:12000};
 const candidates=[
  {mirror:"odu",url:resolveRuntime30GutenbergMirrorUrl(source),route:"project-gutenberg-odu-official-mirror"},
  {mirror:"waterloo",url:resolveRuntime30GutenbergWaterlooMirrorUrl(source),route:"project-gutenberg-waterloo-official-mirror"},
  {mirror:"xmission-main",url:resolveRuntime30GutenbergXmissionMirrorUrl(source,"0"),route:"project-gutenberg-xmission-official-mirror"},
  {mirror:"xmission-legacy",url:resolveRuntime30GutenbergXmissionMirrorUrl(source,"8"),route:"project-gutenberg-xmission-legacy-text-mirror"},
  {mirror:"pglaf",url:resolveRuntime30GutenbergFallbackMirrorUrl(source),route:"project-gutenberg-pglaf-official-mirror-fallback"},
  // Last resort: the exact owner-pinned direct text file from this allowlist entry.
  // This is not the catalog page; all normal HTTPS, UTF-8, header and rights checks remain.
  {mirror:"owner-pinned-source",url:source.sourceUrl,route:"project-gutenberg-owner-pinned-source-text",canonicalSource:true}
 ];
 let file=null,sourceUrl=null,acquisitionRoute=null;
 for(const candidate of candidates){
  const progressPrefix=candidate.canonicalSource?"gutenberg-canonical-source":"gutenberg-https-mirror";
  try{
   deps.onProgress?.(Object.freeze({event:progressPrefix+"-started",sourceId:source.sourceId,mirror:candidate.mirror}));
   const candidateFile=await gutenbergMirrorRequestQueue("https:"+new URL(candidate.url).hostname,()=>getText(
    candidate.url,source.sourceId+" official "+candidate.mirror+" mirror fallback",12*1024*1024,boundedRetry
   ));
   try{
    verifyRuntime30GutenbergTextHeader(source,candidateFile.text);
   }catch(error){
    // A valid HTTPS response can still contain truncated/wrong work data.
    // Reject only the candidate and try the next pinned official mirror.
    const validationCode=error?.code;
    if(!["SOURCE_METADATA_MISMATCH","SOURCE_FORMAT_INVALID","SOURCE_LICENSE_UNVERIFIED"].includes(validationCode))throw error;
    if(validationCode==="SOURCE_METADATA_MISMATCH")lastMetadataMismatch=error;
    else if(validationCode==="SOURCE_LICENSE_UNVERIFIED")lastLicenseError=error;
    else lastFormatInvalid=error;
    deps.onProgress?.(Object.freeze({
     event:progressPrefix+"-content-rejected",
     sourceId:source.sourceId,
     mirror:candidate.mirror,
     errorCode:validationCode
    }));
    continue;
   }
   file=candidateFile;
   sourceUrl=candidate.url;
   acquisitionRoute=candidate.route;
   break;
  }catch(error){
   if(error?.code==="SOURCE_HTTP_404"&&candidate.mirror.startsWith("xmission-")){
    deps.onProgress?.(Object.freeze({
     event:progressPrefix+"-file-not-found",sourceId:source.sourceId,mirror:candidate.mirror,
     errorCode:"SOURCE_HTTP_404"
    }));
    continue;
   }
   if(error?.code==="SOURCE_ENCODING_INVALID"){
    // TextDecoder rejected this mirror's bytes. Treat them as an invalid
    // candidate and continue; if every official mirror is malformed the
    // work is quarantined as SOURCE_FORMAT_INVALID by the batch coordinator.
    lastFormatInvalid=Object.assign(
     new Error("Official Project Gutenberg "+candidate.mirror+" mirror returned non-UTF-8 text."),
     {code:"SOURCE_FORMAT_INVALID"}
    );
    deps.onProgress?.(Object.freeze({
     event:progressPrefix+"-content-rejected",
     sourceId:source.sourceId,
     mirror:candidate.mirror,
     errorCode:"SOURCE_FORMAT_INVALID",
     transportErrorCode:"SOURCE_ENCODING_INVALID"
    }));
    continue;
   }
   if(!isRetryableGutenbergEndpointError(error))throw error;
   lastRetryableError=error;
   if(acquisitionFallbackReason===undefined)acquisitionFallbackReason=String(error?.code??"SOURCE_NETWORK_RETRIES_EXHAUSTED");
   deps.onProgress?.(Object.freeze({
    event:progressPrefix+"-failed",
    sourceId:source.sourceId,
    mirror:candidate.mirror,
    errorCode:String(error?.code??"SOURCE_NETWORK_RETRIES_EXHAUSTED")
   }));
  }
 }
 if(!file)throw lastLicenseError??lastMetadataMismatch??lastFormatInvalid??lastRetryableError??Object.assign(new Error("All registered official Project Gutenberg mirrors failed."),{code:"SOURCE_NETWORK_RETRIES_EXHAUSTED"});
 // The selected mirror was validated against the exact authorized work above.
 return {...file,sourceUrl,acquisitionRoute,...(acquisitionFallbackReason===undefined?{}:{acquisitionFallbackReason})};
}

export function verifyRuntime30GutenbergTextHeader(source,text){
 if(!source||source.sourceType!=="project-gutenberg"||typeof text!=="string"){
  fail("Project Gutenberg header validation requires a pinned source and text.","SOURCE_METADATA_MISMATCH");
 }
 const start=/\*{3}\s*START OF (?:THE )?PROJECT GUTENBERG EBOOK/iu.exec(text);
 if(!start||start.index>40000)fail("Project Gutenberg start marker is missing from the bounded metadata header.","SOURCE_FORMAT_INVALID");
 const header=text.slice(0,start.index);
 const field=name=>new RegExp("^"+name+":[ \\t]*(.+)$","imu").exec(header)?.[1]?.trim()??"";
 const creatorField=source.creatorMetadataField??"Author";
 if(!["Author","Compiler"].includes(creatorField))fail("Unsupported Project Gutenberg creator metadata field.","SOURCE_METADATA_MISMATCH");
 const creatorMatch=new RegExp("^"+creatorField+":[ \\t]*(.+(?:\\r?\\n[ \\t]+[^\\r\\n]+)*)","imu").exec(header);
 const title=field("Title");
 const author=(creatorMatch?.[1]??"").replace(/\r?\n[ \t]+/gu," ").trim();
 const language=field("Language");
 const translator=field("Translator");
 const ebookNumber=/\[eBook\s*#(\d+)\]/iu.exec(header)?.[1]??"";
 const normalize=value=>String(value).normalize("NFC").replace(/\s+/gu," ").trim().toLocaleLowerCase("und");
 if(normalize(title)!==normalize(source.title)||
    !authorIdentityMatches(author,source.author)||
    normalize(language)!==normalize(source.expectedLanguage)||
    Number(ebookNumber)!==source.ebookId){
  fail("Mirrored Project Gutenberg text header does not match the exact authorized title, creator field, language and ebook ID.","SOURCE_METADATA_MISMATCH");
 }
 if(source.translator!==undefined&&normalize(translator)!==normalize(source.translator)){
  fail("Mirrored Project Gutenberg text header does not identify the exact authorized translator.","SOURCE_METADATA_MISMATCH");
 }
 if(source.translatorGrantStatement!==undefined){
  const grantWindow=text.slice(start.index+start[0].length,Math.min(text.length,start.index+start[0].length+4000));
  if(!source.translator||!normalize(grantWindow).includes(normalize(source.translatorGrantStatement))){
   fail("Mirrored Project Gutenberg text is missing the exact translator's public-domain grant.","SOURCE_LICENSE_UNVERIFIED");
  }
 }
 if(!/This eBook is for the use of anyone anywhere in the United States/iu.test(header)||
    !/Project Gutenberg License/iu.test(header)){
  fail("Mirrored Project Gutenberg text is missing the expected rights/redistribution notice.","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({
  title,author,language,ebookId:Number(ebookNumber),
  ...(source.translator===undefined?{}:{translator}),
  ...(source.translatorGrantStatement===undefined?{}:{translatorPublicDomainGrantVerified:true})
 });
}

function safeUrl(value){
 let url;try{url=new URL(value);}catch{fail("Invalid source URL.","SOURCE_URL_INVALID");}
 const allowlisted=HOSTS.has(url.hostname)||EXACT_APPROVED_HTTPS_URLS.has(url.href);
 if(url.protocol!=="https:"||!allowlisted||url.username||url.password)fail("Source host is not allowlisted: "+url.hostname,"SOURCE_HOST_NOT_ALLOWLISTED");
}
export function assertRuntime30SourceUrlAllowlisted(value){
 safeUrl(value);
 return true;
}
function validateRuntime30GutenbergMirrorUrl(sourceUrl){
  safeUrl(sourceUrl);
  const url=new URL(sourceUrl);
  let ebookId=null;
  if(url.hostname==="mirror.cs.odu.edu"||url.hostname==="mirror.csclub.uwaterloo.ca"||url.hostname==="mirrors.xmission.com"){
    const mainCollection=url.pathname.match(/^\/gutenberg\/(\d)\/(\d)\/(\d)\/(\d)\/(\d+)\/((?:pg)?(\d+)(?:-[0-9]+)?\.txt(?:\.utf-8)?)$/u);
    if(mainCollection){
      const id=mainCollection[5],fileId=mainCollection[7];
      const expectedDigits=String(Number(id)).padStart(4,"0").slice(0,4);
      const observedDigits=mainCollection.slice(1,5).join("");
      if(id===fileId&&observedDigits===expectedDigits)ebookId=Number(id);
    }
  }else if(url.hostname==="gutenberg.pglaf.org"||url.hostname==="www.gutenberg.org"||url.hostname==="gutenberg.org"){
    const generatedCollection=url.pathname.match(/^\/cache\/epub\/(\d+)\/pg(\d+)\.txt$/u);
    if(generatedCollection&&generatedCollection[1]===generatedCollection[2])ebookId=Number(generatedCollection[1]);
  }
  if(!Number.isSafeInteger(ebookId)||ebookId<1){
    fail("Project Gutenberg curl fallback requires the exact HTTPS text-file path on an approved mirror.","SOURCE_HOST_NOT_ALLOWLISTED");
  }
  return {hostname:url.hostname,ebookId};
}
/** HTTPS-only curl fallback for the two individually approved Project Gutenberg mirrors. */
export function createRuntime30GutenbergMirrorCurlArguments(sourceUrl,outputPath,maxBytes){
 validateRuntime30GutenbergMirrorUrl(sourceUrl);
 if(typeof outputPath!=="string"||outputPath.length===0||
    !Number.isSafeInteger(maxBytes)||maxBytes<1){
  fail("Project Gutenberg mirror fallback output path and byte limit are required.","SOURCE_ARGUMENT_INVALID");
 }
 return [
  "--fail","--location","--max-redirs","5","--connect-timeout","10","--max-time","30",
  // Keep curl's retry policy bounded to transient failures; explicitly retry
  // connection refusal without retrying arbitrary permanent HTTP/transfer errors.
  "--retry","3","--retry-connrefused","--retry-delay","1","--retry-max-time","90",
  "--max-filesize",String(maxBytes),
  "--proto","=https","--proto-redir","=https","--silent","--show-error",
  "--output",outputPath,"--write-out","%{url_effective}",sourceUrl
 ];
}

/** Build the pinned-host fallback command with bounded transient HTTP retries. */
export function createWikimediaCurlArguments(sourceUrl,outputPath,maxBytes){
 safeUrl(sourceUrl);
 if(new URL(sourceUrl).hostname!=="upload.wikimedia.org")fail("Wikimedia fallback requires the pinned upload host.","SOURCE_HOST_NOT_ALLOWLISTED");
 if(typeof outputPath!=="string"||outputPath.length===0||!Number.isSafeInteger(maxBytes)||maxBytes<1)fail("Wikimedia fallback output path and byte limit are required.","SOURCE_ARGUMENT_INVALID");
 return [
  "--fail","--location","--max-redirs","5","--max-time",String(maxBytes>20*1024*1024?120:30),
  "--retry","6","--retry-delay","2","--retry-max-time",String(maxBytes>20*1024*1024?600:180),
  "--max-filesize",String(maxBytes),"--proto","=https","--proto-redir","=https",
  "--silent","--show-error","--output",outputPath,"--write-out","%{url_effective}",sourceUrl
 ];
}

/** Parse an upstream Retry-After value without allowing unbounded waits. */
export function resolveRetryAfterMilliseconds(value,now=Date.now(),maximum=60000){
 if(typeof value!=="string"||!Number.isFinite(now)||!Number.isSafeInteger(maximum)||maximum<0)return null;
 const normalized=value.trim();
 if(!normalized)return null;
 let requested;
 if(/^\d+(?:\.\d+)?$/u.test(normalized)){
  requested=Number(normalized)*1000;
 }else if(/^[+-]\d+(?:\.\d+)?$/u.test(normalized)){
  return null;
 }else{
  const timestamp=Date.parse(normalized);
  if(!Number.isFinite(timestamp))return null;
  requested=Math.max(0,timestamp-now);
 }
 if(!Number.isFinite(requested))return null;
 return Math.min(maximum,Math.max(0,Math.ceil(requested)));
}

export async function getBytes(url,label,max=12*1024*1024,deps={}){
 const externalSignal=deps.signal;
 const urduTransport=RUNTIME30_URDU_SCAN_TRANSPORT_FALLBACKS.get(label);
 const urduFallbackEligible=Boolean(urduTransport && url===urduTransport.canonicalSourceUrl &&
  deps.runtime30UrduTransportFallbackFor!==label);
 // Internet Archive is not a global source host. Permit only the exact
 // item/file download URL during this source's internally initiated fallback.
 const isPinnedUrduArchiveDownload=value=>{
  if(deps.runtime30UrduTransportFallbackFor!==label ||
     !urduTransport?.archiveIdentifier || !urduTransport?.archiveFilename ||
     typeof urduTransport.fallbackUrl!=="string") return false;
  let parsed,expected;
  try{parsed=new URL(value);expected=new URL(urduTransport.fallbackUrl);}catch{return false;}
  return expected.protocol==="https:" && expected.hostname==="archive.org" &&
   expected.pathname==="/download/"+urduTransport.archiveIdentifier+"/"+urduTransport.archiveFilename &&
   expected.search==="" && expected.hash==="" &&
   parsed.href===expected.href && parsed.protocol==="https:" &&
   parsed.hostname==="archive.org" && !parsed.username && !parsed.password &&
   parsed.port==="" && parsed.search==="" && parsed.hash==="";
 };
 if(!isPinnedUrduArchiveDownload(url))safeUrl(url);
 const isPinnedUrduArchiveStorage=value=>{
  if(deps.runtime30UrduTransportFallbackFor!==label ||
     !urduTransport?.archiveIdentifier || !urduTransport?.archiveFilename) return false;
  let parsed;
  try{parsed=new URL(value);}catch{return false;}
  const parts=parsed.pathname.split("/");
  const hostDigits=parsed.hostname.startsWith("ia")&&parsed.hostname.endsWith(".us.archive.org")
   ?parsed.hostname.slice(2,-".us.archive.org".length):"";
  const bucketDigits=parts[1]??"";
  const digitsOnly=value=>value.length>0&&[...value].every(character=>character>="0"&&character<="9");
  return parsed.protocol==="https:" && digitsOnly(hostDigits) &&
   !parsed.username && !parsed.password && parsed.port==="" &&
   digitsOnly(bucketDigits) && parts.length===5 && parts[2]==="items" &&
   parts[3]===urduTransport.archiveIdentifier && parts[4]===urduTransport.archiveFilename &&
   parsed.search==="" && parsed.hash==="";
 };
 const scopedSafeUrl=value=>{
  if(isPinnedUrduArchiveDownload(value)||isPinnedUrduArchiveStorage(value))return;
  safeUrl(value);
 };
 const throwIfAborted=()=>{
  if(externalSignal?.aborted)throw Object.assign(new Error(label+" acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"});
 };
 throwIfAborted();
 const sourceUrl=new URL(url);
 // These approved scans have returned intermittent upload-CDN 404s to
 // Node fetch even while their Commons originals remain available. Allow one
 // pinned-host curl fallback; all PDF identity/hash checks still run later.
 const pinnedWikimedia404Fallback=sourceUrl.hostname==="upload.wikimedia.org"&&
  (label==="commons-ta-panchathanthiram-1898"||label==="commons-th-private-international-law-1936"||urduFallbackEligible);
 let observedPinnedWikimedia404=false;
 const fetchImpl=deps.fetchImpl??fetch;
 const sleep=deps.sleepImpl??((milliseconds,signal)=>new Promise((resolve,reject)=>{
  if(signal?.aborted){
   reject(Object.assign(new Error(label+" acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"}));
   return;
  }
  const timer=setTimeout(()=>{
   signal?.removeEventListener("abort",onAbort);
   resolve();
  },milliseconds);
  const onAbort=()=>{
   clearTimeout(timer);
   reject(Object.assign(new Error(label+" acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"}));
  };
  signal?.addEventListener("abort",onAbort,{once:true});
 }));
 let lastNetworkError=null;
 // A complete 30-language acquisition is expensive; tolerate brief upstream
 // outages without weakening source, licence, redirect or hash validation.
 // Eight bounded attempts tolerate rate limiting from large public archives.
 // Retry-After is honored up to 60 seconds; exponential fallback remains bounded.
 const maxAttempts=deps.maxAttempts??8;
 const requestTimeoutMs=deps.requestTimeoutMs??(max>20*1024*1024?120000:30000);
 if(!Number.isSafeInteger(maxAttempts)||maxAttempts<1||maxAttempts>8||
    !Number.isSafeInteger(requestTimeoutMs)||requestTimeoutMs<5000||requestTimeoutMs>120000){
  fail("Network retry attempts or request timeout are outside the bounded acquisition policy.","SOURCE_ARGUMENT_INVALID");
 }
 for(let attempt=0;attempt<maxAttempts;attempt++){
  throwIfAborted();
  let response,requestUrl=sourceUrl.href;
  try{
   for(let redirectCount=0;redirectCount<=5;redirectCount++){
    scopedSafeUrl(requestUrl);
    throwIfAborted();
    const timeoutSignal=AbortSignal.timeout(requestTimeoutMs);
    const requestSignal=externalSignal?AbortSignal.any([externalSignal,timeoutSignal]):timeoutSignal;
    response=await fetchImpl(requestUrl,{redirect:"manual",signal:requestSignal,headers:{accept:"*/*","user-agent":"MotorLiterario-RUNTIME30-test-validation/1.0"}});
    if(![301,302,303,307,308].includes(response.status))break;
    if(redirectCount===5)fail(label+" exceeded the five-redirect limit.","SOURCE_REDIRECT_INVALID");
    const location=response.headers?.get?.("location");
    if(typeof location!=="string"||location.length===0)fail(label+" redirect omitted its Location header.","SOURCE_REDIRECT_INVALID");
    let nextUrl;
    try{nextUrl=new URL(location,requestUrl).href;}catch{fail(label+" redirect URL is invalid.","SOURCE_REDIRECT_INVALID");}
    scopedSafeUrl(nextUrl);
    requestUrl=nextUrl;
   }
  }catch(error){
   // fetch() may reject with the AbortSignal.reason supplied by a sibling source
   // worker. Check the shared cancellation signal first so a cancelled source
   // cannot impersonate the original permanent failure in the acquisition pool.
   if(externalSignal?.aborted)throw Object.assign(new Error(label+" acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"});
   if(error?.code&&String(error.code).startsWith("SOURCE_"))throw error;
   lastNetworkError=error;
   if(attempt===maxAttempts-1)break;
   await sleep(Math.min(500*(2**attempt),10000),externalSignal);
   throwIfAborted();
   continue;
  }
  if(!response.ok){
   if(response.status===404&&pinnedWikimedia404Fallback){
    observedPinnedWikimedia404=true;
    lastNetworkError=Object.assign(new Error(label+" received an upstream Wikimedia HTTP 404 response."),{code:"SOURCE_HTTP_404"});
    break;
   }
   const retryable=response.status===408||response.status===425||response.status===429||response.status>=500;
   if(retryable&&sourceUrl.hostname==="upload.wikimedia.org"&&response.status===429){
    // Wikimedia CDN rate limits can persist for every Node fetch retry. Hand off
    // this exact pinned upload URL to the already bounded HTTPS curl fallback
    // rather than spending the full retry window before using it.
    lastNetworkError=Object.assign(new Error(label+" Wikimedia HTTP 429 rate limit."),{code:"SOURCE_HTTP_429"});
    break;
   }
   if(retryable&&attempt<maxAttempts-1){
    await sleep(resolveRetryAfterMilliseconds(response.headers?.get?.("retry-after")) ?? Math.min(250*(2**attempt),30000),externalSignal);
    throwIfAborted();
    continue;
   }
   fail(label+" HTTP "+response.status,"SOURCE_HTTP_"+response.status);
  }
  scopedSafeUrl(response.url||requestUrl);
  if(new URL(response.url||requestUrl).href!==new URL(requestUrl).href)fail(label+" final response URL differs from the validated redirect chain.","SOURCE_REDIRECT_INVALID");
  if(typeof deps.validateResponse==="function"){
   const accepted=await deps.validateResponse(Object.freeze({
    status:response.status,url:response.url||requestUrl,headers:response.headers
   }));
   if(accepted!==true)fail(label+" response metadata was not explicitly accepted.","SOURCE_RESPONSE_VALIDATION_FAILED");
  }
  let bytes;
  try{bytes=new Uint8Array(await response.arrayBuffer());}
  catch(error){
   if(externalSignal?.aborted)throw Object.assign(new Error(label+" acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"});
   lastNetworkError=error;
   if(attempt===maxAttempts-1)break;
   await sleep(250*(2**attempt),externalSignal);
   throwIfAborted();
   continue;
  }
  if(!bytes.length||bytes.length>max)fail(label+" size invalid.","SOURCE_SIZE_INVALID");
  return bytes;
 }
 throwIfAborted();
 // Wikimedia's pinned upload host has intermittent Node fetch/TLS failures in hosted runners.
 // Project Gutenberg mirror hosts may reject Node's fetch/TLS stack in hosted runners.
 // Retry the exact pinned HTTPS text URL with curl; require the same approved host,
 // the same ebook ID, a bounded response size and private temporary-file cleanup.
 if(["mirror.cs.odu.edu","mirror.csclub.uwaterloo.ca","mirrors.xmission.com","gutenberg.pglaf.org","www.gutenberg.org"].includes(new URL(url).hostname)){
  let temporaryDirectory=null;
  try{
   let bytes,finalUrl;
   if(typeof deps.runtime30GutenbergCurlImpl==="function"){
    const result=await deps.runtime30GutenbergCurlImpl(sourceUrl.href,max,externalSignal);
    bytes=result?.bytes;
    finalUrl=result?.finalUrl;
   }else{
    temporaryDirectory=await mkdtemp(path.join(tmpdir(),"runtime30-gutenberg-"));
    await chmod(temporaryDirectory,0o700);
    const outputPath=path.join(temporaryDirectory,"source.txt");
    const response=await execFile("curl",createRuntime30GutenbergMirrorCurlArguments(sourceUrl.href,outputPath,max),{
     encoding:"utf8",maxBuffer:100000,signal:externalSignal
    });
    finalUrl=String(response.stdout??"").trim();
    bytes=await readFile(outputPath);
   }
   if(typeof finalUrl!=="string"||finalUrl.length===0){
    fail(label+" Project Gutenberg curl fallback did not report its final URL.","SOURCE_REDIRECT_INVALID");
   }
   const expected=validateRuntime30GutenbergMirrorUrl(sourceUrl.href);
   const observed=validateRuntime30GutenbergMirrorUrl(finalUrl);
   if(observed.hostname!==expected.hostname||observed.ebookId!==expected.ebookId){
    fail(label+" Project Gutenberg curl fallback changed the approved mirror host or ebook ID.","SOURCE_REDIRECT_INVALID");
   }
   if(!(bytes instanceof Uint8Array))fail(label+" Project Gutenberg curl fallback did not return bytes.","SOURCE_BYTES_INVALID");
   const fallbackBytes=new Uint8Array(bytes);
   if(fallbackBytes.length===0||fallbackBytes.length>max){
    fail(label+" Project Gutenberg curl fallback size invalid.","SOURCE_SIZE_INVALID");
   }
   return fallbackBytes;
  }catch(error){
   if(error?.code&&String(error.code).startsWith("SOURCE_"))throw error;
   if(externalSignal?.aborted){
    throw Object.assign(new Error(label+" acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"});
   }
   lastNetworkError=error;
  }finally{
   if(temporaryDirectory)await rm(temporaryDirectory,{recursive:true,force:true});
  }
 }

 // Fall back only for this exact host; enforce HTTPS-only redirects, a byte cap,
 // final-host identity and private temporary-file cleanup.
 if(new URL(url).hostname==="upload.wikimedia.org"&&
  (lastNetworkError!==null||observedPinnedWikimedia404)){
  let temporaryDirectory=null;
  try{
   let bytes,finalUrl;
   if(typeof deps.wikimediaCurlImpl==="function"){
    const result=await deps.wikimediaCurlImpl(sourceUrl.href,max,externalSignal);
    bytes=result?.bytes;
    finalUrl=result?.finalUrl;
   }else{
    temporaryDirectory=await mkdtemp(path.join(tmpdir(),"runtime30-wikimedia-"));
    await chmod(temporaryDirectory,0o700);
    const outputPath=path.join(temporaryDirectory,"source.bin");
    const response=await execFile("curl",createWikimediaCurlArguments(sourceUrl.href,outputPath,max),{encoding:"utf8",maxBuffer:100000,signal:externalSignal});
    finalUrl=String(response.stdout??"").trim();
    bytes=await readFile(outputPath);
   }
   if(typeof finalUrl!=="string"||finalUrl.length===0)fail(label+" Wikimedia fallback did not report its final URL.","SOURCE_REDIRECT_INVALID");
   safeUrl(finalUrl);
   if(new URL(finalUrl).hostname!==new URL(url).hostname)fail(label+" Wikimedia fallback redirected to an unexpected host.","SOURCE_REDIRECT_INVALID");
   if(!(bytes instanceof Uint8Array))fail(label+" Wikimedia fallback did not return bytes.","SOURCE_BYTES_INVALID");
   const fallbackBytes=new Uint8Array(bytes);
   if(fallbackBytes.length===0||fallbackBytes.length>max)fail(label+" Wikimedia fallback size invalid.","SOURCE_SIZE_INVALID");
   return fallbackBytes;
  }catch(error){
   if(error?.code&&String(error.code).startsWith("SOURCE_"))throw error;
   if(externalSignal?.aborted)throw Object.assign(new Error(label+" acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"});
   lastNetworkError=error;
  }finally{
   if(temporaryDirectory)await rm(temporaryDirectory,{recursive:true,force:true});
  }
 }
 if(urduFallbackEligible){
  throwIfAborted();
  try{
   try{deps.onProgress?.(Object.freeze({event:"urdu-scan-exact-mirror-fallback-started",sourceId:label}));}catch{}
   const fallbackBytes=await getBytes(urduTransport.fallbackUrl,label,max,{
    ...deps,runtime30UrduTransportFallbackFor:label
   });
   try{deps.onProgress?.(Object.freeze({
    event:"urdu-scan-exact-mirror-fallback-completed",sourceId:label,bytes:fallbackBytes.length
   }));}catch{}
   return fallbackBytes;
  }catch(error){
   if(externalSignal?.aborted){
    throw Object.assign(new Error(label+" acquisition cancelled."),{code:"SOURCE_ACQUISITION_ABORTED"});
   }
   if(error?.code&&String(error.code).startsWith("SOURCE_"))throw error;
   lastNetworkError=error;
  }
 }
 if(observedPinnedWikimedia404)fail(label+" remains unavailable after the pinned-host Wikimedia and exact-work mirror fallbacks.","SOURCE_HTTP_404");
 fail(label+" network acquisition failed after "+maxAttempts+" bounded attempts and any exact-work mirror fallback: "+String(lastNetworkError?.name??"network error"),"SOURCE_NETWORK_RETRIES_EXHAUSTED");
}
/**
 * Decode source text as strict UTF-8 by default. Two exact German §64 URLs may
 * use Windows-1252 only when the expected legal wording is present. The exact
 * official Brazilian Copyright Law URL has a separate Windows-1252 exception
 * guarded by its Article 41 post-death term and sole-paragraph posthumous-work
 * wording. No other path or URL on either legal host gets a legacy exception.
 */
export function decodeRuntime30ApprovedSourceText(url,bytes,label="Source"){
 if(!(bytes instanceof Uint8Array))fail(label+" bytes must be Uint8Array.","SOURCE_ENCODING_INVALID");
 let canonical;
 try{canonical=new URL(url).href;}
 catch{fail(label+" URL is invalid.","SOURCE_URL_INVALID");}
 const germanLaw=canonical==="https://www.gesetze-im-internet.de/urhg/__64.html"||
  canonical==="https://www.gesetze-im-internet.de/urhg/BJNR012730965.html";
 const brazilianLaw=canonical==="https://www.planalto.gov.br/ccivil_03/leis/l9610.htm";
 let decoded,windows1252Fallback=false;
 try{
  decoded=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
 }catch{
  if(!germanLaw&&!brazilianLaw)fail(label+" is not UTF-8.","SOURCE_ENCODING_INVALID");
  try{
   decoded=new TextDecoder("windows-1252",{fatal:true}).decode(bytes);
   windows1252Fallback=true;
  }catch{fail(label+" is not valid Windows-1252.","SOURCE_ENCODING_INVALID");}
 }
 const normalizeLegalText=text=>htmlText(text)
  .replace(/&sect;/giu,"§")
  .replace(/&#(?:x([0-9a-f]{1,6})|([0-9]{1,7}));/giu,(match,hex,decimal)=>{
   const code=Number.parseInt(hex??decimal,hex?16:10);
   return Number.isSafeInteger(code)&&code>=0&&code<=0x10ffff&&
    !(code>=0xd800&&code<=0xdfff)?String.fromCodePoint(code):match;
  })
  .normalize("NFKC");
 // The German statute is checked semantically for both UTF-8 and its
 // narrowly allowlisted Windows-1252 fallback.
 if(germanLaw){
  const legalText=normalizeLegalText(decoded);
  const hasSection64=/§\s*64\b/iu.test(legalText);
  const hasLifeTerm=/(?:siebzig|70)\s+Jahre\s+nach\s+dem\s+Tode\s+des\s+Urhebers/iu.test(legalText);
  if(!hasSection64||!hasLifeTerm){
   fail(label+" does not contain §64 and its seventy-years-after-death rule.","SOURCE_ENCODING_INVALID");
  }
 // Preserve the legacy strict Windows-1252 exception for Brazil, which is
 // followed by the dedicated full Articles 41/42 verifier on UTF-8 responses.
 }else if(brazilianLaw&&windows1252Fallback){
  const legalText=normalizeLegalText(decoded);
  if(!/Art\.\s*41\b/iu.test(legalText)||
     !/setenta\s+anos/iu.test(legalText)||
     !/falecimento/iu.test(legalText)||
     !/Parágrafo\s+único/iu.test(legalText)||
     !/obras\s+póstumas/iu.test(legalText)){
   fail(label+" does not contain the exact Brazilian Article 41 post-death and posthumous-work wording.","SOURCE_ENCODING_INVALID");
  }
 }
 return decoded;
}
async function getText(url,label,max=12*1024*1024,deps={}){
 const bytes=await getBytes(url,label,max,deps);
 const text=decodeRuntime30ApprovedSourceText(url,bytes,label);
 return {bytes,text};
}
function htmlText(v){return String(v).replace(/<script\b[\s\S]*?<\/script>/giu," ").replace(/<style\b[\s\S]*?<\/style>/giu," ").replace(/<[^>]+>/gu," ").replace(/&nbsp;/giu," ").replace(/&amp;/giu,"&").replace(/&quot;/giu,'"').replace(/&#39;|&apos;/giu,"'").replace(/&lt;/giu,"<").replace(/&gt;/giu,">").replace(/\s+/gu," ").trim();}
export function stripMarkdownFrontmatter(v){return String(v).replace(/^\uFEFF/u,"").replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n)?/u,"").replace(/<!--[\s\S]*?-->/gu," ").replace(/!\[[^\]]*\]\([^)]+\)/gu," ").replace(/\[([^\]]+)\]\([^)]+\)/gu,"$1").replace(/^#{1,6}\s*/gmu,"").replace(/^\s*[-*_]{3,}\s*$/gmu," ").replace(/(?:\*\*|__|[*_])/gu,"").replace(/[ \t]+/gu," ").replace(/\n{3,}/gu,"\n\n").trim();}
export function stripProjectGutenberg(v){const s=String(v).replace(/^\uFEFF/u,"");const start=/\*{3}\s*START OF (?:THE )?PROJECT GUTENBERG EBOOK[^\n]*\*{3}/iu.exec(s);if(!start)fail("Gutenberg start marker missing.","SOURCE_FORMAT_INVALID");const body=s.slice(start.index+start[0].length);const end=/\*{3}\s*END OF (?:THE )?PROJECT GUTENBERG EBOOK/iu.exec(body);if(!end)fail("Gutenberg end marker missing.","SOURCE_FORMAT_INVALID");return body.slice(0,end.index).trim();}
export function resolveRuntime30BalancedSourceSampleBudget(maxCodePoints,sourceCount){
 if(!Number.isSafeInteger(maxCodePoints)||maxCodePoints<MIN||maxCodePoints>500000||
    !Number.isSafeInteger(sourceCount)||sourceCount<1||sourceCount>10000){
  fail("Balanced source sampling requires a valid per-language budget and source count.","INVALID_ARGUMENT");
 }
 return Math.max(MIN_SOURCE_SAMPLE,Math.ceil(maxCodePoints/sourceCount));
}
export function sampleTextEvenly(value,max=DEFAULT_MAX,minimum=MIN){
 if(!Number.isSafeInteger(max)||max<MIN_SOURCE_SAMPLE||!Number.isSafeInteger(minimum)||
    minimum<MIN_SOURCE_SAMPLE||minimum>max)fail("Sample size is invalid.","INVALID_ARGUMENT");
 const source=String(value).replace(/\u0000/gu,"").trim();
 let totalPoints=0;
 for(const point of source){void point;totalPoints++;}
 if(totalPoints<=max)return source;
 const windows=8,contentBudget=max-(windows-1),baseWindowSize=Math.floor(contentBudget/windows),remainder=contentBudget%windows,gapBudget=totalPoints-contentBudget,ranges=[];
 let consumed=0;
 for(let i=0;i<windows;i++){
  const windowSize=baseWindowSize+(i<remainder?1:0);
  const distributedGap=Math.floor(i*gapBudget/(windows-1));
  const start=consumed+distributedGap;
  ranges.push([start,start+windowSize]);
  consumed+=windowSize;
 }
 const sample=[],parts=[];
 let pointIndex=0,rangeIndex=0;
 for(const point of source){
  const [start,end]=ranges[rangeIndex];
  if(pointIndex>=start&&pointIndex<end)parts.push(point);
  if(pointIndex+1===end&&rangeIndex<windows-1){
   sample.push(parts.join(""));
   parts.length=0;
   rangeIndex++;
  }
  pointIndex++;
 }
 sample.push(parts.join(""));
 return sample.join("\n");
}
/**
 * Sample a line-oriented Common Voice sentence collector without cutting
 * sentence records at arbitrary code-point offsets. The deterministic
 * midpoint grid covers the complete sorted file while respecting the same
 * per-source code-point budget used by the other corpus families.
 */
export function sampleRuntime30SentenceLinesEvenly(value,max=DEFAULT_MAX,minimum=MIN_SOURCE_SAMPLE){
 if(!Number.isSafeInteger(max)||max<1||!Number.isSafeInteger(minimum)||minimum<1||minimum>max){
  fail("Sentence-line sample size is invalid.","INVALID_ARGUMENT");
 }
 const normalized=String(value).replace(/\u0000/gu,"").replace(/\r\n?/gu,"\n");
 const lines=normalized.split("\n").filter(line=>line.trim().length>0);
 if(lines.length===0)fail("Sentence-line source contains no non-empty records.","SOURCE_TEXT_TOO_SHORT");
 const lengths=lines.map(codePointLength);
 const contentPoints=lengths.reduce((sum,points)=>sum+points,0);
 const fullPoints=contentPoints+Math.max(0,lines.length-1);
 if(fullPoints<=max){
  const full=lines.join("\n");
  if(codePointLength(full)<minimum)fail("Sentence-line source is below the minimum sample size.","SOURCE_TEXT_TOO_SHORT");
  return full;
 }

 // Use equal source-position buckets. Within each bucket, examine complete
 // sentence records nearest its midpoint and fill only the bucket's fixed
 // code-point allowance. If long sentences make the first layout too sparse,
 // halve the bucket count and retry; this reallocates capacity without
 // clustering all selected examples at the beginning of the corpus.
 let bucketCount=Math.max(1,Math.min(lines.length,Math.floor((max+1)/(fullPoints/lines.length))));
 while(true){
  const bucketBudget=Math.floor((max-(bucketCount-1))/bucketCount);
  const selected=[];
  for(let bucket=0;bucket<bucketCount;bucket++){
   const start=Math.floor(bucket*lines.length/bucketCount);
   const end=Math.floor((bucket+1)*lines.length/bucketCount);
   let left=Math.floor((start+end-1)/2);
   let right=left+1;
   let chooseLeft=true;
   let usedInBucket=0;
   const bucketItems=[];
   while(left>=start||right<end){
    let sourceIndex;
    if(left>=start&&right<end){
     if(chooseLeft)sourceIndex=left--;
     else sourceIndex=right++;
     chooseLeft=!chooseLeft;
    }else if(left>=start){
     sourceIndex=left--;
    }else{
     sourceIndex=right++;
    }
    const required=lengths[sourceIndex]+(bucketItems.length>0?1:0);
    if(usedInBucket+required>bucketBudget)continue;
    bucketItems.push({sourceIndex,text:lines[sourceIndex]});
    usedInBucket+=required;
   }
   selected.push(...bucketItems);
  }
  selected.sort((a,b)=>a.sourceIndex-b.sourceIndex);
  const sample=selected.map(item=>item.text).join("\n");
  const samplePoints=codePointLength(sample);
  if(samplePoints>max)fail("Sentence-line sampler exceeded the code-point budget.","SOURCE_SAMPLE_SIZE_INVALID");
  if(samplePoints>=minimum)return sample;
  if(bucketCount===1){
   fail("Complete sentence records could not meet the minimum code-point budget.","SOURCE_TEXT_TOO_SHORT");
  }
  bucketCount=Math.max(1,Math.floor(bucketCount/2));
 }
}
function codePointLength(value){
 let count=0;
 for(const _point of value)count++;
 return count;
}

/**
 * Split transient corpus samples on locale-aware sentence boundaries first.
 * Oversized sentences fall back to Unicode grapheme boundaries, with a final
 * code-point-safe fallback only for a single pathological grapheme larger
 * than the runtime chunk limit. The returned chunks always reconstruct input.
 */
export function splitRuntimeChunks(value,locale="und"){
 const source=String(value);
 if(source.length===0)return [];
 const requestedLocale=typeof locale==="string"&&locale.length>0?locale:"und";
 let sentenceSegmenter,graphemeSegmenter;
 try{
  sentenceSegmenter=new Intl.Segmenter(requestedLocale,{granularity:"sentence"});
  graphemeSegmenter=new Intl.Segmenter(requestedLocale,{granularity:"grapheme"});
 }catch{
  sentenceSegmenter=new Intl.Segmenter("und",{granularity:"sentence"});
  graphemeSegmenter=new Intl.Segmenter("und",{granularity:"grapheme"});
 }
 const chunks=[];
 let current="",currentCodePoints=0;
 const flush=()=>{
  if(current.length===0)return;
  chunks.push(current);
  current="";
  currentCodePoints=0;
 };
 const appendCodePoints=(text)=>{
  for(const point of text){
   if(currentCodePoints===RUNTIME_CHUNK)flush();
   current+=point;
   currentCodePoints++;
  }
 };
 const appendOversizedSentence=(sentence)=>{
  for(const item of graphemeSegmenter.segment(sentence)){
   const grapheme=item.segment;
   const graphemePoints=codePointLength(grapheme);
   if(graphemePoints>RUNTIME_CHUNK){
    appendCodePoints(grapheme);
    continue;
   }
   if(currentCodePoints+graphemePoints>RUNTIME_CHUNK)flush();
   current+=grapheme;
   currentCodePoints+=graphemePoints;
  }
 };
 for(const item of sentenceSegmenter.segment(source)){
  const sentence=item.segment;
  const sentencePoints=codePointLength(sentence);
  if(sentencePoints>RUNTIME_CHUNK){
   flush();
   appendOversizedSentence(sentence);
   continue;
  }
  if(currentCodePoints+sentencePoints>RUNTIME_CHUNK)flush();
  current+=sentence;
  currentCodePoints+=sentencePoints;
 }
 flush();
 if(chunks.join("")!==source)fail("Sentence-aware runtime chunks do not reconstruct their source.","RUNTIME_CHUNK_RECONSTRUCTION_FAILED");
 if(chunks.some(chunk=>codePointLength(chunk)>RUNTIME_CHUNK))fail("Sentence-aware runtime chunk exceeds its Unicode code-point limit.","RUNTIME_CHUNK_SIZE_INVALID");
 return chunks;
}
function fm(value){const match=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(value);if(!match)fail("Missing work frontmatter.","SOURCE_METADATA_MISSING");return match[1];}
function yaml(value,key){const line=value.split(/\r?\n/u).find(item=>item.startsWith(key+":"));if(!line)return null;const v=line.slice(key.length+1).trim();return((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'")))?v.slice(1,-1):v;}
function mcmUrl(source){return "https://raw.githubusercontent.com/"+MCM+"/"+PIN+"/"+source.path.split("/").map(encodeURIComponent).join("/");}
function mcmContentsApiUrl(source){
 return "https://api.github.com/repos/"+MCM+"/contents/"+source.path.split("/").map(encodeURIComponent).join("/")+"?ref="+PIN;
}
/**
 * Fetch one exact MCM file pinned by owner-approved repository, commit and path.
 * The raw endpoint is primary; the GitHub Contents API is a transport fallback only.
 * The fallback must prove the same path, Git blob SHA-1, byte size and raw download URL.
 */
export async function fetchRuntime30PinnedMcmFile(source,deps={}){
 assertApprovedTestValidationSource(source);
 if(source.sourceType!=="cc0-repository-file"||source.sourceRepo!==MCM||source.sourceCommit!==PIN||
    typeof source.path!=="string"||!source.path.startsWith("books/")){
  fail("MCM fallback requires an exact owner-approved repository, commit and book path.","SOURCE_NOT_ALLOWLISTED");
 }
 const rawUrl=mcmUrl(source),maxBytes=12*1024*1024;
 try{
  const bytes=await getBytes(rawUrl,source.sourceId,maxBytes,{...deps,maxAttempts:deps.maxAttempts??3});
  return Object.freeze({bytes,sourceUrl:rawUrl,acquisitionRoute:"mcm-pinned-raw-github"});
 }catch(error){
  const code=String(error?.code??"");
  const retryable=code==="SOURCE_NETWORK_RETRIES_EXHAUSTED"||
   /^SOURCE_HTTP_(?:408|425|429|5[0-9]{2})$/u.test(code)||
   (error?.name==="SyntaxError"&&/unexpected end of JSON input/iu.test(String(error?.message??"")));
  if(!retryable)throw error;
  deps.onProgress?.(Object.freeze({event:"mcm-pinned-contents-api-fallback-started",sourceId:source.sourceId,reason:code||"upstream-json-transport-error"}));
 }
 const apiUrl=mcmContentsApiUrl(source);
 const response=await getText(apiUrl,source.sourceId+" pinned GitHub Contents fallback",4*1024*1024,{...deps,maxAttempts:deps.fallbackMaxAttempts??3});
 let file;
 try{file=JSON.parse(response.text);}catch{fail("Pinned GitHub Contents fallback returned malformed JSON.","SOURCE_API_RESPONSE_INVALID");}
 if(!file||file.type!=="file"||file.path!==source.path||file.encoding!=="base64"||
    typeof file.content!=="string"||!Number.isSafeInteger(file.size)||file.size<1||file.size>maxBytes||
    !/^[a-f0-9]{40}$/u.test(String(file.sha??""))||file.truncated===true||file.download_url!==rawUrl){
  fail("Pinned GitHub Contents response does not match the exact authorized MCM file.","SOURCE_API_RESPONSE_INVALID");
 }
 const normalizedBase64=file.content.replace(/\s+/gu,"");
 if(normalizedBase64.length===0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(normalizedBase64)){
  fail("Pinned GitHub Contents response has invalid base64 file bytes.","SOURCE_API_RESPONSE_INVALID");
 }
 const bytes=Buffer.from(normalizedBase64,"base64");
 if(bytes.length!==file.size||bytes.length===0||bytes.length>maxBytes||gitBlobSha1(bytes)!==file.sha){
  fail("Pinned GitHub Contents bytes failed exact size or Git blob SHA-1 verification.","SOURCE_HASH_MISMATCH");
 }
 deps.onProgress?.(Object.freeze({event:"mcm-pinned-contents-api-fallback-completed",sourceId:source.sourceId,bytes:bytes.length,gitBlobSha1:file.sha}));
 return Object.freeze({bytes:new Uint8Array(bytes),sourceUrl:rawUrl,acquisitionRoute:"mcm-pinned-github-contents-api"});
}
async function cc0Proof(deps){
 const base="https://raw.githubusercontent.com/"+MCM+"/"+PIN+"/";
 const [license,manifest]=await Promise.all([getText(base+"LICENSE-CONTENT.md","CC0 licence",200000,deps),getText(base+"manifest.json","CC0 manifest",2000000,deps)]);
 if(!license.text.includes("CC0 1.0 Universal Public Domain Dedication")||!license.text.includes("Every **work** under")||!license.text.includes("public domain in the United States"))fail("CC0 and per-work public-domain rights are not proven.","SOURCE_LICENSE_UNVERIFIED");
 const parsed=JSON.parse(manifest.text);
 if(parsed.corpus!=="multilingual-classics-markdown"||parsed.books?.length!==144)fail("Pinned corpus manifest mismatch.","SOURCE_MANIFEST_INVALID");
 return {manifest:parsed,manifestSha256:hash(manifest.bytes),licenseSha256:hash(license.bytes)};
}
async function soranohaProof(deps){
 const manifestUrl="https://raw.githubusercontent.com/"+SORANOHA_REPOSITORY+"/"+SORANOHA_COMMIT+"/releases/"+SORANOHA_RELEASE+".json";
 const catalogUrl="https://raw.githubusercontent.com/"+SORANOHA_REPOSITORY+"/"+SORANOHA_COMMIT+"/blobs/sha256/2e/"+SORANOHA_CATALOG_SHA256;
 const rightsUrl="https://raw.githubusercontent.com/"+SORANOHA_RIGHTS_REPOSITORY+"/"+SORANOHA_RIGHTS_COMMIT+"/docs/rights.md";
 const [manifestBytes,catalogBytes,rightsBytes]=await Promise.all([
  getBytes(manifestUrl,"Soranoha pinned release manifest",16*1024*1024,{...deps,requestTimeoutMs:60000}),
  getBytes(catalogUrl,"Soranoha pinned Aozora metadata catalog",20*1024*1024,{...deps,requestTimeoutMs:60000}),
  getBytes(rightsUrl,"Soranoha two-layer rights statement",400000,{...deps,requestTimeoutMs:30000})
 ]);
 const manifestSha256=hash(manifestBytes),catalogSha256=hash(catalogBytes);
 if(manifestSha256!==SORANOHA_RELEASE)fail("Soranoha release manifest SHA-256 differs from its immutable release identifier.","SOURCE_HASH_MISMATCH");
 if(catalogSha256!==SORANOHA_CATALOG_SHA256)fail("Soranoha metadata catalog SHA-256 differs from its content-addressed identifier.","SOURCE_HASH_MISMATCH");
 let manifest,catalog,rightsText;
 try{
  manifest=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(manifestBytes));
  catalog=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(catalogBytes));
  rightsText=new TextDecoder("utf-8",{fatal:true}).decode(rightsBytes);
 }catch{fail("Soranoha pinned release artifacts are not valid UTF-8/JSON.","SOURCE_MANIFEST_INVALID");}
 if(!Array.isArray(manifest.works)||manifest.works.length!==17308||
    !manifest.works.every(work=>work&&typeof work.slug==="string")||
    manifest.rights?.encoding!=="CC0-1.0"||
    manifest.catalog!=="snh:1:catalog:"+SORANOHA_CATALOG_SHA256||
    !Array.isArray(catalog.works)||catalog.works.length!==17308||
    !rightsText.includes("The underlying works")||!rightsText.includes("CC0")||!rightsText.includes("CC BY")){
  fail("Soranoha release, catalog or two-layer rights statement failed structural verification.","SOURCE_MANIFEST_INVALID");
 }
 return Object.freeze({manifest,catalog,manifestSha256,catalogSha256,rightsText,rightsSha256:hash(rightsBytes),manifestUrl,catalogUrl,rightsUrl});
}
async function commonVoiceProof(deps){
 const base="https://raw.githubusercontent.com/"+COMMON_VOICE+"/"+COMMON_VOICE_PIN+"/";
 const [license,readme,termsPage]=await Promise.all([
  getText(base+"server/data/LICENSE","Common Voice data CC0 licence",100000,deps),
  getText(base+"README.md","Common Voice data provenance README",200000,deps),
  getText("https://commonvoice.mozilla.org/terms/en.html","Common Voice contributor CC0 terms",200000,deps)
 ]);
 const terms=htmlText(termsPage.text);
 if(!license.text.startsWith("CC0 1.0 Universal")||
    !readme.text.includes("The majority of our sentence text in `/server/data`")||
    !readme.text.includes("released under a [CC0 public domain Creative Commons license]")||
    !readme.text.includes("europarl-VERSION-LANG.txt")||
    !terms.includes("Creative Commons CC0 public domain dedication")||
    !terms.includes("entirely your own creation")||
    !terms.includes("do not infringe on any third parties")||
    !terms.includes("not post, distribute, or mirror any Common Voice dataset")) {
  fail("Common Voice sentence-collector CC0/source-scope proof is incomplete.","SOURCE_LICENSE_UNVERIFIED");
 }
 return {
  commit:COMMON_VOICE_PIN,
  licenseSha256:hash(license.bytes),
  readmeSha256:hash(readme.bytes),
  termsSha256:hash(termsPage.bytes),
  licenseUrl:"https://github.com/"+COMMON_VOICE+"/blob/"+COMMON_VOICE_PIN+"/server/data/LICENSE",
  readmeUrl:"https://github.com/"+COMMON_VOICE+"/blob/"+COMMON_VOICE_PIN+"/README.md",
  termsUrl:"https://commonvoice.mozilla.org/terms/en.html"
 };
}
function commonVoiceUrl(source){
 return "https://raw.githubusercontent.com/"+COMMON_VOICE+"/"+COMMON_VOICE_PIN+"/"+source.path.split("/").map(encodeURIComponent).join("/");
}
function gitBlobSha1(bytes){
 const header=new TextEncoder().encode("blob "+bytes.length+"\0");
 const blob=new Uint8Array(header.length+bytes.length);
 blob.set(header,0);blob.set(bytes,header.length);
 return createHash("sha1").update(blob).digest("hex");
}
/**
 * Remove line-level privacy hazards and exact duplicates from the pinned
 * Common Voice sentence collector. Original bytes remain hash-verified before
 * this transform; aggregate counters preserve an auditable rejection trail.
 */
export function sanitizeRuntime30CommonVoiceSentenceCollector(value){
 const lines=String(value).replace(/\r\n?/gu,"\n").split("\n");
 const seen=new Set(),accepted=[];
 let rawRecordCount=0,emptyRecords=0,duplicateRecordsRemoved=0;
 let sensitiveRecordsRemoved=0,controlRecordsRemoved=0;
 const emailPattern=/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/iu;
 const urlPattern=/(?:https?:\/\/|ftp:\/\/|www\.)[^\s<>()]+/iu;
 const ipv4Pattern=/(?<![\p{N}.])(?:\d{1,3}\.){3}\d{1,3}(?![\p{N}.])/u;
 const phonePattern=/\+?\p{Nd}[\p{Nd}\s().-]{6,}\p{Nd}/gu;
 for(const rawLine of lines){
  if(rawLine.trim().length===0){emptyRecords++;continue;}
  rawRecordCount++;
  const line=rawLine.normalize("NFC");
  if(/\p{Cc}/u.test(line)){
   controlRecordsRemoved++;
   continue;
  }
  const phoneMatches=line.match(phonePattern)??[];
  const containsPhone=phoneMatches.some(candidate=>{
   const groups=candidate.match(/\p{Nd}+/gu)??[];
   const digitCount=groups.reduce((sum,group)=>sum+Array.from(group).length,0);
   const dateLike=!/[+()]/u.test(candidate)&&groups.length===3&&(
    (groups[0].length===4&&groups[1].length<=2&&groups[2].length<=2)||
    (groups[0].length<=2&&groups[1].length<=2&&groups[2].length===4)
   );
   return digitCount>=8&&!dateLike;
  });
  if(emailPattern.test(line)||urlPattern.test(line)||ipv4Pattern.test(line)||containsPhone){
   sensitiveRecordsRemoved++;
   continue;
  }
  if(seen.has(line)){
   duplicateRecordsRemoved++;
   continue;
  }
  seen.add(line);
  accepted.push(line);
 }
 const text=accepted.join("\n");
 const retainedRecords=accepted.length;
 return Object.freeze({
  text,
  audit:Object.freeze({
   rawRecordCount,retainedRecords,emptyRecords,duplicateRecordsRemoved,
   sensitiveRecordsRemoved,controlRecordsRemoved
  })
 });
}

async function acquireCommonVoiceSentenceCollector(source,proof,deps){
 assertApprovedTestValidationSource(source);
 if(!proof||proof.commit!==COMMON_VOICE_PIN||
    source.licenseProofUrl!==proof.licenseUrl||source.sourceProofUrl!==proof.readmeUrl||source.termsProofUrl!==proof.termsUrl) {
  fail("Common Voice CC0 proof does not match the pinned source registry.","SOURCE_LICENSE_UNVERIFIED");
 }
 const file=await getText(commonVoiceUrl(source),source.sourceId,70*1024*1024,deps);
 if(file.bytes.length!==source.blobSize||gitBlobSha1(file.bytes)!==source.blobSha) {
  fail("Common Voice sentence-collector file does not match the pinned Git blob.","SOURCE_HASH_MISMATCH");
 }
 const sanitized=sanitizeRuntime30CommonVoiceSentenceCollector(file.text);
 const text=sanitized.text;
 const recordCount=sanitized.audit.rawRecordCount;
 if(text.length<MIN||sanitized.audit.retainedRecords<100) {
  fail("Common Voice sentence-collector file is too small after duplicate, privacy and control-character filtering.","SOURCE_TEXT_TOO_SHORT");
 }
 return {
  text,
  rawSha256:hash(file.bytes),
  textSha256:hash(new TextEncoder().encode(text)),
  rawBytes:file.bytes.length,
  recordCount,
  retainedRecordCount:sanitized.audit.retainedRecords,
  recordAudit:sanitized.audit,
  license:"CC0-1.0",
  sourceUrl:commonVoiceUrl(source),
  proofUrl:source.licenseProofUrl,
  sourceProofUrl:source.sourceProofUrl,
  sentencePolicyUrl:source.sentencePolicyUrl,
  ocr:null
 };
}

const RABI_CHAYA_EXCLUDED_WORKS=new Map([
 ["Jogajog",{firstPublicationYear:1929,unitType:"chapter"}],
 ["Shesher Kabita",{firstPublicationYear:1929,unitType:"chapter"}],
 ["Dui Bon",{firstPublicationYear:1932,unitType:"chapter"}],
 ["Malancha",{firstPublicationYear:1934,unitType:"chapter"}],
 ["Char Adhyay",{firstPublicationYear:1934,unitType:"chapter"}],
 ["Kabuliwala",{firstPublicationYear:1892,unitType:"story"}],
 ["Dan-Pratidan",{firstPublicationYear:1892,unitType:"story"}]
]);
const RABI_CHAYA_PARQUET_COLUMNS=Object.freeze([
 "id","text","work_en","work_id","unit_type","unit_index","first_published",
 "ia_identifier","source_url","source_pdf","author_en","author_bn",
 "conf_mean","conf_p10","low_conf_word_frac","pages"
]);
function validateRuntime30RabiChayaRows(rows){
 if(!Array.isArray(rows)||rows.length!==348){
  fail("RabiChaya Parquet must contain exactly 348 pinned chapter/story records.","SOURCE_PARQUET_SCHEMA_INVALID");
 }
 const ids=new Set(),workTitles=new Map();
 for(const row of rows){
  if(!row||typeof row!=="object"||typeof row.id!=="string"||!row.id||
     ids.has(row.id)||typeof row.text!=="string"||typeof row.work_en!=="string"||
     typeof row.work_id!=="string"||!row.work_id||
     row.author_en!=="Rabindranath Tagore"||
     !Number.isSafeInteger(row.first_published)||!Number.isSafeInteger(row.unit_index)||
     !["chapter","story"].includes(row.unit_type)||!Array.isArray(row.pages)){
   fail("RabiChaya row is missing a required stable ID, Tagore work identity, date, chapter order, text or OCR page map.","SOURCE_PARQUET_SCHEMA_INVALID");
  }
  ids.add(row.id);
  const title=row.work_en;
  const excluded=RABI_CHAYA_EXCLUDED_WORKS.get(title);
  if(excluded){
   if(row.first_published!==excluded.firstPublicationYear||row.unit_type!==excluded.unitType){
    fail("RabiChaya excluded-work metadata contradicts the pinned card: "+title,"SOURCE_METADATA_MISMATCH");
   }
  }else if(row.first_published>=1929){
   fail("RabiChaya contains a work outside the pre-1929 training scope: "+title,"SOURCE_LICENSE_DENIED");
  }
  const expectedIa=row.unit_type==="chapter"?"in.ernet.dli.2015.455797":"in.ernet.dli.2015.300327";
  const expectedPdf=row.unit_type==="chapter"?"Upanyas-Samagra.pdf":"Galpoguccha.pdf";
  if(row.ia_identifier!==expectedIa||typeof row.source_pdf!=="string"||!row.source_pdf.includes(expectedPdf)||
     typeof row.source_url!=="string"||!/^https:\/\/(?:www\.)?archive\.org\//u.test(row.source_url)||
     !row.source_url.includes(expectedIa)){
   fail("RabiChaya work is not tied to its pinned Internet Archive scan family.","SOURCE_PROVENANCE_INVALID");
  }
  const existing=workTitles.get(title);
  if(existing&&(existing.workId!==row.work_id||existing.firstPublicationYear!==row.first_published||existing.unitType!==row.unit_type)){
   fail("RabiChaya work identity changes between rows: "+title,"SOURCE_METADATA_MISMATCH");
  }
  if(!existing)workTitles.set(title,{workId:row.work_id,firstPublicationYear:row.first_published,unitType:row.unit_type,recordIds:new Set()});
  const record=workTitles.get(title);
  if(record.recordIds.has(row.id))fail("RabiChaya work contains duplicate record IDs: "+title,"SOURCE_DUPLICATE_RECORD");
  record.recordIds.add(row.id);
 }
 if(workTitles.size!==46)fail("RabiChaya Parquet must contain the 46 independently identified published works.","SOURCE_PARQUET_SCHEMA_INVALID");
 for(const title of RABI_CHAYA_EXCLUDED_WORKS.keys()){
  if(!workTitles.has(title))fail("RabiChaya is missing an excluded work required by its rights/quality policy: "+title,"SOURCE_PARQUET_SCHEMA_INVALID");
 }
 return workTitles;
}

/** Verify exact dataset-card rights evidence before accepting this pinned source. */
export function verifyRuntime30RabiChayaRightsProof(proof,source){
 assertApprovedTestValidationSource(source);
 const text=typeof proof==="string"?proof:String(proof?.text??"");
 const url=proof?.sourceUrl??source.licenseProofUrl;
 const required=[
  "RabiChaya — Rabindranath Tagore Bengali Prose Corpus",
  "license: cc0-1.0",
  "Rabindranath Tagore (1861-1941)",
  "The author died in 1941",
  "Every Galpaguchchha story and the remaining eight novels are pre-1929 and unaffected."
 ];
 const titleAndYearPresent=text.split(/\r?\n/u).some(line=>line.includes("|")&&line.includes(source.workTitleEn)&&line.includes(String(source.firstPublicationYear)));
 if(url!==RABI_CHAYA_README_URL||required.some(fragment=>!text.includes(fragment))||
    !titleAndYearPresent){
  fail("RabiChaya pinned dataset card does not prove CC0 collection rights, Tagore authorship, pre-1929 work date and exact title.","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({
  sourceUrl:url,
  sha256:typeof proof?.sha256==="string"?proof.sha256:null,
  collectionLicense:"CC0-1.0",
  author:"Rabindranath Tagore",
  authorDeathYear:1941,
  workLicense:"Public domain in the United States",
  firstPublicationYear:source.firstPublicationYear
 });
}
async function fetchRuntime30RabiChayaRightsProof(deps={}){
 const proof=await getText(RABI_CHAYA_README_URL,"RabiChaya pinned dataset card",512*1024,deps);
 const markerSource={
  sourceId:"rabi-chaya-bn-gora",languageBase:"bn",languageName:"Bengali",iso6393:"ben",
  locale:"bn",title:"Gora",workTitleEn:"Gora",workType:"novel",firstPublicationYear:1910,
  author:"Rabindranath Tagore",authorDeathYear:1941,sourceType:"cc0-bengali-rabichaya-work",
  sourceRepo:RABI_CHAYA_REPOSITORY,sourceCommit:RABI_CHAYA_COMMIT,path:RABI_CHAYA_PARQUET_PATH,
  sourceUrl:RABI_CHAYA_PARQUET_URL,sourceProofUrl:RABI_CHAYA_README_URL,licenseProofUrl:RABI_CHAYA_README_URL,
  sourceCardUrl:"https://huggingface.co/datasets/protibimbo/RabiChaya/blob/"+RABI_CHAYA_COMMIT+"/README.md",
  workLicense:"Public domain in the United States",collectionLicense:"CC0-1.0",publicDomainVerified:true,
  rightsJurisdiction:"United States",expectedParquetSha256:RABI_CHAYA_PARQUET_SHA256,
  expectedXetHash:RABI_CHAYA_XET_HASH,maximumBytes:5*1024*1024,minimumRecordConfidence:75,minimumPageConfidence:70
 };
 verifyRuntime30RabiChayaRightsProof({
  text:proof.text,sourceUrl:proof.sourceUrl,sha256:hash(proof.bytes)
 },markerSource);
 return Object.freeze({text:proof.text,sourceUrl:RABI_CHAYA_README_URL,sha256:hash(proof.bytes)});
}

/** Build RabiChaya source provenance using the immutable raw Parquet digest. */
export function buildRuntime30RabiChayaSourceProvenance(source, rawSha256) {
 assertApprovedTestValidationSource(source);
 if(source.sourceType !== "cc0-bengali-rabichaya-work" ||
    typeof rawSha256 !== "string" || !/^[a-f0-9]{64}$/u.test(rawSha256)) {
  fail("RabiChaya source provenance requires an allowlisted work and the verified raw Parquet SHA-256.", "SOURCE_PROVENANCE_INVALID");
 }
 return Object.freeze({
  sourceVersion:resolveRuntime30SourceVersion(source,rawSha256),
  sourceCommit:source.sourceCommit??null,
  sourcePath:source.path??null,
  sourceBlobSha1:source.blobSha??null,
  sourceBlobSha256:source.blobSha256??null
 });
}

/** Select one exact work only; record/page OCR quality filters never alter another work. */
export function buildRuntime30RabiChayaWorkText(source,rows){
 assertApprovedTestValidationSource(source);
 const workTitles=validateRuntime30RabiChayaRows(rows);
 const metadata=workTitles.get(source.workTitleEn);
 if(!metadata||metadata.firstPublicationYear!==source.firstPublicationYear||
    metadata.unitType!==(source.workType==="novel"?"chapter":"story")){
  fail("RabiChaya Parquet does not match the individually allowlisted work title, publication year and work type.","SOURCE_METADATA_MISMATCH");
 }
 const workRows=rows.filter(row=>row.work_en===source.workTitleEn)
  .sort((left,right)=>left.unit_index-right.unit_index||left.id.localeCompare(right.id));
 if(workRows.length!==metadata.recordIds.size||workRows.length===0||
    new Set(workRows.map(row=>row.unit_index)).size!==workRows.length){
  fail("RabiChaya work chapter/story records are incomplete or duplicated.","SOURCE_PARQUET_SCHEMA_INVALID");
 }
 const accepted=[],filteredLowConfidence=[];
 for(const row of workRows){
  if(!Number.isFinite(row.conf_mean)||row.conf_mean<source.minimumRecordConfidence){
   filteredLowConfidence.push(row.id);
   continue;
  }
  const original=row.text;
  const originalCodePoints=Array.from(original);
  if(original!==original.normalize("NFC")||!/\p{Script=Bengali}/u.test(original)){
   fail("RabiChaya record is not NFC Bengali prose.","SOURCE_ENCODING_INVALID");
  }
  let previousEnd=0;
  let retainedPageText="";
  for(const page of row.pages){
   if(!page||!Number.isSafeInteger(page.char_start)||!Number.isSafeInteger(page.char_end)||
      page.char_start!==previousEnd||page.char_end<page.char_start||page.char_end>originalCodePoints.length){
    fail("RabiChaya OCR page spans do not tile the source record exactly.","SOURCE_OCR_SPAN_INVALID");
   }
   if(Number.isFinite(page.conf_mean)&&page.conf_mean>=source.minimumPageConfidence){
    retainedPageText+=originalCodePoints.slice(page.char_start,page.char_end).join("");
   }
   previousEnd=page.char_end;
  }
  if(previousEnd!==originalCodePoints.length)fail("RabiChaya OCR page spans do not cover the full source record.","SOURCE_OCR_SPAN_INVALID");
  if(retainedPageText.trim()&&/\p{Script=Bengali}/u.test(retainedPageText))accepted.push(retainedPageText);
  else filteredLowConfidence.push(row.id);
 }
 const text=accepted.join("").normalize("NFC").trim();
 const codePoints=codePointLength(text);
 if(codePoints<MIN_SOURCE_SAMPLE)fail("RabiChaya work does not retain enough high-confidence Bengali prose for a non-empty training sample.","SOURCE_TEXT_TOO_SHORT");
 return Object.freeze({
  text,sourceWorkId:metadata.workId,sourceRecordCount:workRows.length,
  retainedRecordCount:accepted.length,filteredRecordIds:Object.freeze(filteredLowConfidence),
  filteredRecordCount:filteredLowConfidence.length,sampledCodePoints:codePoints,
  sourceUrl:RABI_CHAYA_PARQUET_URL,license:"Public domain in the United States"
 });
}
/** Convert a byte view to the exact standalone ArrayBuffer expected by hyparquet. */
export function createRuntime30ParquetArrayBuffer(bytes) {
 if (!(bytes instanceof Uint8Array) || bytes.byteLength===0 || !(bytes.buffer instanceof ArrayBuffer)) {
  fail("Parquet input must be a non-empty Uint8Array backed by an ArrayBuffer.","SOURCE_PARQUET_BYTES_INVALID");
 }
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}

/**
 * Validate the named top-level columns in the pinned Thai Old Books Parquet.
 * The dataset is a 75-row table; read it as complete row objects after checking
 * its physical schema instead of relying on a projected column read.
 */
export function validateRuntime30ThaiOldBooksParquetSchema(columnNames,source){
 assertApprovedTestValidationSource(source);
 if(!Array.isArray(columnNames)||columnNames.some(name=>typeof name!=="string"||name.length===0)){
  fail("Thai Old Books Parquet metadata does not expose valid top-level column names.","SOURCE_PARQUET_SCHEMA_INVALID");
 }
 const required=[source.titleSourceField,source.authorSourceField,source.textSourceField];
 if(required.some(name=>typeof name!=="string"||name.length===0)){
  fail("Thai Old Books source manifest omits its exact title, author or text field name.","SOURCE_REGISTRY_INVALID");
 }
 const observed=new Set(columnNames);
 const missing=required.filter(name=>!observed.has(name));
 if(missing.length>0){
  fail("Thai Old Books Parquet schema is missing required columns: "+missing.join(", ")+
   ". Observed top-level columns: "+columnNames.join(", ")+".","SOURCE_PARQUET_SCHEMA_INVALID");
 }
 return Object.freeze([...columnNames]);
}

/**
 * Validate the exact title/author/text schema of the 75-row Thai Old Books
 * Parquet. Duplicate, missing, unlisted or underlength works are rejected.
 */
export function validateRuntime30ThaiOldBooksRows(rows){
 if(!Array.isArray(rows)||rows.length!==RUNTIME30_THAI_OLDBOOKS_SOURCE.rowCount){
  fail("Thai Old Books Parquet must contain exactly 75 pinned title-level rows.","SOURCE_PARQUET_SCHEMA_INVALID");
 }
 const allowed=new Set(RUNTIME30_THAI_OLDBOOK_TITLES);
 const byTitle=new Map();
 for(let rowIndex=0;rowIndex<rows.length;rowIndex++){
  const row=rows[rowIndex];
  if(!row||typeof row!=="object"||Array.isArray(row)||typeof row.book!=="string"||
     !(row.author===null||typeof row.author==="string")||typeof row.text!=="string"){
   const observedFields=row&&typeof row==="object"&&!Array.isArray(row)
    ?Object.keys(row).sort().join(", "):typeof row;
   const observedTypes=row&&typeof row==="object"&&!Array.isArray(row)
    ?["book","author","text"].map(field=>field+":"+
      (row[field]===null?"null":Array.isArray(row[field])?"array":typeof row[field])).join(", ")
    :"unavailable";
   fail("Thai Old Books row "+String(rowIndex+1)+
    " has invalid book, author or text fields. Observed row fields: "+
    (observedFields||"(none)")+". Field types: "+observedTypes+".","SOURCE_PARQUET_SCHEMA_INVALID");
  }
  const title=row.book.normalize("NFC").trim();
  const author=row.author===null?null:row.author.normalize("NFC").trim();
  const text=row.text.normalize("NFC").trim();
  if(!title||!allowed.has(title)||byTitle.has(title)){
   fail("Thai Old Books contains an unlisted, empty or duplicate book title.","SOURCE_METADATA_MISMATCH");
  }
  if(author!==null&&(!author||Array.from(author).length>256)){
   fail("Thai Old Books row has an empty or oversized author field.","SOURCE_METADATA_MISSING");
  }
  if(!text||codePointLength(text)<4000||!/[\u0E00-\u0E7F]/u.test(text)){
   fail("Thai Old Books row is empty, too short or lacks Thai-script text.","SOURCE_TEXT_TOO_SHORT");
  }
  byTitle.set(title,Object.freeze({book:title,author,text}));
 }
 if(byTitle.size!==allowed.size||RUNTIME30_THAI_OLDBOOK_TITLES.some(title=>!byTitle.has(title))){
  fail("Thai Old Books Parquet title set does not match the exact 75-work manifest.","SOURCE_METADATA_MISMATCH");
 }
 verifiedThaiOldBooksRowMaps.add(byTitle);
 return byTitle;
}

/** Verify the pinned CC0 card and Thai statutory term before any work is used. */
export function verifyRuntime30ThaiOldBooksRightsProof(source,proof){
 assertApprovedTestValidationSource(source);
 if(!proof||proof.readmeUrl!==RUNTIME30_THAI_OLDBOOKS_SOURCE.readmeUrl||
    proof.licenseUrl!==RUNTIME30_THAI_OLDBOOKS_SOURCE.licenseUrl||
    proof.rightsUrl!==RUNTIME30_THAI_OLDBOOKS_SOURCE.rightsUrl){
  fail("Thai Old Books rights proof URLs do not match the exact source manifest.","SOURCE_LICENSE_UNVERIFIED");
 }
 const readme=String(proof.readmeText??"");
 const license=htmlText(String(proof.licenseText??""));
 const law=htmlText(String(proof.lawText??"")).replace(/\s+/gu," ");
 if(!/Thai Old Books dataset/iu.test(readme)||
    !/Vajirayana library/iu.test(readme)||
    !/All books:\s*75 books\./iu.test(readme)||
    !/License:\s*CC-?0/iu.test(readme)||
    !/all books are copyright expired in Thai law/iu.test(readme)||
    !/CC0 1\.0 Universal/iu.test(license)||
    !/19\. Subject to Sections 21 and 22/iu.test(law)||
    !/lifetime of the author and for 50 years after his death/iu.test(law)||
    !/20\. Copyright under this Act in a work which is created by a pseudonymous or anonymous author/iu.test(law)||
    !/50 years as from authorship/iu.test(law)||
    !/50 years as from first publication/iu.test(law)){
  fail("Thai Old Books CC0/curator declaration or Thai Copyright Act Sections 19/20 could not be verified.","SOURCE_LICENSE_UNVERIFIED");
 }
 for(const [key,value] of Object.entries({
  readmeSha256:proof.readmeSha256,licenseSha256:proof.licenseSha256,rightsSha256:proof.rightsSha256
 })){
  if(typeof value!=="string"||! /^[a-f0-9]{64}$/u.test(value)){
   fail("Thai Old Books rights evidence is missing a SHA-256 digest: "+key,"SOURCE_PROVENANCE_INVALID");
  }
 }
 return Object.freeze({
  readmeSha256:proof.readmeSha256,licenseSha256:proof.licenseSha256,rightsSha256:proof.rightsSha256,
  collectionLicense:"CC0-1.0",workLicense:"Public domain in Thailand",
  rightsJurisdiction:"Thailand",rightsBasis:RUNTIME30_THAI_OLDBOOKS_SOURCE.rightsBasis
 });
}

async function fetchRuntime30ThaiOldBooksRightsProof(deps={}){
 const [readme,license,law]=await Promise.all([
  getText(RUNTIME30_THAI_OLDBOOKS_SOURCE.readmeUrl,"Thai Old Books pinned dataset card",512*1024,deps),
  getText(RUNTIME30_THAI_OLDBOOKS_SOURCE.licenseUrl,"Creative Commons CC0 1.0 legal deed",2*1024*1024,deps),
  getText(RUNTIME30_THAI_OLDBOOKS_SOURCE.rightsUrl,"WIPO Thai Copyright Act Sections 19 and 20",2*1024*1024,deps)
 ]);
 const proof=Object.freeze({
  readmeText:readme.text,licenseText:license.text,lawText:law.text,
  readmeUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.readmeUrl,
  licenseUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.licenseUrl,
  rightsUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.rightsUrl,
  readmeSha256:hash(readme.bytes),licenseSha256:hash(license.bytes),rightsSha256:hash(law.bytes)
 });
 const marker=Object.freeze({
  sourceId:"thai-oldbooks-001",sourceType:"cc0-thai-oldbooks-work",
  languageBase:"th",languageName:"Thai",iso6393:"tha",locale:"th",
  title:RUNTIME30_THAI_OLDBOOK_TITLES[0],author:RUNTIME30_THAI_OLDBOOKS_SOURCE.authorMarker,
  sourceRepo:RUNTIME30_THAI_OLDBOOKS_SOURCE.repository,sourceCommit:RUNTIME30_THAI_OLDBOOKS_SOURCE.commit,
  path:RUNTIME30_THAI_OLDBOOKS_SOURCE.path,sourceUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.sourceUrl,
  sourceCardUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.cardUrl,sourceProofUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.readmeUrl,
  licenseProofUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.readmeUrl,rightsProofUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.rightsUrl,
  licenseUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.licenseUrl,blobSha256:RUNTIME30_THAI_OLDBOOKS_SOURCE.sha256,
  expectedParquetSha256:RUNTIME30_THAI_OLDBOOKS_SOURCE.sha256,expectedParquetBytes:RUNTIME30_THAI_OLDBOOKS_SOURCE.bytes,
  expectedXetHash:RUNTIME30_THAI_OLDBOOKS_SOURCE.xetHash,expectedRowCount:75,
  authorSourceField:"author",titleSourceField:"book",textSourceField:"text",
  workLicense:RUNTIME30_THAI_OLDBOOKS_SOURCE.workLicense,collectionLicense:"CC0-1.0",cc0Verified:true,
  publicDomainVerified:true,rightsJurisdiction:"Thailand",
  publicDomainProofBasis:RUNTIME30_THAI_OLDBOOKS_SOURCE.rightsBasis,sourceScope:RUNTIME30_THAI_OLDBOOK_SOURCE_SCOPE
 });
 verifyRuntime30ThaiOldBooksRightsProof(marker,proof);
 return proof;
}

/** Select one exact, complete work by the verified title row, never an excerpt. */
export function buildRuntime30ThaiOldBooksWorkText(source,rows){
 assertApprovedTestValidationSource(source);
 const byTitle=rows instanceof Map&&verifiedThaiOldBooksRowMaps.has(rows)
  ?rows:rows instanceof Map?fail("Thai Old Books work map was not created by the pinned Parquet validator.","SOURCE_PARQUET_SCHEMA_INVALID")
  :validateRuntime30ThaiOldBooksRows(rows);
 const row=byTitle.get(source.title);
 if(!row||row.book!==source.title||typeof row.text!=="string"||!row.text||
    !(row.author===null||typeof row.author==="string")||
    (typeof row.author==="string"&&!row.author)){
  fail("Thai Old Books Parquet has no exact title/text row or has invalid author metadata for the allowlisted work.","SOURCE_METADATA_MISMATCH");
 }
 return Object.freeze({
  title:row.book,author:row.author,
  authorAttributionStatus:row.author===null?"not-provided-by-source":"source-attributed",
  text:row.text,sampledCodePoints:codePointLength(row.text)
 });
}

/** Acquire the Parquet once; each allowlisted source ID receives only its work row. */
export async function acquireRuntime30ThaiOldBooksWork(source,proof,deps={}){
 assertApprovedTestValidationSource(source);
 const rights=verifyRuntime30ThaiOldBooksRightsProof(source,proof);
 const fetchImpl=deps.fetchImpl??fetch;
 let bySignal=thaiOldBooksRowsCache.get(fetchImpl);
 if(!bySignal){bySignal=new Map();thaiOldBooksRowsCache.set(fetchImpl,bySignal);}
 const signalKey=deps.signal??THAI_OLDBOOK_DEFAULT_SIGNAL;
 let promise=bySignal.get(signalKey);
 if(!promise){
  promise=(async()=>{
   const bytes=await getBytes(source.sourceUrl,source.sourceId+" pinned Thai Old Books Parquet",source.expectedParquetBytes+1024*1024,deps);
   if(bytes.length!==source.expectedParquetBytes){
    fail("Thai Old Books Parquet byte length differs from its pinned pointer.","SOURCE_BYTE_LENGTH_MISMATCH");
   }
   const rawSha256=hash(bytes);
   if(rawSha256!==source.expectedParquetSha256){
    fail("Thai Old Books Parquet bytes do not match the pinned SHA-256.","SOURCE_HASH_MISMATCH");
   }
   let rows;
   const columns=[source.titleSourceField,source.authorSourceField,source.textSourceField];
   if(typeof deps.parquetReadObjectsImpl==="function"){
    rows=await deps.parquetReadObjectsImpl(bytes,columns);
   }else{
    const [{parquetReadObjects,parquetMetadataAsync,parquetSchema},{compressors}]=await Promise.all([
     import("hyparquet"),import("hyparquet-compressors")
    ]);
    const file=createRuntime30ParquetArrayBuffer(bytes);
    const metadata=await parquetMetadataAsync(file);
    const schema=parquetSchema(metadata);
    const columnNames=Array.isArray(schema?.children)
     ?schema.children.map(child=>child?.element?.name).filter(name=>typeof name==="string")
     :[];
    validateRuntime30ThaiOldBooksParquetSchema(columnNames,source);
    // The pinned file is only 75 rows. Read complete named row objects after
    // validating the physical schema; avoid projection and validate every row.
    rows=await parquetReadObjects({file,compressors});
   }
   const byTitle=validateRuntime30ThaiOldBooksRows(rows);
   return Object.freeze({bytes,rawSha256,byTitle});
  })();
  bySignal.set(signalKey,promise);
  void promise.catch(()=>{if(bySignal.get(signalKey)===promise)bySignal.delete(signalKey);});
 }
 const parquet=await promise;
 const selected=buildRuntime30ThaiOldBooksWorkText(source,parquet.byTitle);
 const textSha256=hash(new TextEncoder().encode(selected.text));
 return {
  text:selected.text,author:selected.author,
  authorAttributionStatus:selected.authorAttributionStatus,title:selected.title,
  rawSha256:parquet.rawSha256,textSha256,rawBytes:parquet.bytes.length,
  license:source.workLicense,sourceUrl:source.sourceUrl,
  proofUrl:source.rightsProofUrl,sourceProofUrl:source.sourceProofUrl,
  licenseProofUrl:source.licenseProofUrl,sourceCommit:source.sourceCommit,sourcePath:source.path,
  sourceBlobSha256:parquet.rawSha256,
  sourceVersion:resolveRuntime30SourceVersion(source,parquet.rawSha256),
  acquiredAtUtc:new Date().toISOString(),
  rights:Object.freeze({
   author:selected.author,authorAttributionStatus:selected.authorAttributionStatus,
   jurisdiction:source.rightsJurisdiction,
   workLicense:source.workLicense,collectionLicense:source.collectionLicense,
   rightsBasis:RUNTIME30_THAI_OLDBOOKS_SOURCE.rightsBasis,
   datasetCardSha256:rights.readmeSha256,cc0LegalDeedSha256:rights.licenseSha256,
   copyrightLawSha256:rights.rightsSha256
  }),
  sourceXetHash:source.expectedXetHash,sourceRowCount:source.expectedRowCount,
  sampledCodePoints:selected.sampledCodePoints,ocr:null
 };
}

export async function acquireRuntime30RabiChayaWork(source,proof,deps={}){
 assertApprovedTestValidationSource(source);
 const rights=verifyRuntime30RabiChayaRightsProof(proof,source);
 const fetchImpl=deps.fetchImpl??fetch;
 let bySignal=rabiChayaRowsCache.get(fetchImpl);
 if(!bySignal){bySignal=new Map();rabiChayaRowsCache.set(fetchImpl,bySignal);}
 const signalKey=deps.signal??RABI_CHAYA_DEFAULT_SIGNAL;
 let promise=bySignal.get(signalKey);
 if(!promise){
  promise=(async()=>{
   const bytes=await getBytes(source.sourceUrl,source.sourceId+" pinned RabiChaya Parquet",source.maximumBytes,deps);
   const rawSha256=hash(bytes);
   if(rawSha256!==source.expectedParquetSha256)fail("RabiChaya Parquet bytes do not match the pinned SHA-256.","SOURCE_HASH_MISMATCH");
   let rows;
   if(typeof deps.parquetReadObjectsImpl==="function"){
    rows=await deps.parquetReadObjectsImpl(bytes,RABI_CHAYA_PARQUET_COLUMNS);
   }else{
    const [{parquetReadObjects},{compressors}]=await Promise.all([
     import("hyparquet"),import("hyparquet-compressors")
    ]);
    rows=await parquetReadObjects({file:createRuntime30ParquetArrayBuffer(bytes),columns:[...RABI_CHAYA_PARQUET_COLUMNS],compressors});
   }
   validateRuntime30RabiChayaRows(rows);
   return Object.freeze({bytes,rawSha256,rows});
  })();
  bySignal.set(signalKey,promise);
  void promise.catch(()=>{if(bySignal.get(signalKey)===promise)bySignal.delete(signalKey);});
 }
 const parquet=await promise;
 const selected=buildRuntime30RabiChayaWorkText(source,parquet.rows);
 const textSha256=hash(new TextEncoder().encode(selected.text));
 const provenance=buildRuntime30RabiChayaSourceProvenance(source,parquet.rawSha256);
 return {
  text:selected.text,rawSha256:parquet.rawSha256,textSha256,rawBytes:parquet.bytes.length,
  license:"Public domain in the United States",sourceUrl:selected.sourceUrl,
  acquisitionRoute:"huggingface-pinned-commit-parquet-sha256",
  proofUrl:source.licenseProofUrl,sourceProofUrl:source.sourceProofUrl,
  ...provenance,
  sourceXetHash:source.expectedXetHash,
  acquiredAtUtc:new Date().toISOString(),
  ocr:{engine:"Tesseract (upstream hOCR)",unreviewed:true,sourceWorkId:selected.sourceWorkId,
   firstPublicationYear:source.firstPublicationYear,sourceRecordCount:selected.sourceRecordCount,
   retainedRecordCount:selected.retainedRecordCount,filteredRecordCount:selected.filteredRecordCount,
   minimumRecordConfidence:source.minimumRecordConfidence,minimumPageConfidence:source.minimumPageConfidence},
  rights:{author:"Rabindranath Tagore",authorDeathYear:1941,firstPublicationYear:source.firstPublicationYear,
   jurisdiction:"United States",collectionLicense:"CC0-1.0",datasetCardSha256:rights.sha256}
 };
}

// RUNTIME30-FULL-RETRAIN-120K: corrected raw MCM story segmentation has a dedicated regression; rebuild all engines from the validated source partition at the maximum per-language budget.
export function extractRuntime30McmStorySegment(markdown,heading){
 if(typeof markdown!=="string"||typeof heading!=="string"||!heading.trim()){
  fail("MCM story extraction requires Markdown and one exact level-two heading.","SOURCE_SEGMENT_ARGUMENT_INVALID");
 }
 // Segment the original Markdown before generic normalization: stripMarkdownFrontmatter
 // removes heading markers globally, which would erase the H2 boundaries and reject
 // every pinned story. Remove only the leading YAML metadata block here.
 const markdownBody=markdown.replace(/^\uFEFF/u,"").replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n)?/u,"");
 const target=heading.normalize("NFC").trim();
 const headings=[...markdownBody.matchAll(/^##[ \t]+(.+?)[ \t]*$/gmu)];
 const matches=headings.filter(match=>match[1].normalize("NFC").trim()===target);
 if(matches.length!==1){
  fail("MCM story section must have exactly one matching heading: "+target,"SOURCE_SEGMENT_HEADING_INVALID");
 }
 const selected=matches[0];
 const start=selected.index+selected[0].length;
 const next=headings.find(match=>match.index>selected.index);
 const end=next?next.index:markdownBody.length;
 const section=markdownBody.slice(start,end).trim();
 if(section.length<500||/^##[ \t]+/mu.test(section)){
  fail("MCM story section is empty, too short or includes a sibling heading.","SOURCE_SEGMENT_CONTENT_INVALID");
 }
 return stripMarkdownFrontmatter(section);
}
export function normalizeRuntime30McmSourceText(markdown,segmentTitle){
 return typeof segmentTitle==="string"&&segmentTitle.trim()
  ?extractRuntime30McmStorySegment(markdown,segmentTitle)
  :stripMarkdownFrontmatter(markdown);
}
export function assertRuntime30McmSegmentCodePoints(source,normalizedText){
 const expected=source?.expectedSegmentCodePoints;
 if(!Number.isSafeInteger(expected)||expected<1||typeof normalizedText!=="string"){
  fail("MCM segment validation requires a positive pinned code-point count and normalized text.","SOURCE_SEGMENT_LENGTH_INVALID");
 }
 const actual=[...normalizedText].length;
 if(actual!==expected){
  fail("MCM story segment code-point count differs from the exact authorized section.","SOURCE_SEGMENT_LENGTH_MISMATCH");
 }
 return actual;
}
export function isRuntime30McmEditorialQualityBlocked(textQuality){
 if(typeof textQuality!=="string"||!textQuality.trim())return false;
 return /(?:unproofread|(?:source-)?review-required|needs-review|pending-review)/iu.test(textQuality);
}
function decodeRuntime30DracorXmlEntities(value) {
 return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/giu,(match,entity)=>{
  const token=entity.toLowerCase();
  if(token==="amp")return "&";
  if(token==="lt")return "<";
  if(token==="gt")return ">";
  if(token==="quot")return '"';
  if(token==="apos")return "'";
  const number=token.startsWith("#x")?Number.parseInt(token.slice(2),16):Number.parseInt(token.slice(1),10);
  return Number.isInteger(number)&&number>=0&&number<=0x10ffff?String.fromCodePoint(number):match;
 });
}
function runtime30DracorElementText(block,element) {
 const expression=new RegExp("<"+element+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+element+"\\s*>","iu");
 const match=expression.exec(block);
 return match?decodeRuntime30DracorXmlEntities(match[1].replace(/<[^>]+>/gu," ")).replace(/\s+/gu," ").trim():null;
}
function runtime30DracorLicenseMatches(block,expectedText,expectedTarget) {
 const licenses=[...block.matchAll(/<licence\b([^>]*)>([\s\S]*?)<\/licence\s*>/giu)];
 return licenses.some(match=>{
  const target=match[1].match(/\btarget=["']([^"']+)["']/iu)?.[1]??"";
  const label=decodeRuntime30DracorXmlEntities(match[2].replace(/<[^>]+>/gu," ")).replace(/\s+/gu," ").trim();
  return target===expectedTarget&&label.toLowerCase()===expectedText.toLowerCase();
 });
}
/** Parse only the TEI body after verifying work identity, publication date and the two rights layers. */
export function parseRuntime30DracorTeiDocument(source,xml,repositoryLicenseText) {
 assertApprovedTestValidationSource(source);
 const hasCanonicalCc0LegalHeader=typeof repositoryLicenseText==="string"&&
  /^Creative Commons Legal Code\r?\n\r?\nCC0 1\.0 Universal\r?\n\r?\n/u.test(repositoryLicenseText)&&
  /(?:^|\r?\n)\r?\nStatement of Purpose(?:\r?\n|$)/u.test(repositoryLicenseText);
 if(typeof xml!=="string"||xml.length===0||!hasCanonicalCc0LegalHeader) {
  fail("Pinned DraCor TEI or the canonical CC0 1.0 legal-code header is missing.","SOURCE_LICENSE_UNVERIFIED");
 }
 const textElement=/<text(?:\s[^>]*)?>/iu.exec(xml);
 if(!textElement)fail("Pinned Romanian DraCor TEI has no exact <text> element.","SOURCE_TEI_INVALID");
 const header=xml.slice(0,textElement.index);
 const root=/<TEI\b([^>]*)>/iu.exec(header)?.[1]??"";
 if(!/\bxml:lang=["']ro["']/iu.test(root))fail("Pinned DraCor TEI language is not Romanian.","SOURCE_LANGUAGE_MISMATCH");
 const title=runtime30DracorElementText(header,"title");
 const author=runtime30DracorElementText(header,"persName");
 if(title?.normalize("NFC")!==source.title.normalize("NFC")||
    author?.normalize("NFC")!==source.author.normalize("NFC")) {
  fail("Pinned DraCor TEI title or author differs from the owner allowlist.","SOURCE_METADATA_MISMATCH");
 }
 const events=[...header.matchAll(/<event\b([^>]*)>/giu)];
 const printEvent=events.find(match=>/\btype=["']print["']/iu.test(match[1]));
 const year=printEvent?.[1].match(/\bwhen=["'](\d{4})["']/iu)?.[1]??null;
 if(year!==String(source.firstPublicationYear))fail("Pinned DraCor TEI publication year differs from the verified work record.","SOURCE_PUBLICATION_YEAR_MISMATCH");
 const publication=/<publicationStmt\b[^>]*>([\s\S]*?)<\/publicationStmt\s*>/iu.exec(header)?.[1]??"";
 const digitalSource=/<bibl\b(?=[^>]*\btype=["']digitalSource["'])[^>]*>([\s\S]*?)<\/bibl\s*>/iu.exec(header)?.[1]??"";
 const originalSource=/<bibl\b(?=[^>]*\btype=["']originalSource["'])[^>]*>([\s\S]*?)<\/bibl\s*>/iu.exec(header)?.[1]??"";
 const zero="https://creativecommons.org/publicdomain/zero/1.0/";
 const publicDomain="https://creativecommons.org/share-your-work/public-domain/";
 if(!runtime30DracorLicenseMatches(publication,"CC0 1.0",zero)||
    !runtime30DracorLicenseMatches(digitalSource,"CC0 1.0",zero)||
    !runtime30DracorLicenseMatches(originalSource,"public domain",publicDomain)) {
  fail("DraCor repository, digital transcription and original-work rights do not independently prove CC0 and public domain.","SOURCE_LICENSE_UNVERIFIED");
 }
 const body=/<body\b[^>]*>([\s\S]*?)<\/body\s*>/iu.exec(xml.slice(textElement.index))?.[1];
 if(typeof body!=="string"||body.length===0)fail("Pinned Romanian DraCor TEI has no body text.","SOURCE_TEXT_EMPTY");
 const blockTags="p|head|speaker|stage|sp|div|lg|l|ab|opener|closer|salute|signed|byline|castItem";
 const withBoundaries=body
  .replace(new RegExp("<(?:"+blockTags+")\\b[^>]*>","giu"),"\n")
  .replace(new RegExp("</(?:"+blockTags+")\\s*>","giu"),"\n")
  .replace(/<lb\b[^>]*\/?\s*>/giu," ")
  .replace(/<pb\b[^>]*\/?\s*>/giu,"\n")
  .replace(/<note\b[^>]*>[\s\S]*?<\/note\s*>/giu," ")
  .replace(/<[^>]+>/gu," ");
 const text=decodeRuntime30DracorXmlEntities(withBoundaries).normalize("NFC")
  .replace(/\r\n?/gu,"\n").replace(/[ \t]+/gu," ")
  .replace(/[ \t]*\n[ \t]*/gu,"\n").replace(/\n{3,}/gu,"\n\n").trim();
 const codePoints=Array.from(text).length;
 if(codePoints<DRACOR_MIN_CODE_POINTS||!/[ăâîșțĂÂÎȘȚ]/u.test(text)) {
  fail("Romanian DraCor body is too short or lacks Romanian orthographic evidence.","SOURCE_TEXT_TOO_SHORT");
 }
 return Object.freeze({title,author,publicationYear:Number(year),text,codePoints});
}
export async function fetchRuntime30PinnedDracorFile(source,deps={}) {
 assertApprovedTestValidationSource(source);
 if(source.sourceType!=="cc0-repository-file"||source.sourceRepo!==DRACOR_REPOSITORY||
    source.sourceCommit!==DRACOR_COMMIT||source.path!==DRACOR_PATH||
    source.blobSha!==DRACOR_BLOB_SHA1||source.blobSize!==DRACOR_BLOB_BYTES||
    source.licenseBlobSha!==DRACOR_LICENSE_BLOB_SHA1||source.licenseBlobSize!==DRACOR_LICENSE_BLOB_BYTES) {
  fail("DraCor acquisition requires the exact owner-authorized Romanian TEI and CC0 license blobs.","SOURCE_NOT_ALLOWLISTED");
 }
 const [teiBytes,licenseBytes]=await Promise.all([
  getBytes(DRACOR_RAW_URL,source.sourceId+" pinned Romanian DraCor TEI",2*1024*1024,deps),
  getBytes(DRACOR_LICENSE_RAW_URL,source.sourceId+" pinned DraCor repository CC0 licence",64*1024,deps)
 ]);
 if(teiBytes.length!==DRACOR_BLOB_BYTES||gitBlobSha1(teiBytes)!==DRACOR_BLOB_SHA1||
    licenseBytes.length!==DRACOR_LICENSE_BLOB_BYTES||gitBlobSha1(licenseBytes)!==DRACOR_LICENSE_BLOB_SHA1) {
  fail("Pinned Romanian DraCor TEI or repository licence failed exact Git blob identity/size verification.","SOURCE_HASH_MISMATCH");
 }
 let licenseText;
 try{licenseText=new TextDecoder("utf-8",{fatal:true}).decode(licenseBytes);}
 catch{fail("Pinned DraCor repository licence is not valid UTF-8.","SOURCE_ENCODING_INVALID");}
 return Object.freeze({bytes:teiBytes,licenseText,sourceUrl:DRACOR_RAW_URL,licenseUrl:DRACOR_LICENSE_RAW_URL,acquisitionRoute:"dracor-pinned-tei-and-cc0-license-git-blobs"});
}
export async function acquireRuntime30DracorWork(source,deps={}) {
 const file=await fetchRuntime30PinnedDracorFile(source,deps);
 let xml;
 try{xml=new TextDecoder("utf-8",{fatal:true}).decode(file.bytes);}
 catch{fail("Pinned Romanian DraCor TEI is not valid UTF-8.","SOURCE_ENCODING_INVALID");}
 const parsed=parseRuntime30DracorTeiDocument(source,xml,file.licenseText);
 const rawSha256=hash(file.bytes),textSha256=hash(new TextEncoder().encode(parsed.text));
 return {
  text:parsed.text,rawSha256,textSha256,rawBytes:file.bytes.length,
  license:source.workLicense,collectionLicense:source.collectionLicense,
  sourceUrl:file.sourceUrl,acquisitionRoute:file.acquisitionRoute,
  proofUrl:source.rightsProofUrl,sourceProofUrl:source.sourceProofUrl,
  licenseProofUrl:source.licenseProofUrl,collectionLicenseProofUrl:source.collectionLicenseProofUrl,
  rightsProofUrl:source.rightsProofUrl,authorProofUrl:source.authorProofUrl,
  acquiredAtUtc:new Date().toISOString(),sourceVersion:resolveRuntime30SourceVersion(source,rawSha256),
  sourceCommit:source.sourceCommit,sourcePath:source.path,sourceBlobSha1:source.blobSha,
  sourceBlobSha256:null,ocr:null,
  rights:Object.freeze({author:source.author,authorDeathDate:source.authorDeathDate,firstPublicationYear:source.firstPublicationYear,
   jurisdiction:source.rightsJurisdiction,publicDomainFrom:source.publicDomainFrom,
   workLicense:source.workLicense,collectionLicense:source.collectionLicense})
 };
}

async function acquireCc0(source,proof,deps){
 assertApprovedTestValidationSource(source);
 if(source.sourceRepo===DRACOR_REPOSITORY)return acquireRuntime30DracorWork(source,deps);
 if(isRuntime30McmEditorialQualityBlocked(source.textQuality)){
  fail("MCM work has an explicit editorial/source-review hold; legal authorization does not override the quality quarantine.","SOURCE_QUALITY_REVIEW_REQUIRED");
 }
 const item=proof.manifest.books.find(entry=>entry.path===source.path);
 const manifestTitle=source.repositoryBookTitle??source.title;
 if(!item||item.title!==manifestTitle||item.author!==source.author||item.locale!==source.locale||item.license!=="Public domain in the United States"||item.sacred_text===true)fail("Book does not match the pinned per-work manifest: "+source.sourceId,"SOURCE_MANIFEST_MISMATCH");
 if(/CC\s*BY|CC-BY|editorial layer.*subsist|transcription layer.*subsist/iu.test(String(item.source_note??"")))fail("Editorial rights exception in book source note.","SOURCE_LICENSE_DENIED");
 const file=await fetchRuntime30PinnedMcmFile(source,deps);
 let fileText;
 try{fileText=new TextDecoder("utf-8",{fatal:true}).decode(file.bytes);}catch{fail("Downloaded CC0 work is not valid UTF-8.","SOURCE_ENCODING_INVALID");}
 const metadata=fm(fileText);
 if(yaml(metadata,"license")!=="Public domain in the United States"||yaml(metadata,"language")?.split("-")[0]!==source.languageBase||yaml(metadata,"title")!==manifestTitle||yaml(metadata,"author")!==source.author)fail("Downloaded work frontmatter differs from the allowlist.","SOURCE_METADATA_MISMATCH");
 if(/CC\s*BY|CC-BY|editorial layer.*subsist|transcription layer.*subsist/iu.test(yaml(metadata,"source_note")??""))fail("Work frontmatter records excluded editorial rights.","SOURCE_LICENSE_DENIED");
 const text=normalizeRuntime30McmSourceText(fileText,source.segmentTitle);
 const segmentCodePoints=source.expectedSegmentCodePoints===undefined
  ?null:assertRuntime30McmSegmentCodePoints(source,text);
 const rawSha256=hash(file.bytes);
 return {
  text,rawSha256,textSha256:hash(new TextEncoder().encode(text)),rawBytes:file.bytes.length,
  license:item.license,sourceUrl:file.sourceUrl,acquisitionRoute:file.acquisitionRoute,proofUrl:source.licenseProofUrl,
  acquiredAtUtc:new Date().toISOString(),
  sourceVersion:resolveRuntime30SourceVersion(source,rawSha256),
  sourceCommit:source.sourceCommit??null,
  sourcePath:source.path??null,
  sourceEbookId:source.ebookId??null,
  sourceBlobSha1:source.blobSha??null,
  sourceBlobSha256:source.blobSha256??null,
  segmentTitle:source.segmentTitle??null,segmentCodePoints,ocr:null
 };
}
export async function acquireRuntime30SoranohaWork(source,proof,deps={}){
 assertApprovedTestValidationSource(source);
 const evidence=proof?.soranoha??proof;
 if(!evidence||evidence.manifestSha256!==SORANOHA_RELEASE||evidence.catalogSha256!==SORANOHA_CATALOG_SHA256||
    !evidence.manifest||!evidence.catalog||
    evidence.manifest.rights?.encoding!=="CC0-1.0"||
    evidence.manifest.catalog!=="snh:1:catalog:"+SORANOHA_CATALOG_SHA256){
  fail("Soranoha work acquisition requires the hash-verified pinned release, catalog and rights proof.","SOURCE_LICENSE_UNVERIFIED");
 }
 const work=evidence.manifest.works.find(item=>item.slug===source.workSlug);
 if(!work||work.rights!=="public-domain"){
  fail("Soranoha per-work manifest does not mark this exact text public domain.","SOURCE_LICENSE_DENIED");
 }
 const artifact=work.artifacts?.find(item=>item.type==="plaintext");
 if(!artifact||artifact.id!=="snh:1:plaintext:"+source.blobSha256||artifact.bytes!==source.blobBytes){
  fail("Soranoha plaintext artifact identity or byte length differs from the owner allowlist.","SOURCE_MANIFEST_MISMATCH");
 }
 const catalogWork=evidence.catalog.works.find(item=>item.slug===source.workSlug);
 const contributor=catalogWork?.contributors?.[0];
 if(!catalogWork||catalogWork.rights!=="public-domain"||catalogWork.title!==source.title||
    catalogWork.contributors?.length!==1||contributor?.relation_to_work!=="著者"||
    contributor.family_name+" "+contributor.given_name!==source.author||
    !String(catalogWork.first_published??"").includes(String(source.firstPublicationYear))){
  fail("Soranoha catalog does not verify the exact title, one original author and first-publication year.","SOURCE_AUTHORSHIP_INVALID");
 }
 if(!String(evidence.rightsText??"").includes("The underlying works")||
    !String(evidence.rightsText??"").includes("CC0")||
    !String(evidence.rightsText??"").includes("CC BY")){
  fail("Soranoha rights evidence does not distinguish work rights from encoding and metadata licences.","SOURCE_LICENSE_UNVERIFIED");
 }
 const url="https://raw.githubusercontent.com/"+SORANOHA_REPOSITORY+"/"+SORANOHA_COMMIT+"/"+source.path;
 const bytes=await getBytes(url,source.sourceId+" Soranoha plaintext",12*1024*1024,deps);
 const rawSha256=hash(bytes);
 if(bytes.length!==source.blobBytes||rawSha256!==source.blobSha256){
  fail("Soranoha plaintext bytes do not match the per-work SHA-256 and byte count.","SOURCE_HASH_MISMATCH");
 }
 let text;
 try{text=new TextDecoder("utf-8",{fatal:true}).decode(bytes).normalize("NFC");}
 catch{fail("Soranoha plaintext is not valid UTF-8.","SOURCE_ENCODING_INVALID");}
 text=text.replace(/\u0000/gu,"").trim();
 if(codePointLength(text)<MIN||!/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)){
  fail("Soranoha plaintext is too short or does not contain Japanese native script.","SOURCE_TEXT_TOO_SHORT");
 }
 return {
  text,rawSha256,textSha256:hash(new TextEncoder().encode(text)),rawBytes:bytes.length,
  license:source.workLicense,sourceUrl:url,acquisitionRoute:"soranoha-pinned-content-addressed-plaintext",
  proofUrl:source.licenseProofUrl,sourceProofUrl:source.sourceProofUrl,catalogProofUrl:source.catalogProofUrl,
  metadataAttribution:source.metadataAttribution,acquiredAtUtc:new Date().toISOString(),
  sourceVersion:"soranoha:"+SORANOHA_RELEASE+":"+source.workSlug+":"+rawSha256,
  sourceCommit:source.sourceCommit,sourcePath:source.path,sourceBlobSha256:rawSha256,ocr:null
 };
}
// Expose the pinned MCM acquisition boundary so source provenance is tested end-to-end.
export async function acquireRuntime30McmWork(source,proof,deps={}){
 return acquireCc0(source,proof,deps);
}
async function acquireGutenberg(source,deps){
 return acquireGutenbergInSequence(source,deps);
}
// Expose the exact work acquisition boundary so its rights/provenance result is tested end-to-end.
export async function acquireRuntime30GutenbergWork(source,deps={}){
 return acquireGutenbergInSequence(source,deps);
}
async function acquireGutenbergInSequence(source,deps){
 assertApprovedTestValidationSource(source);
 if(!source.additionalRightsEvidence){
  fail("Project Gutenberg source is missing the verified Brazilian territorial rights record.","SOURCE_LICENSE_UNVERIFIED");
 }
 const law=await getCachedBrazilianRightsProof(source,deps);
 const evidence=validateRuntime30BrazilianGutenbergRights(source,law.text);
 const file=await fetchRuntime30GutenbergSource(source,deps);
 let text=stripProjectGutenberg(file.text);
 if(source.translatorGrantStatement!==undefined){
  if(!text.startsWith(source.translatorGrantStatement)){
   fail("Translator public-domain grant must precede the acquired work text.","SOURCE_LICENSE_UNVERIFIED");
  }
  text=text.slice(source.translatorGrantStatement.length)
   .replace(/^\s*Based on Project Gutenberg English-language texts\.\s*/u,"")
   .trim();
 }
 return {
  text,rawSha256:hash(file.bytes),textSha256:hash(new TextEncoder().encode(text)),rawBytes:file.bytes.length,
  license:"Public domain in the USA",sourceUrl:file.sourceUrl,acquisitionRoute:file.acquisitionRoute,acquisitionFallbackReason:file.acquisitionFallbackReason,proofUrl:source.rightsProofUrl,
  additionalRightsEvidence:{...source.additionalRightsEvidence,...evidence,proofSha256:hash(law.bytes),retrievedProofSourceUrl:law.sourceUrl,proofProvider:law.proofProvider,proofFallbackReason:law.proofFallbackReason??null},
  acquiredAtUtc:new Date().toISOString(),ocr:null
 };
}
// RUNTIME30-FULL-RETRAIN-120K: rebuild the full 30-language model against the audited 200-source allowlist after MCM per-story provenance is validated.
export function verifyRuntime30IndonesianRightsEvidence(source,rightsText,authorText,lawText,options={}){
  assertApprovedTestValidationSource(source);
  if(source?.sourceType!=="commons-public-domain-scan"||source?.rightsJurisdiction!=="Indonesia"||
     typeof rightsText!=="string"||typeof authorText!=="string"||typeof lawText!=="string"){
   fail("Indonesian rights verification requires one pinned Indonesian scan and its three proof texts.","SOURCE_LICENSE_UNVERIFIED");
  }
  const rights=htmlText(rightsText),author=htmlText(authorText),law=htmlText(lawText);
  const explicitTerritorialProof=/Public domain in Indonesia/iu.test(rights)&&/Article 58/iu.test(rights);
  const commonsOriginProof=source.publicDomainProofBasis==="commons-pd-mark-origin-country-life-70-plus-indonesia-article-58"&&
   /public domain in its country of origin/iu.test(rights)&&
   /author['’]s life plus 70 years or fewer/iu.test(rights);
  const publishedDuringAuthorLife=Number.isSafeInteger(source.publicationYear)&&Number.isSafeInteger(source.authorDeathYear)&&source.publicationYear<=source.authorDeathYear;
  const publicDomainFromYear=Number.isSafeInteger(source.authorDeathYear)?source.authorDeathYear+71:NaN;
  const currentYear=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
  const termExpired=Number.isSafeInteger(publicDomainFromYear)&&publicDomainFromYear<=currentYear;
  const rightsFileSizeVerified=source.expectedFileBytes==null||rights.replace(/,/gu,"").includes(String(source.expectedFileBytes));
  const fileHashEvidenceValid=!source.expectedFileSha1||rights.toLowerCase().includes(source.expectedFileSha1.toLowerCase());
  if(!(explicitTerritorialProof||commonsOriginProof)||!rights.includes(source.title)||!rights.includes(source.author)||
     !rightsFileSizeVerified||!fileHashEvidenceValid||!author.includes(source.author)||
     !author.includes(String(source.authorDeathYear))||!publishedDuringAuthorLife||!termExpired||
     !verifyRuntime30IndonesianCopyrightLawText(law,{officialIndonesianPdf:options.officialIndonesianPdf===true})){
   fail("Indonesian work identity, origin-country public-domain declaration, author term or Article 58 evidence is insufficient.","SOURCE_LICENSE_UNVERIFIED");
  }
  return Object.freeze({
   jurisdiction:"Indonesia",
   rightsBasis:commonsOriginProof?"commons-origin-country-life-plus-70-and-article-58":"explicit-indonesian-public-domain-and-article-58",
   authorDeathYear:source.authorDeathYear,publicDomainFrom:publicDomainFromYear+"-01-01",
   firstPublicationYear:source.publicationYear
  });
}
/**
 * Validate only file pins that are actually supplied by the canonical source
 * record. null/undefined mean that Commons metadata has not been pinned yet;
 * every non-null size or SHA-1 remains a strict integrity requirement.
 * The caller must authorize the source against the owner registry first.
 */
export function verifyRuntime30IndonesianPdfPins(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length===0){
  fail("Indonesian PDF pin verification requires a source record and non-empty bytes.","SOURCE_SCAN_INVALID");
 }
 const expectedBytes=source.expectedFileBytes;
 if(expectedBytes!==undefined&&expectedBytes!==null&&
    (!Number.isSafeInteger(expectedBytes)||expectedBytes<1||bytes.length!==expectedBytes)){
  fail("Indonesian PDF differs from its pinned Commons file size/SHA-1.","SOURCE_FILE_HASH_MISMATCH");
 }
 const expectedSha1=source.expectedFileSha1;
 if(expectedSha1!==undefined&&expectedSha1!==null){
  if(typeof expectedSha1!=="string"||!/^[a-f0-9]{40}$/iu.test(expectedSha1)||
     createHash("sha1").update(bytes).digest("hex")!==expectedSha1.toLowerCase()){
   fail("Indonesian PDF differs from its pinned Commons file size/SHA-1.","SOURCE_FILE_HASH_MISMATCH");
  }
 }
 return true;
}
export function verifyRuntime30IndonesianPageCount(source,pageCount){
  assertApprovedTestValidationSource(source);
  if(!Number.isSafeInteger(pageCount)||pageCount<source.pdfPageRange.to||
     (source.expectedPageCount!==undefined&&pageCount!==source.expectedPageCount)){
   fail("Indonesian scan page count does not match its authorized page range and exact page-count pin.","SOURCE_SCAN_INCOMPLETE");
  }
  return true;
}
async function acquireIndonesian(source,deps){
 assertApprovedTestValidationSource(source);
 const reportProgress=detail=>{
  try{deps.onProgress?.(Object.freeze({sourceId:source.sourceId,...detail}));}
  catch{/* progress observers cannot change acquisition acceptance */}
 };
 const [rightsPage,authorPage]=await Promise.all([getText(source.rightsProofUrl,"Indonesian Commons rights",2000000,deps),getText(source.authorProofUrl,"Indonesian author",1500000,deps)]);
 const lawPage=await fetchRuntime30IndonesianLawProof(source,deps);
 verifyRuntime30IndonesianRightsEvidence(source,rightsPage.text,authorPage.text,lawPage.text,{
  officialIndonesianPdf:lawPage.proofProvider==="indonesia-bpk-official-pdf"
 });
 const brazilianLawPage=source.additionalRightsEvidence
  ? await getCachedBrazilianRightsProof(source,deps)
  : null;
 const brazilianRightsEvidence=brazilianLawPage
  ? validateRuntime30BrazilianGutenbergRights(source,brazilianLawPage.text)
  : null;
 if(brazilianRightsEvidence){
  reportProgress({event:"indonesian-brazil-territorial-rights-verified",article:41,
   jurisdiction:"Brazil",publicDomainFrom:brazilianRightsEvidence.publicDomainFrom});
 }
 const maximumBytes=source.maxBytes??15*1024*1024;
 reportProgress({event:"indonesian-scan-download-started",maximumBytes});
 const pdf=await getBytes(source.sourceUrl,source.sourceId,maximumBytes,deps);
 reportProgress({event:"indonesian-scan-download-completed",downloadedBytes:pdf.length});
 if(new TextDecoder().decode(pdf.slice(0,5))!=="%PDF-")fail("Indonesian source is not a PDF.","SOURCE_SCAN_INVALID");
 verifyRuntime30IndonesianPdfPins(source,pdf);
 return withRuntime30IndonesianOcrSlot(deps.signal,async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),"runtime30-test-id-"));
  try{
   await chmod(directory,0o700);
   const pdfPath=path.join(directory,"source.pdf"),prefix=path.join(directory,"page");
   await writeFile(pdfPath,pdf,{flag:"wx",mode:0o600});
   const info=await runRuntime30OcrCommand("pdfinfo",[pdfPath],{encoding:"utf8",maxBuffer:1000000,signal:deps.signal}),pageCount=/^Pages:\s*(\d+)/mu.exec(info.stdout);
   if(!pageCount)fail("Indonesian PDF page count is missing.","SOURCE_SCAN_INCOMPLETE");
   verifyRuntime30IndonesianPageCount(source,Number(pageCount[1]));
   reportProgress({event:"indonesian-ocr-page-range-verified",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,pdfPageCount:Number(pageCount[1])});
   reportProgress({event:"indonesian-ocr-render-started",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to});
   await runRuntime30OcrCommand("pdftoppm",["-f",String(source.pdfPageRange.from),"-l",String(source.pdfPageRange.to),"-r","80","-jpeg",pdfPath,prefix],{encoding:"utf8",maxBuffer:1000000,signal:deps.signal});
   const images=(await readdir(directory)).filter(name=>/^page-\d+\.jpg$/u.test(name)).sort((a,b)=>Number(a.match(/\d+/u)[0])-Number(b.match(/\d+/u)[0]));
   if(images.length!==source.pdfPageRange.to-source.pdfPageRange.from+1)fail("OCR conversion incomplete.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"indonesian-ocr-render-completed",renderedPages:images.length});
   reportProgress({event:"indonesian-ocr-pages-started",totalPages:images.length,pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,workerLimit:RUNTIME30_INDONESIAN_OCR_PAGE_WORKERS});
   const textPages=await runRuntime30IndonesianOcrPagesWithConcurrency(
    images,
    async(image,_index,signal)=>{
     const page=await runRuntime30OcrCommand("tesseract",[path.join(directory,image),"stdout","-l",source.ocrLanguage,"--psm","6"],{encoding:"utf8",maxBuffer:4000000,signal});
     return page.stdout;
    },
    {
     signal:deps.signal,
     pageFrom:source.pdfPageRange.from,
     onPageStarted:({pageNumber,completedPages,totalPages})=>
      reportProgress({event:"indonesian-ocr-page-started",pageNumber,completedPages,totalPages}),
     onPageCompleted:({pageNumber,completedPages,totalPages})=>
      reportProgress({event:"indonesian-ocr-page-completed",pageNumber,completedPages,totalPages})
    }
   );
   const text=textPages.join("\n").replace(/\f/gu,"\n").trim();
   const ocrCodePoints=Array.from(text).length;
   if(ocrCodePoints<MIN)fail("Indonesian OCR text too short.","SOURCE_TEXT_TOO_SHORT");
   reportProgress({event:"indonesian-ocr-text-validated",codePoints:ocrCodePoints,minimumCodePoints:MIN});
   const version=await runRuntime30OcrCommand("tesseract",["--version"],{encoding:"utf8",maxBuffer:100000,signal:deps.signal});
   return {text,rawSha256:hash(pdf),textSha256:hash(new TextEncoder().encode(text)),rawBytes:pdf.length,license:"Public domain in Indonesia",sourceUrl:source.sourceUrl,proofUrl:source.rightsProofUrl,lawProofUrl:lawPage.sourceUrl,lawProofSha256:hash(lawPage.bytes),lawProofProvider:lawPage.proofProvider,lawProofFallbackReason:lawPage.proofFallbackReason??null,
    ...(brazilianLawPage?{additionalRightsEvidence:{...source.additionalRightsEvidence,...brazilianRightsEvidence,proofSha256:hash(brazilianLawPage.bytes),retrievedProofSourceUrl:brazilianLawPage.sourceUrl,proofProvider:brazilianLawPage.proofProvider,proofFallbackReason:brazilianLawPage.proofFallbackReason??null}}:{}),
    ocr:{engine:"Tesseract",version:version.stdout.split("\n")[0],languageModel:source.ocrLanguage,pageRange:source.pdfPageRange,sourceVariety:source.sourceVariety??null,unreviewed:true}};
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}
/**
 * Acquire one independently pinned Hindi public-domain scan. The exact PDF is
 * kept only in a private temp directory; OCR text is transient and script-checked.
 */
export function verifyRuntime30HindiRightsEvidence(source,rightsText,authorText,lawText){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="commons-hindi-public-domain-scan"||
    !["India","India and Brazil"].includes(source?.rightsJurisdiction)||
    typeof rightsText!=="string"||typeof authorText!=="string"||typeof lawText!=="string"){
  fail("Hindi rights verification requires one exact owner-approved scan and its pinned title/author/statute evidence.","SOURCE_LICENSE_UNVERIFIED");
 }
 const rights=htmlText(rightsText),author=htmlText(authorText),law=htmlText(lawText);
 const shukla=source.sourceId==="commons-hi-hindi-sahitya-ka-itihas-1929";
 const titleIdentity=shukla?rights.includes("Hindi Sahitya Ka Itihas"):rights.includes(source.title);
 const pageCountIdentity=new RegExp(String(source.expectedPageCount)+"\\s+pages","iu").test(rights);
 const fileIdentity=rights.includes(source.author)&&titleIdentity&&
  rights.includes(String(source.publicationYear))&&
  rights.replace(/,/gu,"").includes(String(source.expectedFileBytes))&&
  rights.toLowerCase().includes(source.expectedFileSha1.toLowerCase())&&pageCountIdentity;
 const markedPublicDomain=/public domain/iu.test(rights)&&
  (/India/iu.test(rights)||/country of origin|source country/iu.test(rights));
 const authorYearText=author.replace(/[०-९]/gu,digit=>String("०१२३४५६७८९".indexOf(digit)));
 const authorYearRange=new RegExp(String(source.authorBirthYear)+"\\s*[–—-]\\s*"+String(source.authorDeathYear),"u").test(authorYearText);
 const authorBirthAndDeathYears=authorYearText.includes(String(source.authorBirthYear))&&authorYearText.includes(String(source.authorDeathYear));
 const authorLifeDatesVerified=authorYearRange||authorBirthAndDeathYears;
 const authorIdentity=author.includes(source.authorNative)&&authorLifeDatesVerified&&authorYearText.includes(String(source.publicationYear))&&
  (shukla?(author.includes("साहित्य")&&author.includes("इतिहास")):author.includes(source.author));
 const lawMatches=/SECTION 22/iu.test(law)&&/published within the lifetime of the author/iu.test(law)&&
  /sixty years/iu.test(law)&&/beginning of the calendar year next following the year in which the author dies/iu.test(law);
 const termStart=Number.isSafeInteger(source.authorDeathYear)?source.authorDeathYear+61:NaN;
 const expectedIndiaPublicDomainFrom=Number.isSafeInteger(termStart)?termStart+"-01-01":null;
 const recordedIndiaPublicDomainFrom=source.publicDomainFromIndia??source.publicDomainFrom;
 const now=new Date().getUTCFullYear();
 if(!fileIdentity||!markedPublicDomain||!authorIdentity||!lawMatches||
    source.publicationYear>source.authorDeathYear||
    expectedIndiaPublicDomainFrom!==recordedIndiaPublicDomainFrom||
    termStart>now){
  fail("Hindi scan does not prove its exact title, author, edition, SHA-1, page count, Indian public-domain status and Section 22 term.","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({jurisdiction:"India",rightsBasis:"india-copyright-act-1957-section-22-life-plus-60",
  authorBirthYear:source.authorBirthYear,authorDeathYear:source.authorDeathYear,
  publicDomainFrom:expectedIndiaPublicDomainFrom,sharedPublicDomainFrom:source.publicDomainFrom,
  firstPublicationYear:source.publicationYear,verifiedSha1:source.expectedFileSha1,
  verifiedFileBytes:source.expectedFileBytes,expectedPageCount:source.expectedPageCount});
}
export function verifyRuntime30UrduRightsEvidence(source,rightsText,authorText,lawText,options={}){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="commons-urdu-public-domain-scan"||source?.languageBase!=="ur"||
    source?.rightsJurisdiction!=="India"||typeof rightsText!=="string"||
    typeof authorText!=="string"||typeof lawText!=="string"){
  fail("Urdu rights verification requires one individually pinned Commons scan and its author/statute proofs.","SOURCE_LICENSE_UNVERIFIED");
 }
 const rights=htmlText(rightsText),author=htmlText(authorText),law=htmlText(lawText);
 const fileIdentity=rights.includes(source.title)&&rights.includes(String(source.publicationYear))&&
  rights.replace(/,/gu,"").includes(String(source.expectedFileBytes))&&
  rights.toLowerCase().includes(source.expectedFileSha1.toLowerCase())&&
  new RegExp(String(source.expectedPageCount)+"\\s+pages","iu").test(rights);
 const commonsPdm=/public domain in its country of origin/iu.test(rights)&&
  /author.{0,2}s life plus \d+ years or fewer/iu.test(rights)&&
  /free of known restrictions under copyright law/iu.test(rights)&&
  /Creative Commons Public Domain Mark 1\.0/iu.test(rights);
 const authorBirthEvidence=Number.isSafeInteger(source.authorBirthYear)
  ?author.includes(String(source.authorBirthYear))
  :source.sourceId==="commons-ur-tota-kahani-1801"&&source.authorBirthYear===null&&
   source.authorBirthYearUnavailableBasis==="Haidar Bakhsh Haidari's precise birth year is not established in the retrieved author authorities: Rekhta records a birth interval of 1768/69, not one calendar year, and the CiNii authority record DA15193655 records his identity and death year 1828 without a birth year. The registry therefore leaves authorBirthYear null rather than inventing a year. Commons' file authority and the CiNii authority record identify the work's author as deceased in 1828; Rekhta gives an earlier conflicting death year, 1823. The later documented year, 1828, is used conservatively for both territorial term calculations."&&author.includes("1768/69")&&author.includes("1828");
 const authorEvidence=authorIdentityMatches(author,source.author)&&authorBirthEvidence&&
  author.includes(String(source.authorDeathYear));
 const lawEvidence=/SECTION\s+22/iu.test(law)&&/published within the lifetime of the author/iu.test(law)&&
  /sixty years/iu.test(law)&&
  /beginning of the calendar year next following the year in which the author dies/iu.test(law);
 const termStart=Number.isSafeInteger(source.authorDeathYear)?source.authorDeathYear+61:NaN;
 const publicDomainFrom=Number.isSafeInteger(termStart)?termStart+"-01-01":null;
 const currentYear=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
 if(!fileIdentity||!commonsPdm||!authorEvidence||!lawEvidence||
    source.publicationYear>source.authorDeathYear||publicDomainFrom!==source.publicDomainFrom||
    !Number.isSafeInteger(termStart)||termStart>currentYear){
  fail("Urdu scan lacks exact Commons title/hash/size/pages, author lifetime evidence, Public Domain Mark or India Section 22 term.","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({jurisdiction:"India",rightsBasis:"india-copyright-act-1957-section-22-life-plus-60-and-commons-public-domain-mark",
  authorBirthYear:source.authorBirthYear,authorDeathYear:source.authorDeathYear,publicDomainFrom,
  firstPublicationYear:source.publicationYear,verifiedSha1:source.expectedFileSha1,
  verifiedFileBytes:source.expectedFileBytes,expectedPageCount:source.expectedPageCount});
}
export function verifyRuntime30UrduPdfPins(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length===0)
  fail("Urdu PDF pin verification requires a source record and non-empty bytes.","SOURCE_SCAN_INVALID");
 if(!Number.isSafeInteger(source.expectedFileBytes)||bytes.length!==source.expectedFileBytes||
    typeof source.expectedFileSha1!=="string"||!/^[a-f0-9]{40}$/iu.test(source.expectedFileSha1)||
    createHash("sha1").update(bytes).digest("hex")!==source.expectedFileSha1.toLowerCase()){
  fail("Urdu PDF differs from its Commons byte size or SHA-1 pin.","SOURCE_FILE_HASH_MISMATCH");
 }
 return true;
}
export function verifyRuntime30HindiPdfPins(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length===0){
  fail("Hindi PDF pin verification requires a source record and non-empty bytes.","SOURCE_SCAN_INVALID");
 }
 if(!Number.isSafeInteger(source.expectedFileBytes)||source.expectedFileBytes<1||
    bytes.length!==source.expectedFileBytes||
    typeof source.expectedFileSha1!=="string"||!/^[a-f0-9]{40}$/iu.test(source.expectedFileSha1)||
    createHash("sha1").update(bytes).digest("hex")!==source.expectedFileSha1.toLowerCase()){
  fail("Hindi source PDF differs from its pinned Commons byte size or SHA-1.","SOURCE_FILE_HASH_MISMATCH");
 }
 return true;
}
async function acquireHindi(source,deps){
 assertApprovedTestValidationSource(source);
 const reportProgress=detail=>{
  try{deps.onProgress?.(Object.freeze({sourceId:source.sourceId,...detail}));}
  catch{/* observers do not change acceptance */}
 };
 const [rightsPage,authorPage,lawPage,brazilianLawPage]=await Promise.all([
  getText(source.rightsProofUrl,"Hindi Commons public-domain proof",2_000_000,deps),
  getText(source.authorProofUrl,"Hindi author identity proof",1_500_000,deps),
  getText(source.lawProofUrl,"Indian Copyright Act Section 22",1_000_000,deps),
  source.additionalRightsEvidence?getCachedBrazilianRightsProof(source,deps):Promise.resolve(null)
 ]);
 const rights=verifyRuntime30HindiRightsEvidence(source,rightsPage.text,authorPage.text,lawPage.text);
 const brazilianRights=brazilianLawPage
  ?validateRuntime30BrazilianGutenbergRights(source,brazilianLawPage.text)
  :null;
 if(source.additionalRightsEvidence&&!brazilianRights){
  fail("Hindi scan requires verified Brazilian Article 41 proof for its shared public-domain claim.","SOURCE_LICENSE_UNVERIFIED");
 }
 if(brazilianRights){
  reportProgress({event:"hindi-brazil-territorial-rights-verified",article:41,
   publicDomainFrom:brazilianRights.publicDomainFrom,proofProvider:brazilianLawPage.proofProvider??"unknown"});
 }
 reportProgress({event:"hindi-scan-download-started",maximumBytes:source.maxBytes});
 const pdf=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,deps);
 reportProgress({event:"hindi-scan-download-completed",downloadedBytes:pdf.length});
 if(new TextDecoder().decode(pdf.slice(0,5))!=="%PDF-")fail("Hindi source is not a PDF.","SOURCE_SCAN_INVALID");
 verifyRuntime30HindiPdfPins(source,pdf);
 return withRuntime30IndonesianOcrSlot(deps.signal,async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),"runtime30-test-hi-"));
  try{
   await chmod(directory,0o700);
   const pdfPath=path.join(directory,"source.pdf"),prefix=path.join(directory,"page");
   await writeFile(pdfPath,pdf,{flag:"wx",mode:0o600});
   const info=await runRuntime30OcrCommand("pdfinfo",[pdfPath],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const pageCount=/^Pages:\s*(\d+)/mu.exec(info.stdout);
   if(!pageCount||Number(pageCount[1])!==source.expectedPageCount||Number(pageCount[1])<source.pdfPageRange.to){
    fail("Hindi scan page count differs from its pinned PDF or OCR range.","SOURCE_SCAN_INCOMPLETE");
   }
   reportProgress({event:"hindi-ocr-page-range-verified",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,pdfPageCount:Number(pageCount[1])});
   reportProgress({event:"hindi-ocr-render-started",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,dpi:source.ocrDpi});
   await runRuntime30OcrCommand("pdftoppm",["-f",String(source.pdfPageRange.from),"-l",String(source.pdfPageRange.to),"-r",String(source.ocrDpi),"-jpeg",pdfPath,prefix],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const images=(await readdir(directory)).filter(name=>/^page-\d+\.jpg$/u.test(name)).sort((a,b)=>Number(a.match(/\d+/u)[0])-Number(b.match(/\d+/u)[0]));
   if(images.length!==source.pdfPageRange.to-source.pdfPageRange.from+1)fail("Hindi OCR rendering did not produce every pinned page.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"hindi-ocr-render-completed",renderedPages:images.length});
   const textPages=await runRuntime30IndonesianOcrPagesWithConcurrency(images,
    async(image,_index,signal)=>{
     const page=await runRuntime30OcrCommand("tesseract",[path.join(directory,image),"stdout","-l",source.ocrLanguage,"--psm","6"],{encoding:"utf8",maxBuffer:4_000_000,signal});
     return page.stdout;
    },{
     signal:deps.signal,pageFrom:source.pdfPageRange.from,
     onPageStarted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"hindi-ocr-page-started",pageNumber,completedPages,totalPages}),
     onPageCompleted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"hindi-ocr-page-completed",pageNumber,completedPages,totalPages})
    });
   const text=textPages.join("\n").replace(/\f/gu,"\n").normalize("NFC").trim();
   const codePoints=Array.from(text).length;
   const letters=Array.from(text).filter(character=>/\p{L}/u.test(character));
   const devanagariLetters=letters.filter(character=>/\p{Script=Devanagari}/u.test(character));
   if(codePoints<MIN||devanagariLetters.length<MIN||letters.length===0||
      devanagariLetters.length/letters.length<0.55||text.includes("\uFFFD")){
    fail("Hindi OCR did not produce sufficient clean Devanagari-dominant text from the pinned scan.","SOURCE_LANGUAGE_MISMATCH");
   }
   reportProgress({event:"hindi-ocr-text-validated",codePoints,devanagariLetterCount:devanagariLetters.length,letterCount:letters.length});
   const version=await runRuntime30OcrCommand("tesseract",["--version"],{encoding:"utf8",maxBuffer:100_000,signal:deps.signal});
   return {
    text,rawSha256:hash(pdf),textSha256:hash(new TextEncoder().encode(text)),rawBytes:pdf.length,
    license:resolveRuntime30AcquiredWorkLicense(source),
    sourceUrl:source.sourceUrl,proofUrl:source.rightsProofUrl,
    authorProofUrl:source.authorProofUrl,lawProofUrl:source.lawProofUrl,
    ...(secondaryAuthorPage?{secondaryAuthorProofUrl:source.secondaryAuthorProofUrl,secondaryAuthorProofSha256:hash(secondaryAuthorPage.bytes)}:{}),
    rightsProofSha256:hash(rightsPage.bytes),authorProofSha256:hash(authorPage.bytes),lawProofSha256:hash(lawPage.bytes),
    ...(brazilianLawPage?{
     brazilianLawProofUrl:brazilianLawPage.sourceUrl,
     brazilianLawProofSha256:hash(brazilianLawPage.bytes),
     brazilianLawProofProvider:brazilianLawPage.proofProvider??"unknown"
    }:{}),
    acquiredAtUtc:new Date().toISOString(),
    ocr:{engine:"Tesseract",version:version.stdout.split("\n")[0],languageModel:source.ocrLanguage,
     pageRange:source.pdfPageRange,renderDpi:source.ocrDpi,renderedPages:images.length,
     devanagariLetterCount:devanagariLetters.length,letterCount:letters.length,
     unreviewed:true,qualityTier:"unreviewed-machine-ocr"}
   };
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}
async function acquireUrdu(source,deps){
 assertApprovedTestValidationSource(source);
 const reportProgress=detail=>{try{deps.onProgress?.(Object.freeze({sourceId:source.sourceId,...detail}));}catch{/* observers do not change acceptance */}};
 const [rightsPage,authorPage,secondaryAuthorPage,lawPage,brazilianLawPage]=await Promise.all([
  getText(source.rightsProofUrl,"Urdu Commons public-domain proof",2_000_000,deps),
  getText(source.authorProofUrl,"Urdu author identity proof",1_500_000,deps),
  source.secondaryAuthorProofUrl?getText(source.secondaryAuthorProofUrl,"Urdu secondary author authority proof",1_000_000,deps):Promise.resolve(null),
  getText(source.lawProofUrl,"Indian Copyright Act Section 22",1_000_000,deps),
  source.additionalRightsEvidence?getCachedBrazilianRightsProof(source,deps):Promise.resolve(null)
 ]);
 const combinedAuthorEvidence=[authorPage.text,secondaryAuthorPage?.text??""].join("\\n");
 verifyRuntime30UrduRightsEvidence(source,rightsPage.text,combinedAuthorEvidence,lawPage.text);
 const brazilianRightsEvidence=brazilianLawPage
  ?validateRuntime30BrazilianGutenbergRights(source,brazilianLawPage.text)
  :null;
 if(brazilianRightsEvidence){
  reportProgress({event:"urdu-brazil-territorial-rights-verified",article:41,
   jurisdiction:"Brazil",publicDomainFrom:brazilianRightsEvidence.publicDomainFrom});
 }
 reportProgress({event:"urdu-scan-download-started",maximumBytes:source.maxBytes});
 const pdf=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,deps);
 reportProgress({event:"urdu-scan-download-completed",downloadedBytes:pdf.length});
 if(new TextDecoder().decode(pdf.slice(0,5))!=="%PDF-")fail("Urdu source is not a PDF.","SOURCE_SCAN_INVALID");
 verifyRuntime30UrduPdfPins(source,pdf);
 return withRuntime30IndonesianOcrSlot(deps.signal,async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),"runtime30-test-ur-"));
  try{
   await chmod(directory,0o700);
   const pdfPath=path.join(directory,"source.pdf"),prefix=path.join(directory,"page");
   await writeFile(pdfPath,pdf,{flag:"wx",mode:0o600});
   const info=await runRuntime30OcrCommand("pdfinfo",[pdfPath],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const pageCount=/^Pages:\s*(\d+)/mu.exec(info.stdout);
   if(!pageCount||Number(pageCount[1])!==source.expectedPageCount||Number(pageCount[1])<source.pdfPageRange.to){
    fail("Urdu scan page count differs from its pinned Commons PDF or OCR range.","SOURCE_SCAN_INCOMPLETE");
   }
   reportProgress({event:"urdu-ocr-page-range-verified",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,pdfPageCount:Number(pageCount[1])});
   reportProgress({event:"urdu-ocr-render-started",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,dpi:source.ocrDpi});
   await runRuntime30OcrCommand("pdftoppm",["-f",String(source.pdfPageRange.from),"-l",String(source.pdfPageRange.to),"-r",String(source.ocrDpi),"-jpeg",pdfPath,prefix],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const images=(await readdir(directory)).filter(name=>/^page-\d+\.jpg$/u.test(name)).sort((a,b)=>Number(a.match(/\d+/u)[0])-Number(b.match(/\d+/u)[0]));
   if(images.length!==source.pdfPageRange.to-source.pdfPageRange.from+1)fail("Urdu OCR rendering did not produce every pinned page.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"urdu-ocr-render-completed",renderedPages:images.length});
   const textPages=await runRuntime30IndonesianOcrPagesWithConcurrency(images,
    async(image,_index,signal)=>{
     const page=await runRuntime30OcrCommand("tesseract",[path.join(directory,image),"stdout","-l",source.ocrLanguage,"--psm","6"],{encoding:"utf8",maxBuffer:4_000_000,signal});
     return page.stdout;
    },{
     signal:deps.signal,pageFrom:source.pdfPageRange.from,
     onPageStarted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"urdu-ocr-page-started",pageNumber,completedPages,totalPages}),
     onPageCompleted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"urdu-ocr-page-completed",pageNumber,completedPages,totalPages})
    });
   const text=textPages.join("\n").replace(/\f/gu,"\n").normalize("NFC").trim();
   const codePoints=Array.from(text).length;
   const letters=Array.from(text).filter(character=>/\p{L}/u.test(character));
   const arabicScriptLetters=letters.filter(character=>/\p{Script=Arabic}/u.test(character));
   const urduSpecificLetters=letters.filter(character=>/[ٹڈڑںھۓےگچپژ]/u.test(character));
   if(codePoints<MIN||arabicScriptLetters.length<MIN||letters.length===0||
      arabicScriptLetters.length/letters.length<0.55||urduSpecificLetters.length<10||text.includes("\uFFFD")){
    fail("Urdu OCR did not produce sufficient clean Urdu Arabic-script-dominant text from the pinned scan.","SOURCE_LANGUAGE_MISMATCH");
   }
   reportProgress({event:"urdu-ocr-text-validated",codePoints,arabicScriptLetterCount:arabicScriptLetters.length,urduSpecificLetterCount:urduSpecificLetters.length,letterCount:letters.length});
   const version=await runRuntime30OcrCommand("tesseract",["--version"],{encoding:"utf8",maxBuffer:100_000,signal:deps.signal});
   return {
    text,rawSha256:hash(pdf),textSha256:hash(new TextEncoder().encode(text)),rawBytes:pdf.length,
    license:resolveRuntime30AcquiredWorkLicense(source),
    sourceUrl:source.sourceUrl,proofUrl:source.rightsProofUrl,
    authorProofUrl:source.authorProofUrl,lawProofUrl:source.lawProofUrl,
    rightsProofSha256:hash(rightsPage.bytes),authorProofSha256:hash(authorPage.bytes),lawProofSha256:hash(lawPage.bytes),
    ...(brazilianLawPage?{additionalRightsEvidence:{...source.additionalRightsEvidence,...brazilianRightsEvidence,
      proofSha256:hash(brazilianLawPage.bytes),retrievedProofSourceUrl:brazilianLawPage.sourceUrl,
      proofProvider:brazilianLawPage.proofProvider,proofFallbackReason:brazilianLawPage.proofFallbackReason??null}}:{}),
    acquiredAtUtc:new Date().toISOString(),
    ocr:{engine:"Tesseract",version:version.stdout.split("\n")[0],languageModel:source.ocrLanguage,
     pageRange:source.pdfPageRange,renderDpi:source.ocrDpi,renderedPages:images.length,
     arabicScriptLetterCount:arabicScriptLetters.length,letterCount:letters.length,
     sourceVariety:source.sourceVariety??null,unreviewed:true,qualityTier:"unreviewed-machine-ocr"}
   };
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}
function verifyRuntime30TamilSriLankaRightsEvidence(source,rightsText,authorText,sriLankaLawText,brazilLawText,options={}){
 const rights=htmlText(rightsText),author=htmlText(authorText),sriLankaLaw=htmlText(sriLankaLawText),brazilLaw=htmlText(brazilLawText);
 const fileIdentity=rights.includes(source.title)&&rights.includes(source.authorNative)&&
  rights.includes(String(source.publicationYear))&&rights.replace(/,/gu,"").includes(String(source.expectedFileBytes))&&
  rights.toLowerCase().includes(source.expectedFileSha1.toLowerCase())&&/202 pages/iu.test(rights)&&
  /public domain/iu.test(rights)&&/life plus 70 years/iu.test(rights)&&/public domain mark 1\.0/iu.test(rights);
 const authorIdentity=author.includes(source.author)&&author.includes("April 18, 1858")&&
  author.includes("November 2, 1917")&&/Tamil/iu.test(author)&&/Thenmozhi Varalaru\s*\(1920\)/iu.test(author);
 const sriLankaTerm=/SECTION\s+13/iu.test(sriLankaLaw)&&/seventy years from the date of his death/iu.test(sriLankaLaw)&&
  /end of the calendar year/iu.test(sriLankaLaw);
 const brazilTerm=/ART\.\s*41/iu.test(brazilLaw)&&/setenta anos/iu.test(brazilLaw)&&
  /falecimento/iu.test(brazilLaw)&&/obras póstumas/iu.test(brazilLaw);
 const sriLankaPublicDomainYear=Number.isSafeInteger(source.authorDeathYear)?source.authorDeathYear+71:NaN;
 const brazilPublicDomainYear=Number.isSafeInteger(source.authorDeathYear)?source.authorDeathYear+71:NaN;
 const commonPublicDomainYear=Math.max(sriLankaPublicDomainYear,brazilPublicDomainYear);
 const expectedPublicDomainFrom=Number.isSafeInteger(commonPublicDomainYear)?commonPublicDomainYear+"-01-01":null;
 const currentYear=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
 if(!fileIdentity||!authorIdentity||!sriLankaTerm||!brazilTerm||
    source.publicationYear<=source.authorDeathYear||source.authorDeathDate!=="1917-11-02"||
    source.authorBirthDate!=="1858-04-18"||source.authorBirthYear!==1858||
    !Number.isSafeInteger(commonPublicDomainYear)||commonPublicDomainYear>currentYear||
    expectedPublicDomainFrom!==source.publicDomainFrom||
    source.publicDomainProofBasis!=="Sri Lanka Intellectual Property Act No. 36 of 2003 Section 13(1) protects literary works during the author's life and seventy years after death; Section 13(6) extends each term through the end of the calendar year. A. Muthuthambi Pillai died on 2 November 1917, so protection expired on 31 December 1987 and the work has been public domain in Sri Lanka since 1 January 1988. Brazil Law No. 9.610/1998 Article 41 and its sole paragraph apply the same seventy-year post-death term to posthumous works, so the work has been public domain in Brazil since 1 January 1988. Wikimedia Commons identifies the exact 1920 Tamil edition, author and 202-page DjVu scan, records SHA-1 305929ccc99e49586a9fe07900de3ed0682ffb1c and 43,518,910 bytes, and applies Public Domain Mark 1.0 to the scan; the Mark is not relied on as the underlying-text rights basis."){
  fail("Tamil Thenmozhi Varalaru lacks exact Commons scan identity/hash, author lifespan, Sri Lankan Section 13(1)/(6) or Brazilian Article 41 posthumous-work evidence.","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({jurisdiction:"Sri Lanka and Brazil",rightsBasis:"sri-lanka-ip-act-2003-section-13-1-6-plus-brazil-law-9610-1998-article-41",
  authorBirthYear:source.authorBirthYear,authorDeathYear:source.authorDeathYear,authorDeathDate:source.authorDeathDate,
  publicDomainFrom:expectedPublicDomainFrom,verifiedSha1:source.expectedFileSha1,
  verifiedFileBytes:source.expectedFileBytes,expectedPageCount:source.expectedPageCount});
}

export function verifyRuntime30TamilRightsEvidence(source,rightsText,authorText,indiaLawText,brazilLawText,options={}){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="commons-tamil-public-domain-scan"||source?.languageBase!=="ta"||
    typeof rightsText!=="string"||typeof authorText!=="string"||typeof indiaLawText!=="string"||typeof brazilLawText!=="string"){
  fail("Tamil public-domain verification requires the exact Commons scan, author identity and Indian/Brazilian posthumous-work statutes.","SOURCE_LICENSE_UNVERIFIED");
 }
 if(source.rightsJurisdiction==="Sri Lanka and Brazil") return verifyRuntime30TamilSriLankaRightsEvidence(source,rightsText,authorText,indiaLawText,brazilLawText,options);
 if(source.rightsJurisdiction!=="India and Brazil") fail("Tamil scan has an unsupported territorial rights basis.","SOURCE_LICENSE_UNVERIFIED");
 const rights=htmlText(rightsText),author=htmlText(authorText),indiaLaw=htmlText(indiaLawText),brazilLaw=htmlText(brazilLawText);
 const fileIdentity=rights.includes(source.title)&&rights.includes(source.author)&&rights.includes(String(source.publicationYear))&&
  rights.includes(String(source.firstPublicationYear))&&rights.replace(/,/gu,"").includes(String(source.expectedFileBytes))&&
  rights.toLowerCase().includes(source.expectedFileSha1.toLowerCase())&&/124 pages/iu.test(rights)&&
  /public domain/iu.test(rights)&&/out_of_copyright/iu.test(rights)&&/public domain mark 1\.0/iu.test(rights);
 const authorIdentity=author.includes(source.author)&&author.includes(String(source.authorDeathYear))&&
  author.includes("Tamil")&&/archive\.org\/details\/in\.ernet\.dli\.2015\.293207/iu.test(author);
 const indiaTerm=/SECTION\s+24/iu.test(indiaLaw)&&/posthumous/iu.test(indiaLaw)&&/sixty years/iu.test(indiaLaw)&&
  /beginning of the calendar year next following/iu.test(indiaLaw)&&/first published/iu.test(indiaLaw);
 const brazilTerm=/ART\.\s*41/iu.test(brazilLaw)&&/setenta anos/iu.test(brazilLaw)&&
  /falecimento/iu.test(brazilLaw)&&/obras póstumas/iu.test(brazilLaw);
 const indiaPublicDomainYear=Number.isSafeInteger(source.firstPublicationYear)?source.firstPublicationYear+61:NaN;
 const brazilPublicDomainYear=Number.isSafeInteger(source.authorDeathYear)?source.authorDeathYear+71:NaN;
 const commonPublicDomainYear=Math.max(indiaPublicDomainYear,brazilPublicDomainYear);
 const expectedPublicDomainFrom=Number.isSafeInteger(commonPublicDomainYear)?commonPublicDomainYear+"-01-01":null;
 const currentYear=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
 if(!fileIdentity||!authorIdentity||!indiaTerm||!brazilTerm||source.publicationYear<source.firstPublicationYear||
    source.publicationYear>currentYear||source.authorDeathYear>=source.firstPublicationYear||
    !Number.isSafeInteger(commonPublicDomainYear)||commonPublicDomainYear>currentYear||expectedPublicDomainFrom!==source.publicDomainFrom||
    source.publicDomainProofBasis!=="India Copyright Act 1957 Section 24: posthumous literary work term is sixty years from the beginning of the calendar year following first publication; the Commons/DLI record carries 1858 as the earliest catalogue citation while the scanned edition's title page bears 1898, so 1858 is used conservatively as the first-publication year; the Indian term expired on 31 December 1918 and the work has been public domain in India since 1919-01-01. Brazil Law No. 9.610/1998 Article 41 and its sole paragraph apply a seventy-year post-death term to posthumous works; Thandavaraya Mudaliar died in 1850, so the term expired on 31 December 1920 and the work has been public domain in Brazil since 1921-01-01. The later common territorial date is 1921-01-01. Wikimedia Commons identifies this 1898 scan as public domain and carries the Public Domain Mark 1.0; Digital Library of India metadata states Out_of_copyright."){
  fail("Tamil scan lacks the exact Commons file/rights metadata, author death evidence, India Section 24 posthumous term or Brazil Article 41 posthumous term.","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({jurisdiction:"India and Brazil",rightsBasis:"india-copyright-act-1957-section-24-posthumous-plus-brazil-law-9610-1998-article-41",
  authorDeathYear:source.authorDeathYear,firstPublicationYear:source.firstPublicationYear,editionYear:source.publicationYear,
  indiaPublicDomainFrom:indiaPublicDomainYear+"-01-01",brazilPublicDomainFrom:brazilPublicDomainYear+"-01-01",
  publicDomainFrom:expectedPublicDomainFrom,verifiedSha1:source.expectedFileSha1,verifiedFileBytes:source.expectedFileBytes,expectedPageCount:source.expectedPageCount});
}
export function verifyRuntime30TamilScanPins(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length===0)
  fail("Tamil scan pin verification requires a source record and non-empty bytes.","SOURCE_SCAN_INVALID");
 if(!Number.isSafeInteger(source.expectedFileBytes)||bytes.length!==source.expectedFileBytes||
    typeof source.expectedFileSha1!=="string"||!/^[a-f0-9]{40}$/iu.test(source.expectedFileSha1)||
    createHash("sha1").update(bytes).digest("hex")!==source.expectedFileSha1.toLowerCase()){
  fail("Tamil Commons scan differs from its exact byte-size or SHA-1 pin.","SOURCE_FILE_HASH_MISMATCH");
 }
 return true;
}
export function verifyRuntime30TamilPdfPins(source,bytes){
 return verifyRuntime30TamilScanPins(source,bytes);
}
export function verifyRuntime30TamilDjvuHeader(bytes){
 // IFF/DjVu is AT&TFORM, a four-byte big-endian payload length, then DJVU/DJVM.
 if(!(bytes instanceof Uint8Array)||bytes.length<16||
    String.fromCharCode(...bytes.subarray(0,8))!=="AT&TFORM"||
    !["DJVU","DJVM"].includes(String.fromCharCode(...bytes.subarray(12,16)))){
  fail("Tamil DjVu scan does not have a valid AT&TFORM size field and DJVU/DJVM signature.","SOURCE_SCAN_INVALID");
 }
 return true;
}
async function acquireTamil(source,deps){
 assertApprovedTestValidationSource(source);
 const reportProgress=detail=>{try{deps.onProgress?.(Object.freeze({sourceId:source.sourceId,...detail}));}catch{/* progress observers cannot change acquisition acceptance */}};
 const [rightsPage,authorPage,primaryLawPage,secondaryLawPage]=await Promise.all([
  getText(source.rightsProofUrl,"Tamil Commons public-domain proof",2_000_000,deps),
  getText(source.authorProofUrl,"Tamil author identity proof",1_500_000,deps),
  getText(source.lawProofUrl,"Tamil first-territory copyright statute",1_500_000,deps),
  getText(source.brazilLawProofUrl,"Brazil Copyright Law Article 41",1_500_000,deps)
 ]);
 verifyRuntime30TamilRightsEvidence(source,rightsPage.text,authorPage.text,primaryLawPage.text,secondaryLawPage.text);
 const scanFormat=source.scanFormat;
 if(scanFormat!=="pdf"&&scanFormat!=="djvu")fail("Tamil scan format is not explicitly allowlisted.","SOURCE_SCAN_INVALID");
 reportProgress({event:"tamil-scan-download-started",maximumBytes:source.maxBytes,scanFormat});
 const rawScan=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,deps);
 reportProgress({event:"tamil-scan-download-completed",downloadedBytes:rawScan.length,scanFormat});
 verifyRuntime30TamilScanPins(source,rawScan);
 if(scanFormat==="djvu")verifyRuntime30TamilDjvuHeader(rawScan);
 else if(new TextDecoder().decode(rawScan.slice(0,5))!=="%PDF-")fail("Tamil PDF source is not a PDF.","SOURCE_SCAN_INVALID");
 return withRuntime30IndonesianOcrSlot(deps.signal,async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),"runtime30-test-ta-"));
  try{
   await chmod(directory,0o700);
   const scanPath=path.join(directory,scanFormat==="djvu"?"source.djvu":"source.pdf");
   const pdfPath=scanFormat==="djvu"?path.join(directory,"converted.pdf"):scanPath;
   const prefix=path.join(directory,"page");
   await writeFile(scanPath,rawScan,{flag:"wx",mode:0o600});
   if(scanFormat==="djvu"){
    const djvuInfo=await runRuntime30OcrCommand("djvused",["-e","n",scanPath],{encoding:"utf8",maxBuffer:100_000,signal:deps.signal});
    const djvuPageCount=Number(djvuInfo.stdout.trim());
    if(!Number.isSafeInteger(djvuPageCount)||djvuPageCount!==source.expectedPageCount)
     fail("Tamil DjVu page count differs from its exact Commons page-count pin.","SOURCE_SCAN_INCOMPLETE");
    reportProgress({event:"tamil-djvu-page-count-verified",pageCount:djvuPageCount});
    await runRuntime30OcrCommand("ddjvu",["-format=pdf",scanPath,pdfPath],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
    reportProgress({event:"tamil-djvu-temporary-pdf-conversion-completed",pageCount:djvuPageCount});
   }
   const info=await runRuntime30OcrCommand("pdfinfo",[pdfPath],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const pageCount=/^Pages:\s*(\d+)/mu.exec(info.stdout);
   if(!pageCount||Number(pageCount[1])!==source.expectedPageCount||Number(pageCount[1])<source.pdfPageRange.to)
    fail("Tamil scan page count differs from its pinned "+source.expectedPageCount+"-page edition.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"tamil-ocr-page-range-verified",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,pdfPageCount:Number(pageCount[1]),scanFormat});
   reportProgress({event:"tamil-ocr-render-started",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,dpi:source.ocrDpi});
   await runRuntime30OcrCommand("pdftoppm",["-f",String(source.pdfPageRange.from),"-l",String(source.pdfPageRange.to),"-r",String(source.ocrDpi),"-jpeg",pdfPath,prefix],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const images=(await readdir(directory)).filter(name=>/^page-\d+\.jpg$/u.test(name)).sort((a,b)=>Number(a.match(/\d+/u)[0])-Number(b.match(/\d+/u)[0]));
   if(images.length!==source.pdfPageRange.to-source.pdfPageRange.from+1)
    fail("Tamil OCR rendering did not produce every pinned text page.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"tamil-ocr-render-completed",renderedPages:images.length});
   const textPages=await runRuntime30IndonesianOcrPagesWithConcurrency(images,async(image,_index,signal)=>{
    const page=await runRuntime30OcrCommand("tesseract",[path.join(directory,image),"stdout","-l",source.ocrLanguage,"--psm","6"],{encoding:"utf8",maxBuffer:4_000_000,signal});
    return page.stdout;
   },{signal:deps.signal,pageFrom:source.pdfPageRange.from,
    onPageStarted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"tamil-ocr-page-started",pageNumber,completedPages,totalPages}),
    onPageCompleted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"tamil-ocr-page-completed",pageNumber,completedPages,totalPages})
   });
   const text=textPages.join("\n").replace(/\f/gu,"\n").normalize("NFC").trim();
   const codePoints=Array.from(text).length,letters=Array.from(text).filter(character=>/\p{L}/u.test(character));
   const tamilLetters=letters.filter(character=>/\p{Script=Tamil}/u.test(character));
   if(codePoints<MIN||tamilLetters.length<MIN||letters.length===0||tamilLetters.length/letters.length<0.85||text.includes("\uFFFD"))
    fail("Tamil OCR did not produce sufficient clean Tamil-script text.","SOURCE_LANGUAGE_MISMATCH");
   reportProgress({event:"tamil-ocr-text-validated",codePoints,tamilLetterCount:tamilLetters.length,letterCount:letters.length});
   const version=await runRuntime30OcrCommand("tesseract",["--version"],{encoding:"utf8",maxBuffer:100_000,signal:deps.signal});
   const isIndiaBrazil=source.rightsJurisdiction==="India and Brazil";
   return {text,rawSha256:hash(rawScan),textSha256:hash(new TextEncoder().encode(text)),rawBytes:rawScan.length,
    license:resolveRuntime30AcquiredWorkLicense(source),sourceUrl:source.sourceUrl,proofUrl:source.rightsProofUrl,
    authorProofUrl:source.authorProofUrl,lawProofUrl:source.lawProofUrl,secondaryLawProofUrl:source.brazilLawProofUrl,
    primaryLawProofSha256:hash(primaryLawPage.bytes),secondaryLawProofSha256:hash(secondaryLawPage.bytes),
    ...(isIndiaBrazil?{indiaLawProofUrl:source.lawProofUrl,brazilLawProofUrl:source.brazilLawProofUrl,
      indiaLawProofSha256:hash(primaryLawPage.bytes),brazilLawProofSha256:hash(secondaryLawPage.bytes)}:{}),
    rightsProofSha256:hash(rightsPage.bytes),authorProofSha256:hash(authorPage.bytes),
    acquiredAtUtc:new Date().toISOString(),sourceVariety:source.sourceVariety,scanFormat,
    conversion:scanFormat==="djvu"?{engine:"DjVuLibre ddjvu",inputFormat:"DjVu",outputFormat:"temporary PDF",temporaryOnly:true}:null,
    ocr:{engine:"Tesseract",version:version.stdout.split("\n")[0],languageModel:source.ocrLanguage,pageRange:source.pdfPageRange,renderDpi:source.ocrDpi,
     renderedPages:images.length,tamilLetterCount:tamilLetters.length,unreviewed:true,qualityTier:"unreviewed-machine-ocr",sourceVariety:source.sourceVariety}};
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}
/** Verify the exact Stefanyk Commons edition, authority record and Ukraine/Brazil life-plus-70 terms. */
export function verifyRuntime30UkrainianRightsEvidence(source,rightsText,authorText,editionText,ukrainianLawText,brazilLawText,options={}){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="commons-ukrainian-public-domain-scan"||source?.languageBase!=="uk"||
    source?.rightsJurisdiction!=="Ukraine and Brazil"||![rightsText,authorText,editionText,ukrainianLawText,brazilLawText].every(value=>typeof value==="string")){
  fail("Ukrainian public-domain verification requires the exact Commons scan, Stefanyk authority, edition index and both territorial statutes.","SOURCE_LICENSE_UNVERIFIED");
 }
 const rights=htmlText(rightsText),author=htmlText(authorText),edition=htmlText(editionText),ukLaw=htmlText(ukrainianLawText),brLaw=htmlText(brazilLawText);
 const fileIdentity=rights.includes(source.title)&&rights.includes("1928")&&rights.includes("Kharkiv")&&/30 pages/iu.test(rights)&&
  /life plus 80 years or fewer/iu.test(rights)&&/Public Domain Mark 1\.0/iu.test(rights)&&
  /published[\s\S]*January 1, 1931/iu.test(rights)&&/public domain/iu.test(rights);
 const authorIdentity=(authorIdentityMatches(author,source.author)||author.includes(source.authorNative))&&
  /7 December 1936|December 7, 1936|1936-12-07/iu.test(author);
 const editionIdentity=edition.includes(source.title)&&edition.includes(source.authorNative)&&/1928/iu.test(edition);
 const ukrainianTerm=/(?:стаття|article)\s*31/iu.test(ukLaw)&&/(?:70|seventy)\s*(?:років|years)/iu.test(ukLaw)&&
  /1\s*січня/iu.test(ukLaw)&&/смерті автора/iu.test(ukLaw);
 const brazilianTerm=/Art(?:igo)?\.?\s*41/iu.test(brLaw)&&/(?:70|setenta)\s*(?:anos|years)/iu.test(brLaw)&&
  /1[º°]?\s*de janeiro/iu.test(brLaw)&&/falecimento/iu.test(brLaw);
 const publicDomainYear=Number.isSafeInteger(source.authorDeathYear)?source.authorDeathYear+71:NaN;
 const expectedPublicDomainFrom=Number.isSafeInteger(publicDomainYear)?publicDomainYear+"-01-01":null;
 const currentYear=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
 if(!fileIdentity||!authorIdentity||!editionIdentity||!ukrainianTerm||!brazilianTerm||
    source.authorBirthYear>=source.authorDeathYear||source.publicationYear>=source.authorDeathYear||
    source.authorBirthDate!=="1871-05-14"||source.authorDeathDate!=="1936-12-07"||
    expectedPublicDomainFrom!==source.publicDomainFrom||!Number.isSafeInteger(publicDomainYear)||publicDomainYear>currentYear){
  fail("Stefanyk scan lacks exact Commons/edition identity or current Ukraine and Brazil life-plus-70 evidence.","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({jurisdiction:"Ukraine and Brazil",rightsBasis:"ukraine-law-2811-ix-article-31-2-and-brazil-law-9610-article-41-life-plus-70",
  authorBirthDate:source.authorBirthDate,authorDeathDate:source.authorDeathDate,authorDeathYear:source.authorDeathYear,
  firstPublicationYear:source.publicationYear,termExpiryDate:"2006-12-31",publicDomainFrom:expectedPublicDomainFrom,
  expectedPageCount:source.expectedPageCount,ocrPageRange:Object.freeze({...source.pdfPageRange})});
}
export function verifyRuntime30UkrainianPdfHeader(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length<1024)fail("Ukrainian PDF verification requires a source record and non-empty PDF binary.","SOURCE_SCAN_INVALID");
 if(bytes.length>source.maxBytes||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")fail("Stefanyk Commons scan exceeds its size ceiling or is not a PDF.","SOURCE_SCAN_INVALID");
 return true;
}
async function acquireUkrainian(source,deps){
 assertApprovedTestValidationSource(source);
 const reportProgress=detail=>{try{deps.onProgress?.(Object.freeze({sourceId:source.sourceId,...detail}));}catch{/* progress observers cannot change acceptance */}};
 const [rightsPage,authorPage,editionPage,ukrainianLawPage,brazilLawPage]=await Promise.all([
  getText(source.rightsProofUrl,"Stefanyk Commons public-domain proof",2_000_000,deps),
  getText(source.authorProofUrl,"Stefanyk author authority proof",1_500_000,deps),
  getText(source.editionProofUrl,"Stefanyk 1928 edition index and page-scope proof",2_000_000,deps),
  getText(source.lawProofUrl,"Ukraine Law No. 2811-IX Article 31(2)",1_500_000,deps),
  getText(source.brazilLawProofUrl,"Brazil Law No. 9.610/1998 Article 41",1_500_000,deps)
 ]);
 const rights=verifyRuntime30UkrainianRightsEvidence(source,rightsPage.text,authorPage.text,editionPage.text,ukrainianLawPage.text,brazilLawPage.text);
 reportProgress({event:"ukrainian-scan-download-started",maximumBytes:source.maxBytes});
 const pdf=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,deps);
 reportProgress({event:"ukrainian-scan-download-completed",downloadedBytes:pdf.length});
 verifyRuntime30UkrainianPdfHeader(source,pdf);
 return withRuntime30IndonesianOcrSlot(deps.signal,async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),"runtime30-test-uk-"));
  try{
   await chmod(directory,0o700);
   const pdfPath=path.join(directory,"source.pdf"),prefix=path.join(directory,"page");
   await writeFile(pdfPath,pdf,{flag:"wx",mode:0o600});
   const info=await runRuntime30OcrCommand("pdfinfo",[pdfPath],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const pageCount=/^Pages:\s*(\d+)/mu.exec(info.stdout);
   if(!pageCount||Number(pageCount[1])!==source.expectedPageCount||Number(pageCount[1])<source.pdfPageRange.to)
    fail("Stefanyk scan page count differs from its exact 30-page Commons PDF.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"ukrainian-ocr-page-range-verified",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,pdfPageCount:Number(pageCount[1])});
   reportProgress({event:"ukrainian-ocr-render-started",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,dpi:source.ocrDpi});
   await runRuntime30OcrCommand("pdftoppm",["-f",String(source.pdfPageRange.from),"-l",String(source.pdfPageRange.to),"-r",String(source.ocrDpi),"-jpeg",pdfPath,prefix],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const images=(await readdir(directory)).filter(name=>/^page-\d+\.jpg$/u.test(name)).sort((a,b)=>Number(a.match(/\d+/u)[0])-Number(b.match(/\d+/u)[0]));
   if(images.length!==source.pdfPageRange.to-source.pdfPageRange.from+1)fail("Stefanyk OCR did not render every authorized literary page.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"ukrainian-ocr-render-completed",renderedPages:images.length});
   const textPages=await runRuntime30IndonesianOcrPagesWithConcurrency(images,async(image,_index,signal)=>{
    const page=await runRuntime30OcrCommand("tesseract",[path.join(directory,image),"stdout","-l",source.ocrLanguage,"--psm","6"],{encoding:"utf8",maxBuffer:4_000_000,signal});
    return page.stdout;
   },{signal:deps.signal,pageFrom:source.pdfPageRange.from,
    onPageStarted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"ukrainian-ocr-page-started",pageNumber,completedPages,totalPages}),
    onPageCompleted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"ukrainian-ocr-page-completed",pageNumber,completedPages,totalPages})});
   const text=textPages.join("\n").replace(/\f/gu,"\n").normalize("NFC").trim();
   const codePoints=Array.from(text).length,letters=Array.from(text).filter(character=>/\p{L}/u.test(character));
   const cyrillicLetters=letters.filter(character=>/\p{Script=Cyrillic}/u.test(character));
   const ukrainianLetters=cyrillicLetters.filter(character=>/[іїєґІЇЄҐ]/u.test(character));
   if(codePoints<MIN||cyrillicLetters.length<MIN||letters.length===0||cyrillicLetters.length/letters.length<0.85||ukrainianLetters.length<8||text.includes("\uFFFD"))
    fail("Stefanyk OCR did not produce sufficient clean Ukrainian-script text.","SOURCE_LANGUAGE_MISMATCH");
   reportProgress({event:"ukrainian-ocr-text-validated",codePoints,cyrillicLetterCount:cyrillicLetters.length,ukrainianSpecificLetterCount:ukrainianLetters.length,letterCount:letters.length});
   const version=await runRuntime30OcrCommand("tesseract",["--version"],{encoding:"utf8",maxBuffer:100_000,signal:deps.signal});
   return {text,rawSha256:hash(pdf),textSha256:hash(new TextEncoder().encode(text)),rawBytes:pdf.length,
    license:resolveRuntime30AcquiredWorkLicense(source),sourceUrl:source.sourceUrl,proofUrl:source.rightsProofUrl,
    authorProofUrl:source.authorProofUrl,editionProofUrl:source.editionProofUrl,lawProofUrl:source.lawProofUrl,brazilLawProofUrl:source.brazilLawProofUrl,
    rightsProofSha256:hash(rightsPage.bytes),authorProofSha256:hash(authorPage.bytes),editionProofSha256:hash(editionPage.bytes),
    lawProofSha256:hash(ukrainianLawPage.bytes),brazilLawProofSha256:hash(brazilLawPage.bytes),acquiredAtUtc:new Date().toISOString(),
    rightsVerification:rights,sourceVariety:source.sourceVariety,
    ocr:{engine:"Tesseract",version:version.stdout.split("\n")[0],languageModel:source.ocrLanguage,pageRange:source.pdfPageRange,
     renderDpi:source.ocrDpi,renderedPages:images.length,cyrillicLetterCount:cyrillicLetters.length,ukrainianSpecificLetterCount:ukrainianLetters.length,
     letterCount:letters.length,unreviewed:true,qualityTier:"unreviewed-machine-ocr",sourceVariety:source.sourceVariety}
   };
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}
/** Verify the exact 1927 Persian edition, Qazvini's editor term and both territorial statutes. */
export function verifyRuntime30FarsiRightsEvidence(source,rightsText,authorText,editorText,germanLawText,brazilLawText,options={}){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="commons-farsi-public-domain-scan"||source?.languageBase!=="fa"||
    source?.rightsJurisdiction!=="Germany and Brazil"||
    ![rightsText,authorText,editorText,germanLawText,brazilLawText].every(value=>typeof value==="string"))
  fail("Persian public-domain verification requires the exact Commons file, Nizami authority, Qazvini editor authority and both statutes.","SOURCE_LICENSE_UNVERIFIED");
 const rights=htmlText(rightsText),author=htmlText(authorText),editor=htmlText(editorText);
 const german=htmlText(germanLawText).normalize("NFKC"),brazil=htmlText(brazilLawText).normalize("NFKC");
 const fileIdentity=rights.includes(source.title)&&rights.includes(source.editorAlternativeName)&&rights.includes(String(source.publicationYear))&&
  /139 pages/iu.test(rights)&&/6\.75 MB/iu.test(rights)&&/Public Domain Mark 1\.0/iu.test(rights)&&/public domain/iu.test(rights)&&
  rights.toLowerCase().includes(source.expectedFileSha1.toLowerCase())&&rights.replace(/,/gu,"").includes(String(source.expectedFileBytes));
 const authorIdentity=/(?:Nizami|Neẓāmī)/iu.test(author)&&/(?:Aruzi|Arūżī|ʿArūżī)/iu.test(author)&&/Samarqand/iu.test(author)&&/(?:Chahar Maqala|Four Discourses)/iu.test(author);
 const editorIdentity=/(?:Qazvini|Ghazvini)/iu.test(editor)&&editor.includes(String(source.editorBirthYear))&&editor.includes(String(source.editorDeathYear))&&
  /(?:27\s+May\s+1949|May\s+27,?\s+1949|1949-05-27)/iu.test(editor);
 const germanTerm=/(?:§\s*64|Section\s+64)/iu.test(german)&&/siebzig\s+Jahre\s+nach\s+dem\s+Tode\s+des\s+Urhebers/iu.test(german);
 const brazilTerm=/Art(?:igo)?\.?\s*41/iu.test(brazil)&&/setenta\s+anos/iu.test(brazil)&&/1[º°o]?\s*de\s+janeiro/iu.test(brazil)&&/falecimento/iu.test(brazil);
 const termStart=Number.isSafeInteger(source.creatorDeathYear)?source.creatorDeathYear+71:NaN;
 const pd=Number.isSafeInteger(termStart)?termStart+"-01-01":null,expiry=Number.isSafeInteger(termStart)?(termStart-1)+"-12-31":null;
 const now=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
 if(!fileIdentity||!authorIdentity||!editorIdentity||!germanTerm||!brazilTerm||source.creatorMetadataField!=="Editor"||
    source.editorBirthYear>=source.creatorDeathYear||source.publicationYear>=source.creatorDeathYear||
    source.editorDeathYear!==source.creatorDeathYear||source.editorDeathDate!=="1949-05-27"||
    expiry!==source.expectedTermExpiryDate||pd!==source.publicDomainFrom||!Number.isSafeInteger(termStart)||termStart>now||
    source.workLicense!=="Public domain in Germany and Brazil")
  fail("Chahār Maqāla lacks exact Commons identity, editor dates, German §64 or Brazilian Article 41 public-domain proof.","SOURCE_LICENSE_UNVERIFIED");
 return Object.freeze({jurisdiction:"Germany and Brazil",rightsBasis:"germany-urhg-64-and-brazil-law-9610-article-41-editor-life-plus-70",
  creatorMetadataField:"Editor",editorBirthDate:source.editorBirthDate,editorDeathDate:source.editorDeathDate,editorDeathYear:source.editorDeathYear,
  termExpiryDate:expiry,publicDomainFrom:pd,firstPublicationYear:source.publicationYear,expectedPageCount:source.expectedPageCount,
  titlePageVerifiedByPinnedFile:true,ocrPageRange:Object.freeze({...source.pdfPageRange})});
}
export function verifyRuntime30FarsiPdfHeader(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length<1024)fail("Persian PDF verification requires a source record and non-empty PDF bytes.","SOURCE_SCAN_INVALID");
 if(bytes.length>source.maxBytes||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")fail("Persian Commons scan exceeds its size ceiling or is not a PDF.","SOURCE_SCAN_INVALID");
 return true;
}
export function verifyRuntime30FarsiPdfPins(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length===0)fail("Persian PDF pin verification requires a source record and non-empty bytes.","SOURCE_SCAN_INVALID");
 if(bytes.length!==source.expectedFileBytes||typeof source.expectedFileSha1!=="string"||!/^[a-f0-9]{40}$/iu.test(source.expectedFileSha1)||
    createHash("sha1").update(bytes).digest("hex")!==source.expectedFileSha1.toLowerCase())
  fail("Persian Commons PDF differs from the exact 7,072,810-byte SHA-1 pin.","SOURCE_FILE_HASH_MISMATCH");
 return true;
}
async function acquireFarsi(source,deps){
 assertApprovedTestValidationSource(source);
 const emit=detail=>{try{deps.onProgress?.(Object.freeze({sourceId:source.sourceId,...detail}));}catch{/* observer isolation */}};
 const [rightsPage,authorPage,editorPage,germanPage,brazilPage]=await Promise.all([
  getText(source.rightsProofUrl,"Persian Commons 1927 edition and rights proof",2_000_000,deps),
  getText(source.authorProofUrl,"Nizami Aruzi Samarqandi literary authority",1_500_000,deps),
  getText(source.editorProofUrl,"Mohammad Qazvini editor authority and dates",1_500_000,deps),
  getText(source.lawProofUrl,"German Copyright Act §64",1_000_000,deps),
  getText(source.brazilLawProofUrl,"Brazil Law No. 9.610/1998 Article 41",1_000_000,deps)
 ]);
 const rights=verifyRuntime30FarsiRightsEvidence(source,rightsPage.text,authorPage.text,editorPage.text,germanPage.text,brazilPage.text);
 emit({event:"farsi-germany-brazil-rights-verified",editorDeathYear:rights.editorDeathYear,termExpiryDate:rights.termExpiryDate,publicDomainFrom:rights.publicDomainFrom});
 emit({event:"farsi-scan-download-started",maximumBytes:source.maxBytes});
 const pdf=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,deps);
 emit({event:"farsi-scan-download-completed",downloadedBytes:pdf.length});
 verifyRuntime30FarsiPdfHeader(source,pdf);verifyRuntime30FarsiPdfPins(source,pdf);
 return withRuntime30IndonesianOcrSlot(deps.signal,async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),"runtime30-farsi-"));
  try{
   await chmod(directory,0o700);
   const pdfPath=path.join(directory,"source.pdf"),prefix=path.join(directory,"page");
   await writeFile(pdfPath,pdf,{flag:"wx",mode:0o600});
   const info=await runRuntime30OcrCommand("pdfinfo",[pdfPath],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const pageCount=/^Pages:\s*(\d+)/mu.exec(info.stdout);
   if(!pageCount||Number(pageCount[1])!==source.expectedPageCount||Number(pageCount[1])<source.pdfPageRange.to)
    fail("Chahār Maqāla PDF differs from its exact 139-page Commons record.","SOURCE_SCAN_INCOMPLETE");
   emit({event:"farsi-ocr-page-range-verified",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,pdfPageCount:Number(pageCount[1])});
   await runRuntime30OcrCommand("pdftoppm",["-f",String(source.pdfPageRange.from),"-l",String(source.pdfPageRange.to),"-r",String(source.ocrDpi),"-jpeg",pdfPath,prefix],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const images=(await readdir(directory)).filter(name=>/^page-\d+\.jpg$/u.test(name)).sort((a,b)=>Number(a.match(/\d+/u)[0])-Number(b.match(/\d+/u)[0]));
   if(images.length!==source.pdfPageRange.to-source.pdfPageRange.from+1)fail("Persian OCR did not render every approved text page.","SOURCE_SCAN_INCOMPLETE");
   emit({event:"farsi-ocr-render-completed",renderedPages:images.length});
   const pages=await runRuntime30IndonesianOcrPagesWithConcurrency(images,async(image,_index,signal)=>{
    const result=await runRuntime30OcrCommand("tesseract",[path.join(directory,image),"stdout","-l",source.ocrLanguage,"--psm","6"],{encoding:"utf8",maxBuffer:4_000_000,signal});
    return result.stdout;
   },{signal:deps.signal,pageFrom:source.pdfPageRange.from,
    onPageStarted:({pageNumber,completedPages,totalPages})=>emit({event:"farsi-ocr-page-started",pageNumber,completedPages,totalPages}),
    onPageCompleted:({pageNumber,completedPages,totalPages})=>emit({event:"farsi-ocr-page-completed",pageNumber,completedPages,totalPages})});
   const text=pages.join("\n").replace(/\f/gu,"\n").normalize("NFC").trim();
   const codePoints=Array.from(text).length,letters=Array.from(text).filter(character=>/\p{L}/u.test(character));
   const arabic=letters.filter(character=>/\p{Script=Arabic}/u.test(character));
   const persian=arabic.filter(character=>/[پچژگک]/u.test(character));
   if(codePoints<MIN||arabic.length<MIN||letters.length===0||arabic.length/letters.length<0.85||persian.length<16||text.includes("\uFFFD"))
    fail("Persian OCR did not produce sufficient clean Persian-script text.","SOURCE_LANGUAGE_MISMATCH");
   emit({event:"farsi-ocr-text-validated",codePoints,arabicScriptLetterCount:arabic.length,persianSpecificLetterCount:persian.length,letterCount:letters.length});
   const version=await runRuntime30OcrCommand("tesseract",["--version"],{encoding:"utf8",maxBuffer:100_000,signal:deps.signal});
   return {text,rawSha256:hash(pdf),textSha256:hash(new TextEncoder().encode(text)),rawBytes:pdf.length,
    license:resolveRuntime30AcquiredWorkLicense(source),sourceUrl:source.sourceUrl,proofUrl:source.rightsProofUrl,
    authorProofUrl:source.authorProofUrl,editorProofUrl:source.editorProofUrl,lawProofUrl:source.lawProofUrl,brazilLawProofUrl:source.brazilLawProofUrl,
    rightsProofSha256:hash(rightsPage.bytes),authorProofSha256:hash(authorPage.bytes),editorProofSha256:hash(editorPage.bytes),
    lawProofSha256:hash(germanPage.bytes),brazilLawProofSha256:hash(brazilPage.bytes),rightsVerification:rights,acquiredAtUtc:new Date().toISOString(),
    sourceVariety:source.sourceVariety,ocr:{engine:"Tesseract",version:version.stdout.split("\n")[0],languageModel:source.ocrLanguage,
     pageRange:source.pdfPageRange,renderDpi:source.ocrDpi,renderedPages:images.length,arabicScriptLetterCount:arabic.length,
     persianSpecificLetterCount:persian.length,letterCount:letters.length,unreviewed:true,qualityTier:"unreviewed-machine-ocr",sourceVariety:source.sourceVariety}};
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}

/** Verify the 1936 Commons scan, author identity and Thai Copyright Act Sections 19/25. */
export function verifyRuntime30ThaiRightsEvidence(source,rightsText,authorText,lawText,options={}){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="commons-thai-public-domain-scan"||source?.languageBase!=="th"||
    source?.rightsJurisdiction!=="Thailand"||typeof rightsText!=="string"||typeof authorText!=="string"||typeof lawText!=="string"){
  fail("Thai public-domain verification requires the exact Commons scan, author record and current consolidated Thai Copyright Act text.","SOURCE_LICENSE_UNVERIFIED");
 }
 const rights=htmlText(rightsText),author=htmlText(authorText),law=htmlText(lawText);
 const fileIdentity=rights.includes(source.title)&&rights.includes(source.titleEnglish)&&rights.includes(source.author)&&
  rights.includes(source.authorNative)&&rights.includes("1936")&&rights.includes("Bangkok")&&rights.includes(source.publisher)&&rights.includes(source.printer)&&
  /193 pages/iu.test(rights)&&/9\.61 MB/iu.test(rights)&&/created in Thailand/iu.test(rights)&&/died for more than 50 years/iu.test(rights)&&
  /section 19/iu.test(rights)&&/public domain in Thailand/iu.test(rights);
 const authorIdentity=author.includes("Luang Sitsayamkan")&&author.includes("Sit Huntrakun")&&
  author.includes("11 October 1901")&&author.includes("11 January 1963");
 const section19=/SECTION\s+19/iu.test(law)&&
  /copyright by virtue of this Act endures for the life of the author and fifty years after the death of the author/iu.test(law);
 const section25=/SECTION\s+25/iu.test(law)&&/when the term of copyright protection expires during a year/iu.test(law)&&
  /copyright endures until the last day of that calendar year/iu.test(law);
 const currentConsolidation=/Copyright Act \(No\.5\)\s+B\.E\.\s*2565\s*\(2022\)/iu.test(law);
 const publicDomainYear=Number.isSafeInteger(source.authorDeathYear)?source.authorDeathYear+51:NaN;
 const expectedPublicDomainFrom=Number.isSafeInteger(publicDomainYear)?publicDomainYear+"-01-01":null;
 const currentYear=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
 if(!fileIdentity||!authorIdentity||!section19||!section25||!currentConsolidation||
    source.publicationYear>=source.authorDeathYear||source.authorBirthYear>=source.authorDeathYear||
    source.authorBirthDate!=="1901-10-11"||source.authorDeathDate!=="1963-01-11"||
    expectedPublicDomainFrom!==source.publicDomainFrom||!Number.isSafeInteger(publicDomainYear)||publicDomainYear>currentYear||
    source.publicDomainProofBasis!=="Thailand Copyright Act B.E. 2537 (1994), as currently consolidated by the Department of Intellectual Property with amendments through the Copyright Act (No.5) B.E. 2565 (2022), Sections 19 and 25: an authored literary work is protected for the life of its author and fifty years after the author's death; when the term expires during a year before the final calendar day, protection continues through the last day of that year. Luang Sitsayamkan (Sit Huntrakun) died on 11 January 1963. The fifty-year term reached its anniversary on 11 January 2013 and Section 25 extends protection through 31 December 2013; the work has been public domain in Thailand since 1 January 2014. Wikimedia Commons identifies this original Thai-language Bangkok edition, its author and life dates, 193-page PDF and 1936 publication date, and explicitly marks the work public domain in Thailand under Section 19. The current consolidated English translation is expressly informational and unofficial; the Thai text promulgated in the Government Gazette remains authoritative."){
  fail("Thai scan lacks exact Commons identity, author dates, current consolidated Section 19/25 proof or computed territorial public-domain date.","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({jurisdiction:"Thailand",rightsBasis:"thailand-copyright-act-2537-sections-19-and-25-life-plus-50",
  authorBirthDate:source.authorBirthDate,authorDeathDate:source.authorDeathDate,authorDeathYear:source.authorDeathYear,
  firstPublicationYear:source.publicationYear,termExpiryDate:"2013-12-31",publicDomainFrom:expectedPublicDomainFrom,
  statuteTranslation:"Department of Intellectual Property unofficial English consolidation; Thai Government Gazette text remains authoritative",
  expectedPageCount:source.expectedPageCount});
}
export function verifyRuntime30ThaiPdfHeader(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length<1024)fail("Thai PDF verification requires a source record and a non-empty PDF binary.","SOURCE_SCAN_INVALID");
 if(bytes.length>source.maxBytes||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")fail("Thai Commons scan exceeds its size ceiling or is not a PDF.","SOURCE_SCAN_INVALID");
 return true;
}
async function acquireThai(source,deps){
 assertApprovedTestValidationSource(source);
 const reportProgress=detail=>{try{deps.onProgress?.(Object.freeze({sourceId:source.sourceId,...detail}));}catch{/* progress observers cannot change acceptance */}};
 const [rightsPage,authorPage]=await Promise.all([
  getText(source.rightsProofUrl,"Thai Commons public-domain proof",2_000_000,deps),
  getText(source.authorProofUrl,"Thai author identity proof",1_500_000,deps)
 ]);
 const lawPdf=await getBytes(source.lawProofUrl,"Thailand consolidated Copyright Act Sections 19/25",2*1024*1024,deps);
 if(new TextDecoder().decode(lawPdf.slice(0,5))!=="%PDF-")fail("Thai Department of Intellectual Property legal proof is not a PDF.","SOURCE_LAW_PROOF_INVALID");
 const lawDirectory=await mkdtemp(path.join(tmpdir(),"runtime30-th-law-"));
 let lawText="";
 try{
  await chmod(lawDirectory,0o700);
  const lawPath=path.join(lawDirectory,"copyright-act.pdf");
  await writeFile(lawPath,lawPdf,{flag:"wx",mode:0o600});
  const extracted=await runRuntime30OcrCommand("pdftotext",[lawPath,"-"],{encoding:"utf8",maxBuffer:4_000_000,signal:deps.signal});
  lawText=String(extracted.stdout??"");
 }catch(error){
  if(error?.code==="SOURCE_ACQUISITION_ABORTED"||deps.signal?.aborted)throw error;
  fail("Unable to extract the current consolidated Thai Copyright Act PDF.","SOURCE_LAW_PROOF_EXTRACTION_FAILED");
 }finally{await rm(lawDirectory,{recursive:true,force:true});}
 verifyRuntime30ThaiRightsEvidence(source,rightsPage.text,authorPage.text,lawText);
 reportProgress({event:"thai-scan-download-started",maximumBytes:source.maxBytes});
 const pdf=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,deps);
 reportProgress({event:"thai-scan-download-completed",downloadedBytes:pdf.length});
 verifyRuntime30ThaiPdfHeader(source,pdf);
 return withRuntime30IndonesianOcrSlot(deps.signal,async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),"runtime30-test-th-"));
  try{
   await chmod(directory,0o700);
   const pdfPath=path.join(directory,"source.pdf"),prefix=path.join(directory,"page");
   await writeFile(pdfPath,pdf,{flag:"wx",mode:0o600});
   const info=await runRuntime30OcrCommand("pdfinfo",[pdfPath],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const pageCount=/^Pages:\s*(\d+)/mu.exec(info.stdout);
   if(!pageCount||Number(pageCount[1])!==source.expectedPageCount||Number(pageCount[1])<source.pdfPageRange.to)fail("Thai scan page count differs from its exact 193-page Commons PDF.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"thai-ocr-page-range-verified",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,pdfPageCount:Number(pageCount[1])});
   reportProgress({event:"thai-ocr-render-started",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,dpi:source.ocrDpi});
   await runRuntime30OcrCommand("pdftoppm",["-f",String(source.pdfPageRange.from),"-l",String(source.pdfPageRange.to),"-r",String(source.ocrDpi),"-jpeg",pdfPath,prefix],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const images=(await readdir(directory)).filter(name=>/^page-\d+\.jpg$/u.test(name)).sort((a,b)=>Number(a.match(/\d+/u)[0])-Number(b.match(/\d+/u)[0]));
   if(images.length!==source.pdfPageRange.to-source.pdfPageRange.from+1)fail("Thai OCR rendering did not produce every original scan page.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"thai-ocr-render-completed",renderedPages:images.length});
   const textPages=await runRuntime30IndonesianOcrPagesWithConcurrency(images,async(image,_index,signal)=>{
    const page=await runRuntime30OcrCommand("tesseract",[path.join(directory,image),"stdout","-l",source.ocrLanguage,"--psm","6"],{encoding:"utf8",maxBuffer:4_000_000,signal});
    return page.stdout;
   },{signal:deps.signal,pageFrom:source.pdfPageRange.from,
    onPageStarted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"thai-ocr-page-started",pageNumber,completedPages,totalPages}),
    onPageCompleted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"thai-ocr-page-completed",pageNumber,completedPages,totalPages})});
   const text=textPages.join("\n").replace(/\f/gu,"\n").normalize("NFC").trim();
   const codePoints=Array.from(text).length,letters=Array.from(text).filter(character=>/\p{L}/u.test(character));
   const thaiLetters=letters.filter(character=>/\p{Script=Thai}/u.test(character));
   if(codePoints<MIN||thaiLetters.length<MIN||letters.length===0||thaiLetters.length/letters.length<0.85||text.includes("\uFFFD"))fail("Thai OCR did not produce sufficient clean Thai-script text.","SOURCE_LANGUAGE_MISMATCH");
   reportProgress({event:"thai-ocr-text-validated",codePoints,thaiScriptLetterCount:thaiLetters.length,letterCount:letters.length});
   const version=await runRuntime30OcrCommand("tesseract",["--version"],{encoding:"utf8",maxBuffer:100_000,signal:deps.signal});
   return {text,rawSha256:hash(pdf),textSha256:hash(new TextEncoder().encode(text)),rawBytes:pdf.length,
    license:"Public domain in Thailand",sourceUrl:source.sourceUrl,proofUrl:source.rightsProofUrl,authorProofUrl:source.authorProofUrl,
    lawProofUrl:source.lawProofUrl,rightsProofSha256:hash(rightsPage.bytes),authorProofSha256:hash(authorPage.bytes),lawProofSha256:hash(lawPdf),
    acquiredAtUtc:new Date().toISOString(),sourceVariety:source.sourceVariety,
    ocr:{engine:"Tesseract",version:version.stdout.split("\n")[0],languageModel:source.ocrLanguage,pageRange:source.pdfPageRange,
     renderDpi:source.ocrDpi,renderedPages:images.length,thaiScriptLetterCount:thaiLetters.length,letterCount:letters.length,
     unreviewed:true,qualityTier:"unreviewed-machine-ocr",sourceVariety:source.sourceVariety}
   };
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}
/** Verify the exact 1885 Commons scan, Wikidata author identity and Lebanon Article 49 term. */
export function verifyRuntime30ArabicRightsEvidence(source,rightsText,authorText,lawText,options={}){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="commons-arabic-public-domain-scan"||source?.languageBase!=="ar"||
    typeof rightsText!=="string"||typeof authorText!=="string"||typeof lawText!=="string")
  fail("Arabic rights verification requires an allowlisted scan and official proofs.","SOURCE_LICENSE_UNVERIFIED");
 const rights=htmlText(rightsText),author=htmlText(authorText),law=htmlText(lawText);
 if(source.rightsJurisdiction==="Lebanon"){
  const fileIdentity=rights.includes(source.title)&&rights.includes(source.titleLatin)&&rights.includes(source.author)&&rights.includes("Beirut")&&
   rights.includes(String(source.publicationYear))&&/728 pages/iu.test(rights)&&/20\.03 MB/iu.test(rights)&&/public domain/iu.test(rights)&&
   /Public Domain Mark 1\.0/iu.test(rights)&&/free of known restrictions under copyright law/iu.test(rights);
  const workTitle=source.titleLatin.replace(" (1885)","");
  const authorIdentity=author.includes(source.author)&&author.includes(source.authorNative)&&author.includes(String(source.authorBirthYear))&&
   author.includes(String(source.authorDeathYear))&&/Arabic/iu.test(author)&&author.includes(workTitle);
  const term=/49\.\s*The term of protection granted under this Law/iu.test(law)&&/life of the author/iu.test(law)&&
   /50 years after his death/iu.test(law)&&/end of the year in which (?:the )?death (?:has )?occurred/iu.test(law);
  const year=Number.isSafeInteger(source.authorDeathYear)?source.authorDeathYear+51:NaN,pd=Number.isSafeInteger(year)?year+"-01-01":null;
  const now=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
  if(!fileIdentity||!authorIdentity||!term||source.publicationYear>source.authorDeathYear||source.authorBirthYear>=source.authorDeathYear||pd!==source.publicDomainFrom||!Number.isSafeInteger(year)||year>now)
   fail("Arabic scan lacks Commons, author and Lebanon Article 49 proof.","SOURCE_LICENSE_UNVERIFIED");
  return Object.freeze({jurisdiction:"Lebanon",rightsBasis:"lebanon-law-75-1999-article-49-life-plus-50",authorBirthYear:source.authorBirthYear,authorDeathYear:source.authorDeathYear,firstPublicationYear:source.publicationYear,publicDomainFrom:pd,expectedPageCount:source.expectedPageCount});
 }
 if(source.rightsJurisdiction==="Spain"){
  const edition=htmlText(options.editionText??""),transitional=htmlText(options.spainTransitionalLawText??"");
  const extra=Array.isArray(source.additionalAuthorProofs)?source.additionalAuthorProofs:[],extraTexts=Array.isArray(options.additionalAuthorTexts)?options.additionalAuthorTexts:[];
  const commons=rights.includes(source.title)&&rights.includes(source.author)&&rights.includes(String(source.publicationYear))&&rights.includes("28.65 MB")&&
   /672 pages/iu.test(rights)&&/public domain in its country of origin/iu.test(rights)&&/Public Domain Mark 1\.0/iu.test(rights)&&
   /free of known restrictions under copyright law/iu.test(rights)&&/Codera/iu.test(rights)&&/Ribera/iu.test(rights);
  const colophon=edition.includes(source.title)&&edition.includes("Madrid")&&edition.includes("1884")&&/Text in Arabic/iu.test(edition)&&/edited by F\. Codera and J\. Ribera/iu.test(edition);
  const originalAuthor=authorIdentityMatches(author,source.authorProofIdentity)&&author.includes(source.authorNative)&&/d\.\s*1202\s+or\s+3/iu.test(author);
  const editorsVerified=extra.length===2&&extraTexts.length===2&&extra.every((p,i)=>authorIdentityMatches(extraTexts[i],p.author)&&extraTexts[i].includes(String(p.birthYear))&&extraTexts[i].includes(String(p.deathYear)));
  const article6=/ART[IÍ]CULO\s+6/iu.test(law)&&/durante su vida/iu.test(law)&&/ochenta años/iu.test(law);
  const transition=/DISPOSICI[ÓO]N\s+TRANSITORIA\s+CUARTA/iu.test(transitional)&&/autores fallecidos antes del 7 de diciembre de 1987/iu.test(transitional)&&/duración prevista en la Ley de 10 de enero de 1879/iu.test(transitional);
  const latest=Math.max(...extra.map(p=>p.deathYear)),year=Number.isSafeInteger(latest)?latest+81:NaN,pd=Number.isSafeInteger(year)?year+"-01-01":null;
  const now=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
  if(!commons||!colophon||!originalAuthor||!editorsVerified||!article6||!transition||!Number.isSafeInteger(latest)||
    source.creatorMetadataField!=="Editor"||source.creatorDeathYear!==latest||pd!==source.publicDomainFrom||!Number.isSafeInteger(year)||year>now)
   fail("Arabic Spanish edition lacks exact Commons, Madrid colophon, editor lives or Spain transitional-law proof.","SOURCE_LICENSE_UNVERIFIED");
  return Object.freeze({jurisdiction:"Spain",rightsBasis:"spain-1879-law-article6-life-plus-80-rdl1996-transitional4",originalAuthorDeathYear:source.authorDeathYear,latestEditorDeathYear:latest,firstPublicationYear:source.publicationYear,publicDomainFrom:pd,expectedPageCount:source.expectedPageCount});
 }
 fail("Arabic scan has no registered territorial rights verifier.","SOURCE_LICENSE_UNVERIFIED");
}
export function verifyRuntime30ArabicPdfHeader(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length<1024){
  fail("Arabic PDF verification requires a source record and a non-empty PDF binary.","SOURCE_SCAN_INVALID");
 }
 if(bytes.length>source.maxBytes||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-"){
  fail("Arabic Commons scan exceeds its size ceiling or is not a PDF.","SOURCE_SCAN_INVALID");
 }
 return true;
}
async function acquireArabic(source,deps){
 assertApprovedTestValidationSource(source);
 const reportProgress=detail=>{try{deps.onProgress?.(Object.freeze({sourceId:source.sourceId,...detail}));}catch{/* progress observers cannot change acceptance */}};
 const extra=Array.isArray(source.additionalAuthorProofs)?source.additionalAuthorProofs:[];
 const [rightsPage,authorPage,lawPage,editionPage,extraPages,transitionPage,brazilPage]=await Promise.all([
  getText(source.rightsProofUrl,"Arabic Commons rights proof",2_000_000,deps),
  getText(source.authorProofUrl,"Arabic original-author authority proof",1_500_000,deps),
  getText(source.lawProofUrl,"Spanish source-country copyright law",1_500_000,deps),
  source.editionProofUrl?getText(source.editionProofUrl,"Arabic edition colophon",1_500_000,deps):Promise.resolve(null),
  Promise.all(extra.map(p=>getText(p.proofUrl,"Arabic editor identity and life dates",1_000_000,deps))),
  source.spainTransitionalLawProofUrl?getText(source.spainTransitionalLawProofUrl,"Spain RDL 1/1996 transitional provision",1_500_000,deps):Promise.resolve(null),
  source.additionalRightsEvidence?getCachedBrazilianRightsProof(source,deps):Promise.resolve(null)
 ]);
 verifyRuntime30ArabicRightsEvidence(source,rightsPage.text,authorPage.text,lawPage.text,{
  currentYear:new Date().getUTCFullYear(),editionText:editionPage?.text,additionalAuthorTexts:extraPages.map(p=>p.text),
  spainTransitionalLawText:transitionPage?.text
 });
 const brazilianRights=brazilPage?validateRuntime30BrazilianGutenbergRights(source,brazilPage.text):null;
 if(source.additionalRightsEvidence&&!brazilianRights)fail("Arabic scan requires Brazilian Article 41 proof.","SOURCE_LICENSE_UNVERIFIED");
 if(brazilianRights)reportProgress({event:"arabic-brazil-rights-verified",article:41,publicDomainFrom:brazilianRights.publicDomainFrom});
 reportProgress({event:"arabic-scan-download-started",maximumBytes:source.maxBytes});
 const pdf=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,deps);
 reportProgress({event:"arabic-scan-download-completed",downloadedBytes:pdf.length});
 verifyRuntime30ArabicPdfHeader(source,pdf);
 return withRuntime30IndonesianOcrSlot(deps.signal,async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),"runtime30-test-ar-"));
  try{
   await chmod(directory,0o700);
   const pdfPath=path.join(directory,"source.pdf"),prefix=path.join(directory,"page");
   await writeFile(pdfPath,pdf,{flag:"wx",mode:0o600});
   const info=await runRuntime30OcrCommand("pdfinfo",[pdfPath],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const pageCount=/^Pages:\s*(\d+)/mu.exec(info.stdout);
   if(!pageCount||Number(pageCount[1])!==source.expectedPageCount||Number(pageCount[1])<source.pdfPageRange.to)
    fail("Arabic PDF page count differs from the exact 672-page scan.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"arabic-ocr-page-range-verified",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,pdfPageCount:Number(pageCount[1])});
   reportProgress({event:"arabic-ocr-render-started",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,dpi:source.ocrDpi});
   await runRuntime30OcrCommand("pdftoppm",["-f",String(source.pdfPageRange.from),"-l",String(source.pdfPageRange.to),"-r",String(source.ocrDpi),"-jpeg",pdfPath,prefix],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const images=(await readdir(directory)).filter(name=>/^page-\d+\.jpg$/u.test(name)).sort((a,b)=>Number(a.match(/\d+/u)[0])-Number(b.match(/\d+/u)[0]));
   if(images.length!==source.pdfPageRange.to-source.pdfPageRange.from+1)fail("Arabic OCR render is incomplete.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"arabic-ocr-render-completed",renderedPages:images.length});
   const pages=await runRuntime30IndonesianOcrPagesWithConcurrency(images,async(image,_index,signal)=>{
    const output=await runRuntime30OcrCommand("tesseract",[path.join(directory,image),"stdout","-l",source.ocrLanguage,"--psm","6"],{encoding:"utf8",maxBuffer:4_000_000,signal});
    return output.stdout;
   },{signal:deps.signal,pageFrom:source.pdfPageRange.from,
    onPageStarted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"arabic-ocr-page-started",pageNumber,completedPages,totalPages}),
    onPageCompleted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"arabic-ocr-page-completed",pageNumber,completedPages,totalPages})});
   const text=pages.join("\n").replace(/\f/gu,"\n").normalize("NFC").trim();
   const codePoints=Array.from(text).length,letters=Array.from(text).filter(ch=>/\p{L}/u.test(ch));
   const arabicLetters=letters.filter(ch=>/\p{Script=Arabic}/u.test(ch));
   if(codePoints<MIN||arabicLetters.length<MIN||letters.length===0||arabicLetters.length/letters.length<0.85||text.includes("\uFFFD"))
    fail("Arabic OCR did not produce sufficient clean Arabic-script text.","SOURCE_LANGUAGE_MISMATCH");
   reportProgress({event:"arabic-ocr-text-validated",codePoints,arabicScriptLetterCount:arabicLetters.length,letterCount:letters.length});
   const version=await runRuntime30OcrCommand("tesseract",["--version"],{encoding:"utf8",maxBuffer:100_000,signal:deps.signal});
   return {
    text,rawSha256:hash(pdf),textSha256:hash(new TextEncoder().encode(text)),rawBytes:pdf.length,
    license:resolveRuntime30AcquiredWorkLicense(source),
    sourceUrl:source.sourceUrl,proofUrl:source.rightsProofUrl,authorProofUrl:source.authorProofUrl,lawProofUrl:source.lawProofUrl,
    rightsProofSha256:hash(rightsPage.bytes),authorProofSha256:hash(authorPage.bytes),lawProofSha256:hash(lawPage.bytes),
    ...(editionPage?{editionProofSha256:hash(editionPage.bytes)}:{}),
    ...(transitionPage?{transitionalLawProofSha256:hash(transitionPage.bytes)}:{}),
    ...(extraPages.length?{additionalAuthorProofSha256s:extraPages.map(p=>hash(p.bytes))}:{}),
    ...(brazilPage?{additionalRightsEvidence:{...source.additionalRightsEvidence,...brazilianRights,
     proofSha256:hash(brazilPage.bytes),retrievedProofSourceUrl:brazilPage.sourceUrl,proofProvider:brazilPage.proofProvider,
     proofFallbackReason:brazilPage.proofFallbackReason??null}}:{}),
    acquiredAtUtc:new Date().toISOString(),sourceVariety:source.sourceVariety,
    ocr:{engine:"Tesseract",version:version.stdout.split("\n")[0],languageModel:source.ocrLanguage,
     pageRange:source.pdfPageRange,renderDpi:source.ocrDpi,renderedPages:images.length,
     arabicScriptLetterCount:arabicLetters.length,letterCount:letters.length,unreviewed:true,
     qualityTier:"unreviewed-machine-ocr",sourceVariety:source.sourceVariety}
   };
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}

/** Verify the exact Commons scan, author date and Vietnam Article 27 term. */
export function verifyRuntime30VietnameseRightsEvidence(source,rightsText,authorText,lawText,options={}){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="commons-vietnamese-public-domain-scan"||source?.languageBase!=="vi"||
    source?.rightsJurisdiction!=="Vietnam"||typeof rightsText!=="string"||
    typeof authorText!=="string"||typeof lawText!=="string"){
  fail("Vietnamese public-domain verification requires the exact Commons scan and three proof documents.","SOURCE_LICENSE_UNVERIFIED");
 }
 const rights=htmlText(rightsText),author=htmlText(authorText),law=htmlText(lawText);
 const fileIdentity=rights.includes(source.title)&&rights.includes("December 1929")&&
  rights.includes("National Library of Vietnam")&&rights.replace(/,/gu,"").includes(String(source.expectedFileBytes))&&
  rights.toLowerCase().includes(source.expectedFileSha1.toLowerCase())&&/71 pages/iu.test(rights);
 const territorialPublicDomain=/public domain/iu.test(rights)&&/Vietnam/iu.test(rights);
 const authorEvidence=author.includes(source.author)&&author.includes(source.title)&&/1946/u.test(author);
 const lawEvidence=/ARTICLE\s+27/iu.test(law)&&/whole life of the author/iu.test(law)&&
  /fifty years after his\/?her death/iu.test(law)&&/December 31 of the year of expiration/iu.test(law);
 const publicDomainYear=Number.isSafeInteger(source.authorDeathYear)?source.authorDeathYear+51:NaN;
 const expectedPublicDomainFrom=Number.isSafeInteger(publicDomainYear)?publicDomainYear+"-01-01":null;
 const currentYear=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
 if(!fileIdentity||!territorialPublicDomain||!authorEvidence||!lawEvidence||
    source.publicationYear>source.authorDeathYear||expectedPublicDomainFrom!==source.publicDomainFrom||
    !Number.isSafeInteger(publicDomainYear)||publicDomainYear>currentYear||
    source.publicDomainProofBasis!=="Vietnam Law No. 50/2005/QH11 Article 27(2)(b), as amended by Law No. 36/2009/QH12: ordinary literary works are protected for the author's life and fifty years after death; Trần Trung Viên died in 1946; the term expired on 31 December 1996; public domain in Vietnam from 1997-01-01. The Commons scan identifies the original December 1929 National Library of Vietnam edition and marks the work public domain in Vietnam."){
  fail("Vietnamese scan lacks exact 1929 Commons identity/hash, author death evidence or Article 27 life-plus-50 proof.","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({jurisdiction:"Vietnam",rightsBasis:"vietnam-law-2005-article-27-amended-2009-life-plus-50",
  authorDeathYear:source.authorDeathYear,publicDomainFrom:expectedPublicDomainFrom,firstPublicationYear:source.publicationYear,
  verifiedSha1:source.expectedFileSha1,verifiedFileBytes:source.expectedFileBytes,expectedPageCount:source.expectedPageCount});
}
export function verifyRuntime30VietnamesePdfPins(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length===0)
  fail("Vietnamese PDF pin verification requires a source record and non-empty bytes.","SOURCE_SCAN_INVALID");
 if(!Number.isSafeInteger(source.expectedFileBytes)||bytes.length!==source.expectedFileBytes||
    typeof source.expectedFileSha1!=="string"||!/^[a-f0-9]{40}$/iu.test(source.expectedFileSha1)||
    createHash("sha1").update(bytes).digest("hex")!==source.expectedFileSha1.toLowerCase()){
  fail("Vietnamese Commons PDF differs from its exact byte-size or SHA-1 pin.","SOURCE_FILE_HASH_MISMATCH");
 }
 return true;
}
async function acquireVietnamese(source,deps){
 assertApprovedTestValidationSource(source);
 const reportProgress=detail=>{
  try{deps.onProgress?.(Object.freeze({sourceId:source.sourceId,...detail}));}
  catch{/* observers cannot change acquisition acceptance */}
 };
 const [rightsPage,authorPage,lawPage]=await Promise.all([
  getText(source.rightsProofUrl,"Vietnamese Commons public-domain proof",2_000_000,deps),
  getText(source.authorProofUrl,"Vietnamese author identity proof",1_500_000,deps),
  getText(source.lawProofUrl,"Vietnam Intellectual Property Law Article 27",1_500_000,deps)
 ]);
 const rights=verifyRuntime30VietnameseRightsEvidence(source,rightsPage.text,authorPage.text,lawPage.text);
 reportProgress({event:"vietnamese-scan-download-started",maximumBytes:source.maxBytes});
 const pdf=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,deps);
 reportProgress({event:"vietnamese-scan-download-completed",downloadedBytes:pdf.length});
 if(new TextDecoder().decode(pdf.slice(0,5))!=="%PDF-")fail("Vietnamese source is not a PDF.","SOURCE_SCAN_INVALID");
 verifyRuntime30VietnamesePdfPins(source,pdf);
 return withRuntime30IndonesianOcrSlot(deps.signal,async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),"runtime30-test-vi-"));
  try{
   await chmod(directory,0o700);
   const pdfPath=path.join(directory,"source.pdf"),prefix=path.join(directory,"page");
   await writeFile(pdfPath,pdf,{flag:"wx",mode:0o600});
   const info=await runRuntime30OcrCommand("pdfinfo",[pdfPath],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const pageCount=/^Pages:\s*(\d+)/mu.exec(info.stdout);
   if(!pageCount||Number(pageCount[1])!==source.expectedPageCount||Number(pageCount[1])<source.pdfPageRange.to)
    fail("Vietnamese scan page count differs from its pinned 71-page Commons PDF.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"vietnamese-ocr-page-range-verified",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,pdfPageCount:Number(pageCount[1])});
   reportProgress({event:"vietnamese-ocr-render-started",pageFrom:source.pdfPageRange.from,pageTo:source.pdfPageRange.to,dpi:source.ocrDpi});
   await runRuntime30OcrCommand("pdftoppm",["-f",String(source.pdfPageRange.from),"-l",String(source.pdfPageRange.to),"-r",String(source.ocrDpi),"-jpeg",pdfPath,prefix],{encoding:"utf8",maxBuffer:1_000_000,signal:deps.signal});
   const images=(await readdir(directory)).filter(name=>/^page-\d+\.jpg$/u.test(name)).sort((a,b)=>Number(a.match(/\d+/u)[0])-Number(b.match(/\d+/u)[0]));
   if(images.length!==source.pdfPageRange.to-source.pdfPageRange.from+1)
    fail("Vietnamese OCR rendering did not produce every pinned text page.","SOURCE_SCAN_INCOMPLETE");
   reportProgress({event:"vietnamese-ocr-render-completed",renderedPages:images.length});
   const textPages=await runRuntime30IndonesianOcrPagesWithConcurrency(images,
    async(image,_index,signal)=>{
     const page=await runRuntime30OcrCommand("tesseract",[path.join(directory,image),"stdout","-l",source.ocrLanguage,"--psm","6"],{encoding:"utf8",maxBuffer:4_000_000,signal});
     return page.stdout;
    },{
     signal:deps.signal,pageFrom:source.pdfPageRange.from,
     onPageStarted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"vietnamese-ocr-page-started",pageNumber,completedPages,totalPages}),
     onPageCompleted:({pageNumber,completedPages,totalPages})=>reportProgress({event:"vietnamese-ocr-page-completed",pageNumber,completedPages,totalPages})
    });
   const text=textPages.join("\n").replace(/\f/gu,"\n").normalize("NFC").trim();
   const codePoints=Array.from(text).length;
   const letters=Array.from(text).filter(character=>/\p{L}/u.test(character));
   const latinLetters=letters.filter(character=>/\p{Script=Latin}/u.test(character));
   const vietnameseDiacriticLetters=letters.filter(character=>/[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/iu.test(character));
   if(codePoints<MIN||latinLetters.length<MIN||letters.length===0||latinLetters.length/letters.length<0.85||
      vietnameseDiacriticLetters.length<100||text.includes("\uFFFD"))
    fail("Vietnamese OCR did not produce sufficient clean Latin-script Vietnamese text with expected diacritics.","SOURCE_LANGUAGE_MISMATCH");
   reportProgress({event:"vietnamese-ocr-text-validated",codePoints,latinLetterCount:latinLetters.length,diacriticLetterCount:vietnameseDiacriticLetters.length,letterCount:letters.length});
   const version=await runRuntime30OcrCommand("tesseract",["--version"],{encoding:"utf8",maxBuffer:100_000,signal:deps.signal});
   return {
    text,rawSha256:hash(pdf),textSha256:hash(new TextEncoder().encode(text)),rawBytes:pdf.length,
    license:"Public domain in Vietnam",sourceUrl:source.sourceUrl,proofUrl:source.rightsProofUrl,
    authorProofUrl:source.authorProofUrl,lawProofUrl:source.lawProofUrl,
    rightsProofSha256:hash(rightsPage.bytes),authorProofSha256:hash(authorPage.bytes),lawProofSha256:hash(lawPage.bytes),
    acquiredAtUtc:new Date().toISOString(),sourceVariety:source.sourceVariety,
    ocr:{engine:"Tesseract",version:version.stdout.split("\n")[0],languageModel:source.ocrLanguage,
     pageRange:source.pdfPageRange,renderDpi:source.ocrDpi,renderedPages:images.length,
     latinLetterCount:latinLetters.length,vietnameseDiacriticLetterCount:vietnameseDiacriticLetters.length,
     unreviewed:true,qualityTier:"unreviewed-machine-ocr",sourceVariety:source.sourceVariety}
   };
  }finally{await rm(directory,{recursive:true,force:true});}
 });
}

/** Verify exact KCC work metadata, author dates and the two territorial term rules. */
export function verifyRuntime30KoreanRightsEvidence(source,metadataHtml,authorHtml,ltiAuthorHtml,koreanLawText,brazilLawText,options={}){
 assertApprovedTestValidationSource(source);
 if(source?.sourceType!=="korean-expired-work-plaintext"||
    [metadataHtml,authorHtml,ltiAuthorHtml,koreanLawText,brazilLawText].some(value=>typeof value!=="string")){
  fail("Korean expired-work rights verification requires the exact KCC work/author records, LTI identity and Korean/Brazilian statutes.","SOURCE_LICENSE_UNVERIFIED");
 }
 const metadata=htmlText(metadataHtml),author=htmlText(authorHtml),ltiAuthor=htmlText(ltiAuthorHtml);
 const koreanLaw=htmlText(koreanLawText),brazilLaw=htmlText(brazilLawText);
 const workRecord=metadata.includes("9002094")&&metadata.includes(source.title)&&
  (metadata.includes("만료 저작물")||metadata.includes("자유이용 만료"));
 const authorRecord=author.includes(source.author)&& /1900[.\s년/-]+0?8[.\s월/-]+0?9/u.test(author)&&
  /1943[.\s년/-]+0?4[.\s월/-]+25/u.test(author);
 const independentAuthorRecord=ltiAuthor.includes("Hyun Jin-geon")&&/1900/u.test(ltiAuthor)&&/1943/u.test(ltiAuthor);
 const koreanArticle39=/Article\s+39/iu.test(koreanLaw)&&
  /lifetime of an author/iu.test(koreanLaw)&&
  /70 years after the death of the author/iu.test(koreanLaw);
 const koreanArticle44=/Article\s+44/iu.test(koreanLaw)&&
  /commence from the next year of the death of the author/iu.test(koreanLaw);
 const brazilArticle41=/Art\.\s*41/iu.test(brazilLaw)&&
  /setenta anos/iu.test(brazilLaw)&&
  /1º de janeiro do ano subseq[uü]ente ao de seu falecimento/iu.test(brazilLaw);
 const expiryYear=source.authorDeathYear+70;
 const termExpiryDate=expiryYear+"-12-31";
 const publicDomainFrom=(expiryYear+1)+"-01-01";
 const currentYear=Number.isSafeInteger(options.currentYear)?options.currentYear:new Date().getUTCFullYear();
 if(!workRecord||!authorRecord||!independentAuthorRecord||!koreanArticle39||!koreanArticle44||!brazilArticle41||
    source.authorBirthDate!=="1900-08-09"||source.authorDeathDate!=="1943-04-25"||
    source.expectedTermExpiryDate!==termExpiryDate||source.publicDomainFrom!==publicDomainFrom||
    !Number.isSafeInteger(expiryYear)||expiryYear>=currentYear){
  fail("Korean source failed exact KCC work/author identity, independent LTI identity, Korean Articles 39/44 or Brazilian Article 41 verification.","SOURCE_LICENSE_UNVERIFIED");
 }
 return Object.freeze({
  jurisdiction:"South Korea and Brazil",
  rightsBasis:"south-korea-copyright-act-articles-39-and-44-life-plus-70; brazil-law-9610-article-41-life-plus-70-from-january-1",
  authorBirthDate:source.authorBirthDate,authorDeathDate:source.authorDeathDate,
  termExpiryDate,publicDomainFrom,kccWorkId:source.kccWorkId,
  verifiedProofs:Object.freeze({kccWork:true,kccAuthor:true,ltiAuthor:true,koreanArticle39:true,koreanArticle44:true,brazilArticle41:true})
 });
}

/** Verify the exact transient UTF-8 text payload against binary and script-count pins. */
export function verifyRuntime30KoreanPlaintext(source,bytes){
 if(!source||!(bytes instanceof Uint8Array)||bytes.length!==source.expectedFileBytes||bytes.length>source.maxBytes){
  fail("Korean KCC attachment byte length is outside its exact pinned bounds.","SOURCE_SIZE_INVALID");
 }
 const digest=hash(bytes);
 if(digest!==source.expectedFileSha256)fail("Korean KCC attachment SHA-256 differs from the preflight pin.","SOURCE_HASH_MISMATCH");
 let text;
 try{text=new TextDecoder("utf-8",{fatal:true}).decode(bytes).replace(/^\uFEFF/u,"");}
 catch{fail("Korean KCC attachment is not valid UTF-8.","SOURCE_ENCODING_INVALID");}
 let codePoints=0,hangulCodePoints=0,hanjaCodePoints=0,lettersAndNumbers=0;
 for(const character of text){
  codePoints++;
  if(/[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/u.test(character))hangulCodePoints++;
  if(/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/u.test(character))hanjaCodePoints++;
  if(/[\p{L}\p{N}]/u.test(character))lettersAndNumbers++;
 }
 if(!text.includes(source.title)||!text.includes(source.author)||text.includes("\uFFFD")||
    codePoints!==source.expectedCodePoints||hangulCodePoints!==source.expectedHangulCodePoints||
    hanjaCodePoints!==source.expectedHanjaCodePoints||codePoints<4000||lettersAndNumbers===0||
    hangulCodePoints/lettersAndNumbers<0.98){
  fail("Korean KCC text content, UTF-8 encoding or Hangul-dominant Unicode quality differs from the preflight pins.","SOURCE_LANGUAGE_MISMATCH");
 }
 return Object.freeze({
  text,codePoints,hangulCodePoints,hanjaCodePoints,lettersAndNumbers,
  hangulShareOfLettersAndNumbers:Number((hangulCodePoints/lettersAndNumbers).toFixed(6)),
  rawSha256:digest,textSha256:hash(new TextEncoder().encode(text)),rawBytes:bytes.length
 });
}

async function acquireKoreanExpiredWork(source,deps){
 assertApprovedTestValidationSource(source);
 const emit=detail=>{try{deps.onProgress?.(Object.freeze({sourceId:source.sourceId,...detail}));}catch{/* progress cannot change acceptance */}};
 const [metadataPage,authorPage,ltiAuthorPage,koreanLawPage,brazilLawPage]=await Promise.all([
  getText(source.rightsProofUrl,"Korean Copyright Commission expired-work record",2_000_000,deps),
  getText(source.authorProofUrl,"Korean Copyright Commission author identity",1_500_000,deps),
  getText(source.secondaryAuthorProofUrl,"LTI Korea independent author identity",1_500_000,deps),
  getText(source.lawProofUrl,"South Korea Copyright Act Articles 39 and 44",1_500_000,deps),
  getText(source.brazilLawProofUrl,"Brazil Law No. 9.610/1998 Article 41",1_500_000,deps)
 ]);
 const rights=verifyRuntime30KoreanRightsEvidence(source,
  metadataPage.text,authorPage.text,ltiAuthorPage.text,koreanLawPage.text,brazilLawPage.text);
 emit({event:"korean-expired-work-rights-verified",jurisdiction:rights.jurisdiction,
  publicDomainFrom:rights.publicDomainFrom,termExpiryDate:rights.termExpiryDate,
  verifiedProofs:rights.verifiedProofs});
 let contentDispositionFilename=null;
 const bytes=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,{
  ...deps,
  validateResponse:({headers,status})=>{
   contentDispositionFilename=resolveRuntime30ContentDispositionFilename(
    headers?.get?.("content-disposition")??null);
   if(status!==200||contentDispositionFilename!==source.expectedFileName){
    fail("Korean official download did not return the exact Commission TXT attachment filename.","SOURCE_ATTACHMENT_IDENTITY_MISMATCH");
   }
   return true;
  }
 });
 const verified=verifyRuntime30KoreanPlaintext(source,bytes);
 emit({event:"korean-expired-work-bytes-verified",rawBytes:verified.rawBytes,
  rawSha256:verified.rawSha256,codePoints:verified.codePoints,hangulCodePoints:verified.hangulCodePoints,
  hanjaCodePoints:verified.hanjaCodePoints,contentDispositionFilename,textPersisted:false});
 return Object.freeze({
  text:verified.text,rawSha256:verified.rawSha256,textSha256:verified.textSha256,rawBytes:verified.rawBytes,
  license:source.workLicense,sourceUrl:source.sourceUrl,proofUrl:source.rightsProofUrl,
  sourceProofUrl:source.rightsProofUrl,authorProofUrl:source.authorProofUrl,
  secondaryAuthorProofUrl:source.secondaryAuthorProofUrl,lawProofUrl:source.lawProofUrl,
  brazilLawProofUrl:source.brazilLawProofUrl,
  rightsProofSha256:hash(metadataPage.bytes),authorProofSha256:hash(authorPage.bytes),
  secondaryAuthorProofSha256:hash(ltiAuthorPage.bytes),lawProofSha256:hash(koreanLawPage.bytes),
  brazilLawProofSha256:hash(brazilLawPage.bytes),rightsJurisdiction:source.rightsJurisdiction,
  publicDomainFrom:rights.publicDomainFrom,
  additionalRightsEvidence:Object.freeze({
   jurisdiction:"Brazil",law:"Law No. 9.610/1998",article:41,termYears:70,
   termExpiryDate:rights.termExpiryDate,publicDomainFrom:rights.publicDomainFrom,
   proofUrl:source.brazilLawProofUrl,proofSha256:hash(brazilLawPage.bytes)
  }),
  acquiredAtUtc:new Date().toISOString(),sourceVariety:source.sourceVariety,
  contentDispositionFilename,textPersisted:false
 });
}

async function acquire(source,proof,deps){
 if(source.sourceType==="korean-expired-work-plaintext")return acquireKoreanExpiredWork(source,deps);
 if(source.sourceType==="cc0-bengali-rabichaya-work")return acquireRuntime30RabiChayaWork(source,proof.rabiChaya,deps);
 if(source.sourceType==="cc0-thai-oldbooks-work")return acquireRuntime30ThaiOldBooksWork(source,proof.thaiOldBooks,deps);
 if(source.sourceType==="soranoha-public-domain-plaintext")return acquireRuntime30SoranohaWork(source,proof,deps);
 if(source.sourceType==="cc0-repository-file")return acquireCc0(source,proof,deps);
 if(source.sourceType==="common-voice-sentence-collector")return acquireCommonVoiceSentenceCollector(source,proof.commonVoice,deps);
 if(source.sourceType==="project-gutenberg")return acquireGutenberg(source,deps);
 if(source.sourceType==="commons-public-domain-scan")return acquireIndonesian(source,deps);
 if(source.sourceType==="commons-hindi-public-domain-scan")return acquireHindi(source,deps);
 if(source.sourceType==="commons-urdu-public-domain-scan")return acquireUrdu(source,deps);
 if(source.sourceType==="commons-arabic-public-domain-scan")return acquireArabic(source,deps);
 if(source.sourceType==="commons-ukrainian-public-domain-scan")return acquireUkrainian(source,deps);
 if(source.sourceType==="commons-farsi-public-domain-scan")return acquireFarsi(source,deps);
 if(source.sourceType==="commons-thai-public-domain-scan")return acquireThai(source,deps);
 if(source.sourceType==="commons-vietnamese-public-domain-scan")return acquireVietnamese(source,deps);
 if(source.sourceType==="commons-tamil-public-domain-scan")return acquireTamil(source,deps);
 if(source.sourceType==="macocu-parallel-sentence-tsv"){
  const proof=await getText(source.licenseProofUrl,"CLARIN MaCoCu CC0 rights proof",2*1024*1024,deps);
  verifyRuntime30MaCoCuRightsProof(source,proof.text);
  return acquireRuntime30MaCoCuParallelCorpus(source,{...deps,licenseProofSha256:hash(proof.bytes)});
 }
 fail("Source family is not allowlisted.","SOURCE_NOT_ALLOWLISTED");
}

const LAYER_NOT_EXECUTED = "not-executed-no-reviewed-resource";

/** Summarize a public runtime profile without copying source text or annotations. */
function summarizeProfileCollection(value) {
  const profiles = Array.isArray(value) ? value : [];
  if (profiles.length === 0) {
    return Object.freeze({ status: LAYER_NOT_EXECUTED, profileCount: 0, statusCounts: Object.freeze({}) });
  }
  const counts = Object.create(null);
  for (const profile of profiles) {
    const status = typeof profile?.analysis?.status === "string"
      ? profile.analysis.status
      : "missing-status";
    counts[status] = (counts[status] ?? 0) + 1;
  }
  const statuses = Object.keys(counts);
  const status = counts.rejected > 0 ? "rejected"
    : statuses.every(item => item === "complete") ? "complete"
    : statuses.every(item => item === "unavailable") ? "unavailable"
    : "partial";
  return Object.freeze({
    status,
    profileCount: profiles.length,
    statusCounts: Object.freeze({ ...counts })
  });
}

function combineLayerSummaries(components) {
  const statuses = components.map(([, item]) => item.status);
  const status = statuses.every(item => item === LAYER_NOT_EXECUTED) ? LAYER_NOT_EXECUTED
    : statuses.some(item => item === "rejected") ? "rejected"
    : statuses.every(item => item === "complete") ? "complete"
    : statuses.every(item => item === "unavailable") ? "unavailable"
    : "partial";
  return Object.freeze({
    status,
    components: Object.freeze(Object.fromEntries(components.map(([name, item]) => [name, item.status])))
  });
}

/**
 * Describe the five RUNTIME-30 fronts actually returned by one runtime call.
 * Empty profile arrays are explicitly reported as not executed: the live
 * literature smoke test intentionally supplies no unreviewed language assets.
 */
export function summarizeRuntime30LayerEvidence(result) {
  const morphology = summarizeProfileCollection(result?.morphologyProfiles);
  const syntax = summarizeProfileCollection(result?.syntaxProfiles);
  const grammaticalRelations = summarizeProfileCollection(result?.grammaticalRelationProfiles);
  const contextualMeaning = summarizeProfileCollection(result?.semanticContextProfiles);
  const semanticRelations = summarizeProfileCollection(result?.semanticRelationProfiles);
  const interpretation = summarizeProfileCollection(result?.interpretationProfiles);
  const pragmatics = summarizeProfileCollection(result?.pragmaticsProfiles);

  let culturalNoteCandidateCount = 0;
  for (const profile of (Array.isArray(result?.pragmaticsProfiles) ? result.pragmaticsProfiles : [])) {
    const occurrences = profile?.analysis?.occurrences;
    if (!Array.isArray(occurrences)) continue;
    for (const occurrence of occurrences) {
      if (!Array.isArray(occurrence?.candidates)) continue;
      culturalNoteCandidateCount += occurrence.candidates.filter(candidate =>
        typeof candidate?.culturalNote === "string" && candidate.culturalNote.trim().length > 0
      ).length;
    }
  }

  return Object.freeze({
    morphosyntax: combineLayerSummaries([
      ["morphology", morphology], ["syntax", syntax], ["grammaticalRelations", grammaticalRelations]
    ]),
    contextualMeaning,
    grammaticalSemanticRelations: combineLayerSummaries([
      ["grammaticalRelations", grammaticalRelations], ["semanticRelations", semanticRelations]
    ]),
    ambiguityIdiomsPragmaticsCulturalNuance: Object.freeze({
      status: combineLayerSummaries([
        ["ambiguityReconciliation", interpretation], ["idiomsAndPragmatics", pragmatics]
      ]).status,
      components: Object.freeze({
        ambiguityReconciliation: interpretation.status,
        idiomsAndPragmatics: pragmatics.status
      }),
      culturalNotes: Object.freeze({
        status: culturalNoteCandidateCount > 0 ? "cultural-note-present-in-reviewed-resource" :
          pragmatics.profileCount > 0 ? "no-note-in-observed-candidates" : LAYER_NOT_EXECUTED,
        candidateCount: culturalNoteCandidateCount
      })
    }),
    independentHumanValidation: Object.freeze({
      status: "not-performed-in-this-runtime-test",
      goldCases: 0,
      independentReviewers: 0,
      adjudication: "not-performed",
      credentialAuthentication: "not-performed"
    })
  });
}

const RUNTIME30_COMPONENT_PATHS = Object.freeze({
  morphology: chunk => chunk.morphosyntax?.components?.morphology,
  syntax: chunk => chunk.morphosyntax?.components?.syntax,
  grammaticalRelations: chunk => chunk.grammaticalSemanticRelations?.components?.grammaticalRelations,
  contextualMeaning: chunk => chunk.contextualMeaning?.status,
  semanticRelations: chunk => chunk.grammaticalSemanticRelations?.components?.semanticRelations,
  ambiguityReconciliation: chunk => chunk.ambiguityIdiomsPragmaticsCulturalNuance?.components?.ambiguityReconciliation,
  idiomsAndPragmatics: chunk => chunk.ambiguityIdiomsPragmaticsCulturalNuance?.components?.idiomsAndPragmatics,
  culturalNotes: chunk => chunk.ambiguityIdiomsPragmaticsCulturalNuance?.culturalNotes?.status
});

const EXECUTED_RUNTIME_LAYER_STATUSES = new Set(["complete", "partial", "unavailable", "rejected", "cultural-note-present-in-reviewed-resource", "no-note-in-observed-candidates"]);

function summarizeLayerStatuses(rows, statusForChunk) {
  const observations = rows.flatMap(row => {
    const chunks = Array.isArray(row.layersByChunk) ? row.layersByChunk : [];
    return chunks.length > 0 ? chunks.map(statusForChunk) : ["missing-status"];
  });
  const statusCounts = Object.create(null);
  for (const status of observations) statusCounts[status] = (statusCounts[status] ?? 0) + 1;
  const perLanguage = rows.map(row => {
    const chunks = Array.isArray(row.layersByChunk) ? row.layersByChunk : [];
    const statuses = chunks.length > 0 ? chunks.map(statusForChunk) : ["missing-status"];
    const executed = statuses.some(status => EXECUTED_RUNTIME_LAYER_STATUSES.has(status));
    const unknown = !executed && statuses.some(status => status !== LAYER_NOT_EXECUTED);
    return { executed, unknown, notExecuted: !executed && !unknown };
  });
  return Object.freeze({
    chunkObservations: observations.length,
    executedChunkObservations: observations.filter(status => EXECUTED_RUNTIME_LAYER_STATUSES.has(status)).length,
    notExecutedChunkObservations: observations.filter(status => status === LAYER_NOT_EXECUTED).length,
    unknownChunkObservations: observations.filter(status =>
      !EXECUTED_RUNTIME_LAYER_STATUSES.has(status) && status !== LAYER_NOT_EXECUTED
    ).length,
    executedLanguages: perLanguage.filter(item => item.executed).length,
    notExecutedLanguages: perLanguage.filter(item => item.notExecuted).length,
    unknownLanguages: perLanguage.filter(item => item.unknown).length,
    statusCounts: Object.freeze({ ...statusCounts })
  });
}

export function summarizeRuntimeLayerCoverage(runtimeRows) {
  const layers = [
    "morphosyntax",
    "contextualMeaning",
    "grammaticalSemanticRelations",
    "ambiguityIdiomsPragmaticsCulturalNuance"
  ];
  const aggregate = Object.fromEntries(layers.map(layer => [
    layer,
    summarizeLayerStatuses(runtimeRows, chunk => {
      const status = chunk?.[layer]?.status;
      return typeof status === "string" ? status : "missing-status";
    })
  ]));
  const componentCoverage = Object.fromEntries(Object.entries(RUNTIME30_COMPONENT_PATHS).map(([name, readStatus]) => [
    name,
    summarizeLayerStatuses(runtimeRows, chunk => {
      const status = readStatus(chunk ?? {});
      return typeof status === "string" ? status : "missing-status";
    })
  ]));
  return Object.freeze({
    ...aggregate,
    componentCoverage: Object.freeze(componentCoverage)
  });
}
export function executeRuntimeOnRealText(languageBase,value,chunkIndex=0){
 const points=Array.from(String(value));
 if(points.length===0||points.length>RUNTIME_CHUNK)fail("Runtime test chunk is outside the permitted size.","RUNTIME_CHUNK_SIZE_INVALID");
 const result=processLanguageDocument({projectId:"runtime30-real-text-validation",documentId:"pd-"+languageBase+"-"+chunkIndex,revision:1,fileName:"licensed-source-test.txt",bytes:new TextEncoder().encode(value),languageTag:languageBase});
 if(result.status==="rejected"||result.status==="unavailable")fail("Runtime rejected real text for "+languageBase,"RUNTIME_REJECTED_REAL_TEXT");
 if(result.source?.reconstructionExact!==true)fail("Exact reconstruction failed for "+languageBase,"RUNTIME_RECONSTRUCTION_FAILED");
 return {status:result.status,reconstructionExact:true,codePointsSubmitted:points.length,layerEvidence:summarizeRuntime30LayerEvidence(result)};
}
async function loadRegistry(deps){
 const registry=deps.registry??JSON.parse(await readFile(REGISTRY,"utf8"));
 // Non-canonical source subsets are permitted only through the explicit dependency-injection seam used by unit tests.
 const testFixtureRegistry=deps.allowTestRegistry===true&&deps.registry!==undefined;
 const audit=testFixtureRegistry?{valid:true,errors:[]}:auditRuntime30AuthorizedRegistry(registry);
 if(!audit.valid)fail("Authorized source registry failed the canonical audit: "+audit.errors.join(" | "),"SOURCE_REGISTRY_INVALID");
 if(registry?.schemaVersion!=="1.0.0"||registry.registryId!==RUNTIME30_AUTHORIZED_REGISTRY_ID||registry.policyId!==EXTERNAL_CORPUS_POLICY_ID||registry.purpose!==RUNTIME30_AUTHORIZED_REGISTRY_PURPOSE||registry.neuralTrainingPolicyId!=="OWNER-RUNTIME30-NEURAL-TRAINING-2026-12-06"||registry.neuralTrainingAllowed!==true||registry.neuralCheckpointCreationAllowed!==true||registry.neuralCheckpointPublicArtifactsAllowed!==false||registry.neuralCheckpointRepositoryCommitAllowed!==false||registry.requiredLanguageCount!==30||!Array.isArray(registry.sources)||(!testFixtureRegistry&&registry.sources.length!==RUNTIME30_AUTHORIZED_SOURCE_COUNT)||registry.trainingAllowed!==true||registry.modelCreationAllowed!==true||registry.derivedProfileCreationAllowed!==true||registry.rawTextPersistenceAllowed!==false||registry.rawTextUploadedAllowed!==false||registry.rawTextCommittedAllowed!==false)fail("Owner training source registry invalid.","SOURCE_REGISTRY_INVALID");
 const languages=registry.sources.map(source=>source.languageBase);
 const sourceIds=registry.sources.map(source=>source.sourceId);
 const presentLanguages=new Set(languages);
 if(new Set(sourceIds).size!==sourceIds.length||sourceIds.some(id=>typeof id!=="string"||id.length===0))fail("Registry contains duplicate or empty source IDs.","SOURCE_REGISTRY_INVALID");
 if(LANGS.some(language=>!presentLanguages.has(language))||languages.some(language=>!LANGS.includes(language)))fail("Registry must cover exactly the 30 target base languages; multiple works per language are allowed.","SOURCE_LANGUAGE_COVERAGE_INVALID");
 const catalog=new Set(LANGUAGE_CATALOG.map(item=>item.tag));
 for(const source of registry.sources){assertApprovedTestValidationSource(source);if(!catalog.has(source.languageBase))fail("Language is not in runtime catalog: "+source.languageBase,"RUNTIME_LANGUAGE_CATALOG_MISMATCH");}
 return registry;
}
/**
 * Prioritize actual source acquisition for the least-covered base languages.
 * The queue carries each immutable source and its original registry index:
 * acquisition may finish in a different order, but training/evaluation ledgers
 * are always written back in manifest order.
 */
export function createRuntime30CoveragePrioritizedAcquisitionQueue(sources,options={}){
 if(!Array.isArray(sources))fail("Coverage-prioritized acquisition requires a source array.","INVALID_ARGUMENT");
 const authorizedCounts=new Map(),eligibleCounts=new Map(),preflightBySourceId=new Map(),seen=new Set();
 const applyPreflightQuarantines=options.applyPreflightQuarantines!==false;
 for(const source of sources){
  if(!source||typeof source.sourceId!=="string"||!source.sourceId.trim()||
     typeof source.languageBase!=="string"||!source.languageBase.trim()||
     typeof source.sourceType!=="string"||!source.sourceType.trim()||seen.has(source.sourceId)){
   fail("Coverage-prioritized acquisition received missing, duplicate or invalid source identity.","SOURCE_REGISTRY_INVALID");
  }
  seen.add(source.sourceId);
  authorizedCounts.set(source.languageBase,(authorizedCounts.get(source.languageBase)??0)+1);
  const quarantine=applyPreflightQuarantines?resolveRuntime30SourcePreflightQuarantine(source):null;
  preflightBySourceId.set(source.sourceId,quarantine);
  if(!quarantine)eligibleCounts.set(source.languageBase,(eligibleCounts.get(source.languageBase)??0)+1);
 }
 return Object.freeze(sources.map((source,registryIndex)=>Object.freeze({
  source,sourceId:source.sourceId,languageBase:source.languageBase,sourceType:source.sourceType,
  registryIndex,
  authorizedSourceCount:authorizedCounts.get(source.languageBase)??0,
  eligibleSourceCount:eligibleCounts.get(source.languageBase)??0,
  preflightQuarantine:preflightBySourceId.get(source.sourceId)??null
 })).sort((left,right)=>
  left.eligibleSourceCount-right.eligibleSourceCount||left.registryIndex-right.registryIndex
 ));
}

export async function validateApprovedLiteratureRuntime30(options={},deps={}){
 const registry=await loadRegistry(deps);
 const baseProof=deps.cc0Proof??await cc0Proof(deps);
 const hasCommonVoice=registry.sources.some(source=>source.sourceType==="common-voice-sentence-collector");
 const commonVoice=hasCommonVoice?(deps.commonVoiceProof??(deps.acquireImpl?null:await commonVoiceProof(deps))):null;
 const hasSoranoha=registry.sources.some(source=>source.sourceType==="soranoha-public-domain-plaintext");
  const hasRabiChaya=registry.sources.some(source=>source.sourceType==="cc0-bengali-rabichaya-work");
 const hasThaiOldBooks=registry.sources.some(source=>source.sourceType==="cc0-thai-oldbooks-work");
 const soranoha=hasSoranoha?(deps.soranohaProof??(deps.acquireImpl?null:await soranohaProof(deps))):null;
  const rabiChaya=hasRabiChaya?(deps.rabiChayaProof??(deps.acquireImpl?null:await fetchRuntime30RabiChayaRightsProof(deps))):null;
   const thaiOldBooks=hasThaiOldBooks?(deps.thaiOldBooksProof??(deps.acquireImpl?null:await fetchRuntime30ThaiOldBooksRightsProof(deps))):null;
   const proof={...baseProof,commonVoice,soranoha,rabiChaya,thaiOldBooks};
 const maxConcurrentSources=options.maxConcurrentSources??RUNTIME30_MAX_CONCURRENT_SOURCES;
 const sources=[];
 let totalBytes=0,totalSampledCodePoints=0,totalSegments=0;
 const runtimeByLanguage=new Map();
 const sampledCodePointsByLanguage=new Map();
 const applyPreflightQuarantines=typeof deps.acquireImpl!=="function";
 const authorizedSourceCountByLanguage=new Map(),sourceCountByLanguage=new Map();
 for(const source of registry.sources){
  authorizedSourceCountByLanguage.set(source.languageBase,(authorizedSourceCountByLanguage.get(source.languageBase)??0)+1);
  if(!applyPreflightQuarantines||!resolveRuntime30SourcePreflightQuarantine(source)){
   sourceCountByLanguage.set(source.languageBase,(sourceCountByLanguage.get(source.languageBase)??0)+1);
  }
 }
 for(const languageBase of LANGS){
  if((sourceCountByLanguage.get(languageBase)??0)<1)fail("No acquisition-eligible authorized source remains for "+languageBase,"SOURCE_LANGUAGE_COVERAGE_INVALID");
 }
 const perSourceBudgetByLanguage=new Map([...sourceCountByLanguage].map(([languageBase,count])=>[
  languageBase,resolveRuntime30BalancedSourceSampleBudget(options.maxCodePoints??DEFAULT_MAX,count)
 ]));
 const prioritizedAcquisitionQueue=createRuntime30CoveragePrioritizedAcquisitionQueue(registry.sources,{applyPreflightQuarantines});
 const acquisition=await mapSourcesWithConcurrency(prioritizedAcquisitionQueue,maxConcurrentSources,async (queueItem,acquisitionSequence,signal)=>{
  const source=queueItem.source;
  const sourceIndex=queueItem.registryIndex;
  // Pass the pool-owned abort signal through every source adapter so a fatal
  // rights/integrity failure can stop active HTTP requests and OCR work.
  const acquisitionDeps={...deps,signal,maxSampleCodePoints:source.sourceType==="common-voice-sentence-collector"?Math.max(MIN,perSourceBudgetByLanguage.get(source.languageBase)):perSourceBudgetByLanguage.get(source.languageBase)};
  let acquired=null,sample="";
  const acquisitionStartedAt=Date.now();
  deps.onProgress?.(Object.freeze({
   event:"source-acquisition-started",
   sourceId:source.sourceId,
   languageBase:source.languageBase,
   sourceIndex:sourceIndex+1,
   acquisitionSequence:acquisitionSequence+1,
   languageAuthorizedSourceCount:queueItem.authorizedSourceCount,
   totalSources:registry.sources.length
  }));
  try{
   acquired=await(acquisitionDeps.acquireImpl??acquire)(source,proof,acquisitionDeps);
   deps.onProgress?.(Object.freeze({
    event:"source-acquisition-completed",
    sourceId:source.sourceId,
    languageBase:source.languageBase,
    sourceIndex:sourceIndex+1,
    totalSources:registry.sources.length,
    rawSourceBytes:acquired.rawBytes,
    acquisitionRoute:acquired.acquisitionRoute??null,
    elapsedMilliseconds:Date.now()-acquisitionStartedAt
   }));
   if(typeof acquired?.text!=="string")fail("Source did not produce a transient text string: "+source.sourceId,"SOURCE_TEXT_INVALID");
   const acquiredAtUtc=acquired.acquiredAtUtc??new Date().toISOString();
   if(typeof acquiredAtUtc!=="string"||!Number.isFinite(Date.parse(acquiredAtUtc))){
    fail("Source acquisition timestamp is missing or invalid: "+source.sourceId,"SOURCE_TIMESTAMP_INVALID");
   }
   const sourceVersion=resolveRuntime30SourceVersion(source,acquired.rawSha256);
   const rawText=acquired.text;
   // The configured budget is per language, not per source. Divide it across
   // that language's authorized works so languages with many sources cannot
   // dominate statistical, neural and specialist training.
   const sourceSampleBudget=perSourceBudgetByLanguage.get(source.languageBase)??MIN_SOURCE_SAMPLE;
   const samplingStrategy=source.sourceType==="common-voice-sentence-collector"
    ?"complete-source-lines-even-v1":"unicode-code-point-windows-even-v1";
   sample=source.sourceType==="common-voice-sentence-collector"
    ?sampleRuntime30SentenceLinesEvenly(rawText,sourceSampleBudget,MIN_SOURCE_SAMPLE)
    :sampleTextEvenly(rawText,sourceSampleBudget,MIN_SOURCE_SAMPLE);
   const samplePoints=Array.from(sample).length;
   if(samplePoints<MIN_SOURCE_SAMPLE)fail("Source sample too short to split safely for "+source.languageBase,"SOURCE_TEXT_TOO_SHORT");
   sampledCodePointsByLanguage.set(source.languageBase,(sampledCodePointsByLanguage.get(source.languageBase)??0)+samplePoints);
   if(typeof deps.onAcquiredSample==="function")await deps.onAcquiredSample(source,sample,{rawSha256:acquired.rawSha256,textSha256:acquired.textSha256,rawBytes:acquired.rawBytes,title:acquired.title??source.title,author:acquired.author??source.author,authorAttributionStatus:acquired.authorAttributionStatus??null,sourceRepo:source.sourceRepo??null,sourceCardUrl:source.sourceCardUrl??null,licenseProofUrl:acquired.licenseProofUrl??source.licenseProofUrl??null,rightsProofUrl:source.rightsProofUrl??null,recordCount:acquired.recordCount??null,retainedRecordCount:acquired.retainedRecordCount??null,recordAudit:acquired.recordAudit??null,segmentCodePoints:acquired.segmentCodePoints??null,license:acquired.license,sourceUrl:acquired.sourceUrl,acquisitionRoute:acquired.acquisitionRoute??null,proofUrl:acquired.proofUrl,sourceProofUrl:acquired.sourceProofUrl??source.sourceProofUrl??null,acquiredAtUtc,sourceVersion,sourceCommit:source.sourceCommit??null,sourcePath:source.path??null,sourceEbookId:source.ebookId??null,sourceBlobSha1:source.blobSha??null,sourceBlobSha256:acquired.sourceBlobSha256??source.blobSha256??null,ocr:acquired.ocr??null,sampledCodePoints:samplePoints,samplingStrategy});
   const chunks=splitRuntimeChunks(sample,source.locale??source.expectedLanguage??source.languageBase),checks=[];
   for(let index=0;index<chunks.length;index++){
    const check=(deps.runtimeImpl??executeRuntimeOnRealText)(source.languageBase,chunks[index],index);
    if(check?.reconstructionExact!==true||!["complete","partial"].includes(check.status))fail("Runtime check did not preserve source text for "+source.languageBase,"RUNTIME_RECONSTRUCTION_FAILED");
    checks.push(check);
   }
   const codePoints=checks.reduce((sum,check)=>sum+check.codePointsSubmitted,0);
   const sampleSha256=hash(new TextEncoder().encode(sample));
   sources[sourceIndex]={languageBase:source.languageBase,languageName:source.languageName,sourceId:source.sourceId,title:acquired.title??source.title,author:acquired.author??source.author,locale:source.locale??source.expectedLanguage??source.languageBase,sourceType:source.sourceType,sourceVersion,sourceCommit:source.sourceCommit??null,sourcePath:source.path??null,sourceRepo:source.sourceRepo??null,sourceEbookId:source.ebookId??null,sourceBlobSha1:source.blobSha??null,sourceBlobSha256:acquired.sourceBlobSha256??source.blobSha256??null,samplingStrategy,acquiredAtUtc,sourceUrl:acquired.sourceUrl,acquisitionRoute:acquired.acquisitionRoute??null,rightsProofUrl:acquired.proofUrl,licenseProofUrl:acquired.licenseProofUrl??source.licenseProofUrl??null,sourceProofUrl:acquired.sourceProofUrl??source.sourceProofUrl??null,sentencePolicyUrl:acquired.sentencePolicyUrl??source.sentencePolicyUrl??null,termsProofUrl:source.termsProofUrl??null,license:acquired.license,jurisdiction:source.rightsJurisdiction,...(acquired.additionalRightsEvidence?{additionalRightsEvidence:acquired.additionalRightsEvidence}:{}),rawSourceSha256:acquired.rawSha256,normalizedTextSha256:acquired.textSha256,sampleSha256,rawSourceBytes:acquired.rawBytes,recordCount:acquired.recordCount??null,retainedRecordCount:acquired.retainedRecordCount??null,recordAudit:acquired.recordAudit??null,segmentCodePoints:acquired.segmentCodePoints??null,sampledCodePoints:samplePoints,ocr:acquired.ocr??null};
   const row={languageBase:source.languageBase,sourceId:source.sourceId,segmentsTested:checks.length,codePointsTested:codePoints,statuses:checks.reduce((counts,check)=>(counts[check.status]=(counts[check.status]??0)+1,counts),{}),allReconstructedExactly:checks.every(check=>check.reconstructionExact),layersByChunk:checks.map((check,index)=>({sourceId:source.sourceId,chunkIndex:index,...(check.layerEvidence??summarizeRuntime30LayerEvidence(null))}))};
   const rows=runtimeByLanguage.get(source.languageBase)??[];
   rows.push(row);runtimeByLanguage.set(source.languageBase,rows);
   totalBytes+=acquired.rawBytes;totalSampledCodePoints+=samplePoints;totalSegments+=checks.length;
   deps.onProgress?.(Object.freeze({
    event:"source-runtime-validation-completed",
    sourceId:source.sourceId,
    languageBase:source.languageBase,
    sourceIndex:sourceIndex+1,
    totalSources:registry.sources.length,
    sampledCodePoints:samplePoints,
    runtimeSegments:checks.length,
    elapsedMilliseconds:Date.now()-acquisitionStartedAt
   }));
  }catch(error){
   deps.onProgress?.(Object.freeze({
    event:"source-acquisition-or-validation-failed",
    sourceId:source.sourceId,
    languageBase:source.languageBase,
    sourceIndex:sourceIndex+1,
    totalSources:registry.sources.length,
    errorCode:error?.code??"SOURCE_ACQUISITION_FAILED",
    elapsedMilliseconds:Date.now()-acquisitionStartedAt
   }));
   throw error;
  }finally{
   sample="";
   if(acquired&&typeof acquired==="object")acquired.text="";
   acquired=null;
  }
  },deps.signal,{
   maxSourceRetries:1,
  maxMacocuSourceRetries:2,
  retryDelayMs:2000,
  applyPreflightQuarantines,
  onPreflightQuarantine:(queueItem,quarantine)=>{
   const source=queueItem?.source??queueItem;
   deps.onProgress?.(Object.freeze({
    event:"source-preflight-quarantined",sourceId:source.sourceId,languageBase:source.languageBase,
    errorCode:quarantine.errorCode,expectedMd5:quarantine.expectedMd5,
    expectedEntries:quarantine.expectedEntries,dataRowsSeen:quarantine.dataRowsSeen,
    malformedRowsQuarantined:quarantine.malformedRowsQuarantined,
    maximumQuarantinedRows:quarantine.maximumQuarantinedRows,
    recheckWhen:quarantine.recheckWhen
   }));
  },
  onRetry:(source,retryAttempt,errorCode)=>deps.onProgress?.(Object.freeze({
   event:"source-acquisition-retrying",sourceId:source.sourceId,languageBase:source.languageBase,
   retryAttempt,errorCode
  }))
 });
  for(const languageBase of LANGS){
  if((sampledCodePointsByLanguage.get(languageBase)??0)<MIN)fail("Combined source text is insufficient for "+languageBase,"LANGUAGE_TEXT_TOO_SHORT");
 }
 const sourceOrder=new Map(registry.sources.map((source,index)=>[source.sourceId,index]));
 const runtime=[...runtimeByLanguage.entries()].sort((a,b)=>LANGS.indexOf(a[0])-LANGS.indexOf(b[0])).map(([languageBase,rows])=>({
  languageBase,sourceCount:rows.length,sourceIds:rows.sort((left,right)=>sourceOrder.get(left.sourceId)-sourceOrder.get(right.sourceId)).map(row=>row.sourceId),
  segmentsTested:rows.reduce((sum,row)=>sum+row.segmentsTested,0),
  codePointsTested:rows.reduce((sum,row)=>sum+row.codePointsTested,0),
  allReconstructedExactly:rows.every(row=>row.allReconstructedExactly),
  layersByChunk:rows.flatMap(row=>row.layersByChunk)
 }));
 if(runtime.length!==30||runtime.some(item=>!item.allReconstructedExactly))fail("Runtime functional validation did not complete for all 30 languages.","RUNTIME30_VALIDATION_INCOMPLETE");
 return {
  schemaVersion:"runtime30-real-text-validation-report/1.3.0",
  status:"validated-30-language-runtime-against-allowlisted-real-text",
  policyId:registry.policyId,registryId:registry.registryId,targetLanguages:30,
  authorizedSourceCount:registry.sources.length,worksAcquired:sources.filter(Boolean).length,
  sourceFailures:Object.freeze([...acquisition.failures].sort((left,right)=>
   registry.sources.findIndex(source=>source.sourceId===left.sourceId)-
   registry.sources.findIndex(source=>source.sourceId===right.sourceId)
  )),
  languagesWithTemporaryText:new Set(sources.filter(Boolean).map(source=>source.languageBase)).size,languagesRuntimeValidated:runtime.filter(item=>item.allReconstructedExactly).length,
  totalSourceBytes:totalBytes,totalSampledCodePoints,totalRuntimeSegmentsTested:totalSegments,
  maxConcurrentSources,
  samplingPolicy:"balanced-by-language; per-language code-point budget divided evenly across acquisition-eligible sources; legal authorization remains separate from quality quarantine",
  perLanguageSampleBudgets:Object.freeze(Object.fromEntries([...perSourceBudgetByLanguage].map(([languageBase,perSourceBudget])=>[
   languageBase,Object.freeze({
    authorizedSourceCount:authorizedSourceCountByLanguage.get(languageBase)??0,
    eligibleAcquisitionSourceCount:sourceCountByLanguage.get(languageBase)??0,
    perSourceCodePointCap:perSourceBudget,
    languageCodePointCap:options.maxCodePoints??DEFAULT_MAX
   })
  ]))),
  layerCoverage:summarizeRuntimeLayerCoverage(runtime),
  independentGoldValidation:false,independentHumanReview:false,
  trainingPerformed:false,externalModelCreated:false,derivedProfileCreated:false,productIncorporation:false,
  rawTextPersisted:false,rawTextPrinted:false,rawTextUploaded:false,rawTextCommitted:false,
  sources:sources.filter(Boolean),runtime,
  limitations:["This workflow performs functional runtime tests only; it does not train or create models/profiles.","The literary texts are not annotated gold and do not certify linguistic correctness, idiom coverage or cultural competence.","The Indonesian scan is OCR-derived and unreviewed.","Independent human validation and adjudication remain separate requirements."]
 };
}
async function main(){
 const options=parseOptions(process.argv.slice(2));
 const report=await validateApprovedLiteratureRuntime30(options);
 process.stdout.write(JSON.stringify(report,null,2)+"\n");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 main().catch(error=>{process.stderr.write(JSON.stringify({code:error?.code??"runtime30-test-validation-error",message:String(error?.message??error)})+"\n");process.exitCode=1;});
}
