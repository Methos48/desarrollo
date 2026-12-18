import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {parseOptions,stripMarkdownFrontmatter,stripProjectGutenberg,sampleTextEvenly,sampleRuntime30SentenceLinesEvenly,sanitizeRuntime30CommonVoiceSentenceCollector,resolveRuntime30BalancedSourceSampleBudget,splitRuntimeChunks,authorIdentityMatches,getBytes,resolveRetryAfterMilliseconds,resolveRuntime30GutenbergMirrorUrl,resolveRuntime30GutenbergWaterlooMirrorUrl,resolveRuntime30GutenbergXmissionMirrorUrl,resolveRuntime30GutenbergFallbackMirrorUrl,resolveRuntime30GutenbergRsyncDirectory,parseRuntime30GutenbergRsyncTextFiles,fetchRuntime30GutenbergSource,fetchRuntime30GutenbergRsyncSource,fetchRuntime30BrazilianRightsProof,validateRuntime30BrazilianGutenbergRights,fetchRuntime30IndonesianLawProof,verifyRuntime30IndonesianCopyrightLawText,verifyRuntime30IndonesianRightsEvidence,verifyRuntime30IndonesianPdfPins,verifyRuntime30IndonesianPageCount,fetchRuntime30PinnedMcmFile,acquireRuntime30McmWork,acquireRuntime30SoranohaWork,createRuntime30KeyedSerialQueue,validateApprovedLiteratureRuntime30,summarizeRuntime30LayerEvidence,summarizeRuntimeLayerCoverage,mapSourcesWithConcurrency,RUNTIME30_MAX_CONCURRENT_SOURCES,createRuntime30CoveragePrioritizedAcquisitionQueue,createRuntime30SerialQueue,createWikimediaCurlArguments,createRuntime30GutenbergMirrorCurlArguments,runRuntime30OcrCommand,RUNTIME30_OCR_COMMAND_TIMEOUT_MS,RUNTIME30_INDONESIAN_OCR_PAGE_WORKERS,runRuntime30IndonesianOcrPagesWithConcurrency,withRuntime30IndonesianOcrSlot,acquireRuntime30GutenbergWork,extractRuntime30McmStorySegment,normalizeRuntime30McmSourceText,assertRuntime30McmSegmentCodePoints,resolveRuntime30SourceVersion,isRuntime30McmEditorialQualityBlocked,buildRuntime30RabiChayaWorkText,buildRuntime30RabiChayaSourceProvenance,verifyRuntime30RabiChayaRightsProof,createRuntime30ParquetArrayBuffer,parseRuntime30DracorTeiDocument,fetchRuntime30PinnedDracorFile,verifyRuntime30HindiRightsEvidence,verifyRuntime30HindiPdfPins,resolveRuntime30AcquiredWorkLicense,verifyRuntime30UrduRightsEvidence,verifyRuntime30UrduPdfPins,verifyRuntime30VietnameseRightsEvidence,verifyRuntime30VietnamesePdfPins,verifyRuntime30TamilRightsEvidence,verifyRuntime30TamilPdfPins,verifyRuntime30TamilScanPins,verifyRuntime30TamilDjvuHeader,verifyRuntime30ArabicRightsEvidence,verifyRuntime30ArabicPdfHeader,verifyRuntime30ThaiRightsEvidence,verifyRuntime30ThaiPdfHeader,verifyRuntime30UkrainianRightsEvidence,verifyRuntime30UkrainianPdfHeader,verifyRuntime30FarsiRightsEvidence,verifyRuntime30FarsiPdfPins,verifyRuntime30FarsiPdfHeader,verifyRuntime30KoreanRightsEvidence,verifyRuntime30KoreanPlaintext,validateRuntime30ThaiOldBooksParquetSchema,validateRuntime30ThaiOldBooksRows,verifyRuntime30ThaiOldBooksRightsProof,buildRuntime30ThaiOldBooksWorkText,assertRuntime30SourceUrlAllowlisted,decodeRuntime30ApprovedSourceText} from "../scripts/acquire-train-approved-literature-runtime30.mjs";
import {assertApprovedTestValidationSource,assertExternalTrainingDisabled,EXTERNAL_CORPUS_POLICY_ID} from "../scripts/external-corpus-policy.mjs";
import {resolveRuntime30ContentDispositionFilename} from "../scripts/runtime30-content-disposition-filename.mjs";
import {RUNTIME30_AUTHORIZED_REGISTRY_ID,RUNTIME30_AUTHORIZED_REGISTRY_PURPOSE,RUNTIME30_AUTHORIZED_SOURCE_COUNT} from "../scripts/audit-runtime30-authorized-registry.mjs";
import {verifyRuntime30GutenbergTextHeader} from "../scripts/acquire-train-approved-literature-runtime30.mjs";
import {RUNTIME30_THAI_OLDBOOKS_SOURCE,RUNTIME30_THAI_OLDBOOK_TITLES} from "../scripts/runtime30-thai-oldbooks-manifest.mjs";

const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
const runtime30OcrAbortErrorForTest=()=>Object.assign(new Error("test page cancelled"),{code:"SOURCE_ACQUISITION_ABORTED"});




function createRabiChayaRowsFixture(){
 const sources=registry.sources.filter(source=>source.sourceType==="cc0-bengali-rabichaya-work");
 const novelCounts={
  "Gora":58,"Noukadubi":43,"Chokher Bali":42,"Ghare-Baire":1,
  "Bouthakuranir Haat":36,"Rajarshi":41,"Prajapatir Nirbandha":13,"Chaturanga":8,
  "Jogajog":47,"Shesher Kabita":11,"Dui Bon":1,"Malancha":9,"Char Adhyay":5
 };
 const excluded=[
  {title:"Jogajog",year:1929,unitType:"chapter"},
  {title:"Shesher Kabita",year:1929,unitType:"chapter"},
  {title:"Dui Bon",year:1932,unitType:"chapter"},
  {title:"Malancha",year:1934,unitType:"chapter"},
  {title:"Char Adhyay",year:1934,unitType:"chapter"},
  {title:"Kabuliwala",year:1892,unitType:"story"},
  {title:"Dan-Pratidan",year:1892,unitType:"story"}
 ];
 const works=[
  ...sources.map(source=>({
   title:source.workTitleEn,year:source.firstPublicationYear,
   unitType:source.workType==="novel"?"chapter":"story"
  })),
  ...excluded
 ];
 const rows=[];
 for(const work of works){
  const count=work.unitType==="chapter"?(novelCounts[work.title]??0):1;
  assert.ok(count>0,"fixture must include chapter/story record count for "+work.title);
  const iaIdentifier=work.unitType==="chapter"?"in.ernet.dli.2015.455797":"in.ernet.dli.2015.300327";
  const sourcePdf=work.unitType==="chapter"?"Upanyas-Samagra.pdf":"Galpoguccha.pdf";
  const workId=work.title.toLowerCase().replace(/[^a-z0-9]+/gu,"-").replace(/^-+|-+$/gu,"");
  for(let unitIndex=1;unitIndex<=count;unitIndex++){
   const text=("বাংলা😀বাক্য—").repeat(28);
   const pages=[{
    page_index:unitIndex,printed_page:unitIndex,char_start:0,
    char_end:Array.from(text).length,
    conf_mean:work.title==="Gora"&&unitIndex===2?65:85,
    low_conf_word_frac:0
   }];
   rows.push({
    id:"rabi-chaya/"+workId+"/"+String(unitIndex),
    text,work_en:work.title,work_id:workId,unit_type:work.unitType,
    unit_index:unitIndex,first_published:work.year,
    ia_identifier:iaIdentifier,
    source_url:"https://archive.org/details/"+iaIdentifier,
    source_pdf:".rawdata/Tagore/"+sourcePdf,author_en:"Rabindranath Tagore",author_bn:"রবীন্দ্রনাথ ঠাকুর",
    conf_mean:work.title==="Gora"&&unitIndex===1?60:85,
    conf_p10:75,low_conf_word_frac:0,pages
   });
  }
 }
 assert.equal(works.length,46);
 assert.equal(rows.length,348);
 return rows;
}

test("Hindi acquisition provenance does not read an undeclared secondary-author page",async()=>{
 const source=await readFile(new URL("../scripts/acquire-train-approved-literature-runtime30.mjs",import.meta.url),"utf8");
 const start=source.indexOf("async function acquireHindi(");
 const end=source.indexOf("async function acquireUrdu(",start);
 assert.ok(start>=0&&end>start,"Hindi acquisition function boundaries must remain explicit");
 const hindiFunction=source.slice(start,end);
 assert.equal(hindiFunction.includes("secondaryAuthorPage"),false,
  "Hindi acquisition must never reference an unfetched secondary-author page");
  "Hindi scan allowlist has no secondary-author proof URL; provenance must not reference an unfetched page");
});

test("Hindi scan rights require the exact Commons public-domain mark, author identity, Section 22 term and PDF pins",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-hi-hindi-sahitya-ka-itihas-1929");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights=[
  "File: Hindi Sahitya ka Itihas by Acharya Ramchandra Shukla.pdf",
  "Author: Acharya Ramchandra Shukla",
  "Hindi Sahitya Ka Itihas",
  "Original publication 1929",
  "Public domain in India",
  "35,678,790 byte",
  "3bb26fb4780ab64086628310fb942f961b81f41a",
  "808 pages"
 ].join(" ");
 const author="रामचंद्र शुक्ल (1884–1941) हिंदी साहित्य के इतिहासकार। हिंदी साहित्य का इतिहास — १९२९।";
 const law="SECTION 22. TERM OF COPYRIGHT IN PUBLISHED LITERARY, DRAMATIC, MUSICAL AND ARTISTIC WORKS. Published within the lifetime of the author until sixty years from the beginning of the calendar year next following the year in which the author dies.";
 const proof=verifyRuntime30HindiRightsEvidence(source,rights,author,law);
 assert.equal(proof.jurisdiction,"India");
 assert.equal(proof.publicDomainFrom,"2002-01-01");
 assert.equal(proof.rightsBasis,"india-copyright-act-1957-section-22-life-plus-60");
 assert.throws(()=>verifyRuntime30HindiRightsEvidence({...source,authorDeathYear:1942},rights,author,law),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>verifyRuntime30HindiRightsEvidence(source,rights.replace("3bb26fb4780ab64086628310fb942f961b81f41a","0".repeat(40)),author,law),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30HindiRightsEvidence(source,rights,author.replace("१९२९","१९८९"),law),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30HindiRightsEvidence(source,rights,author,"Section 22 says copyright lasts indefinitely."),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("Godan verifies exact Commons identity, Premchand dates, India Section 22 and Brazilian Article 41",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-hi-godan-1936");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights=[
  "File: गोदान.pdf","Godan","Premchand","Hindi","1936","31,881,528",
  "f63fd462aff4438095aaa799be059ef9b1893fdd","361 pages",
  "Public domain in India","Public domain in its country of origin",
  "author's life plus 70 years or fewer","free of known restrictions under copyright law",
  "Creative Commons Public Domain Mark 1.0"
 ].join(" ");
 const author="Premchand (Munshi Premchand; Dhanpat Rai Srivastava), प्रेमचन्द. Born 31 July 1880; died 8 October 1936. Notable work Godaan.";
 const indiaLaw="SECTION 22. TERM OF COPYRIGHT IN PUBLISHED LITERARY, DRAMATIC, MUSICAL AND ARTISTIC WORKS. Published within the lifetime of the author until sixty years from the beginning of the calendar year next following the year in which the author dies.";
 const india=verifyRuntime30HindiRightsEvidence(source,rights,author,indiaLaw);
 assert.equal(india.jurisdiction,"India");
 assert.equal(india.publicDomainFrom,"1997-01-01");
 assert.equal(india.sharedPublicDomainFrom,"2007-01-01");
 assert.throws(()=>verifyRuntime30HindiRightsEvidence(source,rights,author.replace("died 8 October 1936","died 8 October 1937"),indiaLaw),{code:"SOURCE_LICENSE_UNVERIFIED"});
 const brazilLaw=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento, obedecida a ordem sucessória da lei civil.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join(" ");
 const brazil=validateRuntime30BrazilianGutenbergRights(source,brazilLaw);
 assert.equal(brazil.article,41);
 assert.equal(brazil.latestAuthorDeathYear,1936);
 assert.equal(brazil.publicDomainFrom,"2007-01-01");
 assert.throws(()=>validateRuntime30BrazilianGutenbergRights({
  ...source,additionalRightsEvidence:{...source.additionalRightsEvidence,publicDomainFrom:"2006-01-01"}
 },brazilLaw),{code:"SOURCE_NOT_ALLOWLISTED"});
});

test("Hindi PDF acquisition requires the exact pinned SHA-1 and byte count",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-hi-hindi-sahitya-ka-itihas-1929");
 assert.ok(source);
 const bytes=new TextEncoder().encode("%PDF-1.7 fixture");
 const digest=createHash("sha1").update(bytes).digest("hex");
 assert.equal(verifyRuntime30HindiPdfPins({...source,expectedFileBytes:bytes.length,expectedFileSha1:digest},bytes),true);
 assert.throws(()=>verifyRuntime30HindiPdfPins({...source,expectedFileBytes:bytes.length+1,expectedFileSha1:digest},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
 assert.throws(()=>verifyRuntime30HindiPdfPins({...source,expectedFileBytes:bytes.length,expectedFileSha1:"0".repeat(40)},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
});

test("Godan PDF acquisition requires its exact pinned SHA-1 and byte count",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-hi-godan-1936");
 assert.ok(source);
 const bytes=new TextEncoder().encode("%PDF-1.7 Godan fixture");
 const digest=createHash("sha1").update(bytes).digest("hex");
 assert.equal(verifyRuntime30HindiPdfPins({...source,expectedFileBytes:bytes.length,expectedFileSha1:digest},bytes),true);
 assert.throws(()=>verifyRuntime30HindiPdfPins({...source,expectedFileBytes:bytes.length+1,expectedFileSha1:digest},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
 assert.throws(()=>verifyRuntime30HindiPdfPins({...source,expectedFileBytes:bytes.length,expectedFileSha1:"0".repeat(40)},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
});

test("quarantines Hindi, Urdu and Vietnamese Commons scan OCR failures without aborting independent sources",async()=>{
 const sources=[
  {sourceId:"hindi-scan-slow",languageBase:"hi",sourceType:"commons-hindi-public-domain-scan"},
  {sourceId:"urdu-scan-slow",languageBase:"ur",sourceType:"commons-urdu-public-domain-scan"},
  {sourceId:"vietnamese-scan-slow",languageBase:"vi",sourceType:"commons-vietnamese-public-domain-scan"},
  {sourceId:"tamil-scan-slow",languageBase:"ta",sourceType:"commons-tamil-public-domain-scan"},
  {sourceId:"arabic-scan-slow",languageBase:"ar",sourceType:"commons-arabic-public-domain-scan"},
  {sourceId:"thai-scan-slow",languageBase:"th",sourceType:"commons-thai-public-domain-scan"},
  {sourceId:"en-text",languageBase:"en",sourceType:"cc0-repository-file"},
  {sourceId:"hindi-cv",languageBase:"hi",sourceType:"common-voice-sentence-collector"}
 ];
 const result=await mapSourcesWithConcurrency(sources,3,async source=>{
  if(source.sourceId==="hindi-scan-slow"||source.sourceId==="urdu-scan-slow"||source.sourceId==="vietnamese-scan-slow"||source.sourceId==="tamil-scan-slow"||source.sourceId==="arabic-scan-slow"||source.sourceId==="thai-scan-slow")throw Object.assign(new Error("Tesseract OCR timeout"),{code:"SOURCE_OCR_TIMEOUT"});
  return source.sourceId;
 },undefined,{maxSourceRetries:0,retryDelayMs:0});
 assert.deepEqual(result.results,[undefined,undefined,undefined,undefined,undefined,undefined,"en-text","hindi-cv"]);
 assert.deepEqual(result.failures,[{sourceId:"hindi-scan-slow",languageBase:"hi",errorCode:"SOURCE_OCR_TIMEOUT"},{sourceId:"urdu-scan-slow",languageBase:"ur",errorCode:"SOURCE_OCR_TIMEOUT"},{sourceId:"vietnamese-scan-slow",languageBase:"vi",errorCode:"SOURCE_OCR_TIMEOUT"},{sourceId:"tamil-scan-slow",languageBase:"ta",errorCode:"SOURCE_OCR_TIMEOUT"},{sourceId:"arabic-scan-slow",languageBase:"ar",errorCode:"SOURCE_OCR_TIMEOUT"},{sourceId:"thai-scan-slow",languageBase:"th",errorCode:"SOURCE_OCR_TIMEOUT"}]);
});

test("Vietnamese scan rights require the exact Commons identity, author death evidence and Article 27 life-plus-50 term",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-vi-co-nhan-dam-luan-1929");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights="File:Conhandamluan.pdf Cổ nhân đàm luận by Trần Trung Viên December 1929 National Library of Vietnam Public domain in Vietnam 2,868,273 byte b386e774482367f569540b43fc142a1f63d514a4 71 pages";
 const author="Trần Trung Viên (?–1946), Cổ nhân đàm luận (1929).";
 const law="Article 27. Term of copyright protection. A work not specified at Point a of this Clause shall be protected for the whole life of the author and for fifty years after his/her death. The term of protection shall expire at 24:00 hrs of December 31 of the year of expiration of copyright protection term.";
 const proof=verifyRuntime30VietnameseRightsEvidence(source,rights,author,law,{currentYear:2026});
 assert.equal(proof.jurisdiction,"Vietnam");
 assert.equal(proof.publicDomainFrom,"1997-01-01");
 assert.equal(proof.rightsBasis,"vietnam-law-2005-article-27-amended-2009-life-plus-50");
 assert.throws(()=>verifyRuntime30VietnameseRightsEvidence({...source,authorDeathYear:1947},rights,author,law,{currentYear:2026}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>verifyRuntime30VietnameseRightsEvidence(source,rights,author.replace("1946","1950"),law,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30VietnameseRightsEvidence(source,rights,author,law.replace("fifty years","seventy years"),{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("Vietnamese PDF acquisition requires the exact pinned SHA-1 and byte count",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-vi-co-nhan-dam-luan-1929");
 assert.ok(source);
 const bytes=new TextEncoder().encode("%PDF-1.7 Vietnamese fixture");
 const digest=createHash("sha1").update(bytes).digest("hex");
 assert.equal(verifyRuntime30VietnamesePdfPins({...source,expectedFileBytes:bytes.length,expectedFileSha1:digest},bytes),true);
 assert.throws(()=>verifyRuntime30VietnamesePdfPins({...source,expectedFileBytes:bytes.length+1,expectedFileSha1:digest},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
 assert.throws(()=>verifyRuntime30VietnamesePdfPins({...source,expectedFileBytes:bytes.length,expectedFileSha1:"0".repeat(40)},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
});
test("Tamil posthumous scan rights require Commons identity, author death, India Section 24 and Brazil Article 41",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ta-panchathanthiram-1898");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights="File:பஞ்சதந்திரம்.pdf Thandavaraya Mudaliar பஞ்சதந்திரம் 1858 1898 Tamil Public Instruction Press Chennai dc.rights Out_of_copyright 6,469,148 byte 25153a9baf850a54ccb343474bd8130c5ef69ff3 124 pages Public domain Public Domain Mark 1.0";
 const author="Thandavaraya Mudaliar (–1850), Tamil scholar. Reference URL https://archive.org/details/in.ernet.dli.2015.293207/page/n7/mode/2up";
 const india="SECTION 24. TERM OF COPYRIGHT IN POSTHUMOUS WORKS. Where a work has not been published before the death of the author, copyright shall subsist until sixty years from the beginning of the calendar year next following the year in which the work is first published."; 
 const brazil="Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subsequente ao de seu falecimento. Parágrafo único. Aplica-se às obras póstumas o prazo de proteção a que alude o caput deste artigo.";
 const proof=verifyRuntime30TamilRightsEvidence(source,rights,author,india,brazil,{currentYear:2026});
 assert.equal(proof.jurisdiction,"India and Brazil");
 assert.equal(proof.indiaPublicDomainFrom,"1919-01-01");
 assert.equal(proof.brazilPublicDomainFrom,"1921-01-01");
 assert.equal(proof.publicDomainFrom,"1921-01-01");
 assert.throws(()=>verifyRuntime30TamilRightsEvidence({...source,authorDeathYear:1851},rights,author,india,brazil,{currentYear:2026}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>verifyRuntime30TamilRightsEvidence(source,rights.replace("25153a9baf850a54ccb343474bd8130c5ef69ff3","0".repeat(40)),author,india,brazil,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30TamilRightsEvidence(source,rights,author,india.replace("SECTION 24","SECTION 22"),brazil,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30TamilRightsEvidence(source,rights,author,india,brazil.replace("obras póstumas","obras gerais"),{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("Tamil PDF acquisition requires the exact pinned SHA-1 and byte count",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ta-panchathanthiram-1898");
 assert.ok(source);
 const bytes=new TextEncoder().encode("%PDF-1.2 Tamil fixture");
 const digest=createHash("sha1").update(bytes).digest("hex");
 assert.equal(verifyRuntime30TamilPdfPins({...source,expectedFileBytes:bytes.length,expectedFileSha1:digest},bytes),true);
 assert.throws(()=>verifyRuntime30TamilPdfPins({...source,expectedFileBytes:bytes.length+1,expectedFileSha1:digest},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
 assert.throws(()=>verifyRuntime30TamilPdfPins({...source,expectedFileBytes:bytes.length,expectedFileSha1:"0".repeat(40)},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
});
test("Thenmozhi Varalaru Tamil DjVu scan requires exact Sri Lankan and Brazilian posthumous-work rights evidence",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ta-thenmozhi-varalaru-1920");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights="File:தென்மொழி வரலாறு.djvu தென்மொழி வரலாறு ஆ. முத்துத்தம்பிப்பிள்ளை A. Muthuthambi Pillai 1920 43,518,910 byte 305929ccc99e49586a9fe07900de3ed0682ffb1c 202 pages public domain life plus 70 years Public Domain Mark 1.0";
 const author="A. Muthuthambi Pillai (April 18, 1858 - November 2, 1917) Sri Lankan Tamil scholar. Books: Thenmozhi Varalaru (1920).";
 const sriLankaLaw="Section 13. Duration of copyright. Section 13(1): economic and moral rights shall be protected during the life time of the author and for a further period of seventy years from the date of his death. Section 13(6): every period shall run to the end of the calendar year.";
 const brazilLaw="Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1 de janeiro do ano subsequente ao de seu falecimento. Aplica-se às obras póstumas o prazo de proteção.";
 const proof=verifyRuntime30TamilRightsEvidence(source,rights,author,sriLankaLaw,brazilLaw,{currentYear:2026});
 assert.equal(proof.jurisdiction,"Sri Lanka and Brazil");
 assert.equal(proof.publicDomainFrom,"1988-01-01");
 assert.equal(proof.verifiedSha1,"305929ccc99e49586a9fe07900de3ed0682ffb1c");
 assert.throws(()=>verifyRuntime30TamilRightsEvidence(source,rights.replace("305929ccc99e49586a9fe07900de3ed0682ffb1c","0".repeat(40)),author,sriLankaLaw,brazilLaw,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30TamilRightsEvidence(source,rights,author,sriLankaLaw.replace("seventy years","seventy-five years"),brazilLaw,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30TamilRightsEvidence(source,rights,author,sriLankaLaw,brazilLaw.replace("obras póstumas","obras gerais"),{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("Tamil scan format, DjVu signature, exact SHA-1 and byte count are checked independently",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ta-thenmozhi-varalaru-1920");
 assert.ok(source);
 assert.equal(source.scanFormat,"djvu");
 const bytes=new Uint8Array([
  0x41,0x54,0x26,0x54,0x46,0x4f,0x52,0x4d,
  0x00,0x00,0x00,0x04,0x44,0x4a,0x56,0x4d
 ]);
 const digest=createHash("sha1").update(bytes).digest("hex");
 assert.equal(verifyRuntime30TamilDjvuHeader(bytes),true);
 assert.equal(verifyRuntime30TamilScanPins({...source,expectedFileBytes:bytes.length,expectedFileSha1:digest},bytes),true);
 const misplacedTag=new Uint8Array([..."AT&TFORMDJVM0000"].map(c=>c.charCodeAt(0)));
 assert.throws(()=>verifyRuntime30TamilDjvuHeader(misplacedTag),{code:"SOURCE_SCAN_INVALID"});
 assert.throws(()=>verifyRuntime30TamilDjvuHeader(new TextEncoder().encode("%PDF-1.4")),{code:"SOURCE_SCAN_INVALID"});
 assert.throws(()=>verifyRuntime30TamilScanPins({...source,expectedFileBytes:bytes.length+1,expectedFileSha1:digest},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
 assert.throws(()=>verifyRuntime30TamilScanPins({...source,expectedFileBytes:bytes.length,expectedFileSha1:"0".repeat(40)},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
});
test("Spanish Arabic edition uses reachable exact Wikidata authority pages for both editor lifespans",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ar-bughyat-al-multamis-1884");
 assert.ok(source);
 assert.deepEqual(source.additionalAuthorProofs,[
  {author:"Codera Zaidin, Francisco",birthYear:1836,deathYear:1917,role:"editor",proofUrl:"https://www.wikidata.org/wiki/Q5865460"},
  {author:"Ribera, Julián",birthYear:1858,deathYear:1934,role:"editor",proofUrl:"https://www.wikidata.org/wiki/Q3780375"}
 ]);
 assert.equal(authorIdentityMatches("Francisco Codera Zaidin (1836-1917), Spanish arabist and professor.",source.additionalAuthorProofs[0].author),true);
 assert.equal(authorIdentityMatches("Julián León Ribera Tarragó (1858-1934), Spanish orientalist.",source.additionalAuthorProofs[1].author),true);
 assert.ok(source.additionalAuthorProofs.every(item=>new URL(item.proofUrl).hostname==="www.wikidata.org"));
});

test("Arabic scan rights require the exact Commons edition, author dates and Lebanon Article 49 life-plus-50 term",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ar-qatf-alzuhur-1885");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights="File:Qaṭf al-zuhūr fī tārīkh al-duhūr (1885).pdf Arabic: قطف الزهور في تاريخ الدهور Yuḥannā Abkāriyūs (1832–1889) Beirut 1885 20.03 MB 728 pages Public domain in its country of origin Public Domain Mark 1.0 free of known restrictions under copyright law.";
 const author="Yuḥannā Abkāriyūs (Q117478870), 1832–1889. يوحنا بن يعقوب أَبْكَارُيُوس الأرمني (Arabic). native language Arabic. notable work: Qaṭf al-zuhūr fī tārīkh al-duhūr.";
 const law="Law No. 75 of April 3, 1999. Chapter VIII Terms of Protection. 49. The term of protection granted under this Law to the economic rights of the author, shall be the life of the author and 50 years after his death, to be computed from the end of the year in which death has occurred.";
 const proof=verifyRuntime30ArabicRightsEvidence(source,rights,author,law,{currentYear:2026});
 assert.equal(proof.jurisdiction,"Lebanon");
 assert.equal(proof.publicDomainFrom,"1940-01-01");
 assert.equal(proof.rightsBasis,"lebanon-law-75-1999-article-49-life-plus-50");
 assert.throws(()=>verifyRuntime30ArabicRightsEvidence(source,rights,author.replace("1889","1895"),law,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30ArabicRightsEvidence(source,rights,author.replace(source.authorNative,"nombre ausente"),law,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30ArabicRightsEvidence(source,rights,author.replace("Qaṭf al-zuhūr fī tārīkh al-duhūr","otra obra"),law,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30ArabicRightsEvidence(source,rights.replace("Public Domain Mark 1.0","license unknown"),author,law,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30ArabicRightsEvidence(source,rights,author,law.replace("50 years","70 years"),{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
});
test("Arabic PDF validation enforces the PDF header and the pinned 25 MiB download ceiling",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ar-qatf-alzuhur-1885");
 assert.ok(source);
 const bytes=new Uint8Array(1024);
 bytes.set(new TextEncoder().encode("%PDF-1.6"));
 assert.equal(verifyRuntime30ArabicPdfHeader(source,bytes),true);
 assert.throws(()=>verifyRuntime30ArabicPdfHeader({...source,maxBytes:512},bytes),{code:"SOURCE_SCAN_INVALID"});
 const invalid=new Uint8Array(1024);
 invalid.set(new TextEncoder().encode("NOTPDF"));
 assert.throws(()=>verifyRuntime30ArabicPdfHeader(source,invalid),{code:"SOURCE_SCAN_INVALID"});
});
test("Thai scan rights require exact Commons metadata, author dates and current Sections 19/25",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-th-private-international-law-1936");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights="File:คดีบุค - สิทธิ ฮุนตระกูล - ๒๔๗๙.pdf English: Private International Law ไทย: กฎหมายระหว่างประเทศแผนกคดีบุคคล Author Luang Sitsayamkan (Sit Huntrakun) (1901–1963) 11 October 1901 11 January 1963 สิทธิสยามการ (สิทธิ ฮุนตระกูล), หลวง Publisher Thammasat University Printer Akson Nit Printing House Language Thai Publication date 1936 Place of publication Bangkok 9.61 MB 193 pages. The copyright over this work has expired because the work was created in Thailand by a Thai author who has died for more than 50 years, according to section 19 of Thailand's Copyright Act, 2537 BE (1994 CE). Public domain in Thailand.";
 const author="Luang Sitsayamkan (Sit Huntrakun), Thai nobleman. Date of birth: 11 October 1901. Date of death: 11 January 1963.";
 const law="COPYRIGHT ACT B.E. 2537 (1994). AMENDED BY THE COPYRIGHT ACT (NO.2) B.E. 2558 (2015), THE COPYRIGHT ACT (NO.3) B.E. 2558 (2015), THE COPYRIGHT ACT (NO.4) B.E. 2561 (2018), AND THE COPYRIGHT ACT (NO.5) B.E. 2565 (2022). SECTION 19. Subject to section 21 and section 22, copyright by virtue of this Act endures for the life of the author and fifty years after the death of the author. SECTION 25. When the term of copyright protection expires during a year and the expiry date is not the last calendar day of the year or the exact date of expiration is not known, copyright endures until the last day of that calendar year. This is an unofficial translation with no legal force; refer to the official Act in Thai as published in the Government Gazette.";
 const proof=verifyRuntime30ThaiRightsEvidence(source,rights,author,law,{currentYear:2026});
 assert.equal(proof.jurisdiction,"Thailand");
 assert.equal(proof.authorDeathDate,"1963-01-11");
 assert.equal(proof.termExpiryDate,"2013-12-31");
 assert.equal(proof.publicDomainFrom,"2014-01-01");
 assert.equal(proof.rightsBasis,"thailand-copyright-act-2537-sections-19-and-25-life-plus-50");
 assert.throws(()=>verifyRuntime30ThaiRightsEvidence({...source,authorDeathYear:1964},rights,author,law,{currentYear:2026}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>verifyRuntime30ThaiRightsEvidence(source,rights.replace("193 pages","192 pages"),author,law,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30ThaiRightsEvidence(source,rights,author,law.replace("SECTION 19","SECTION 18"),{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30ThaiRightsEvidence(source,rights,author,law.replace("SECTION 25","SECTION 24"),{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30ThaiRightsEvidence(source,rights,author,law.replace("fifty years","seventy years"),{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
});
test("Ukrainian Stefanyk rights require the exact Commons work, edition identity and Ukrainian/Brazilian life-plus-70 terms",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-uk-zlodii-klenovi-lystky-1928");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights="File: Стефаник В. Злодій. Кленові листки (1928).pdf Vasyl Stefanyk Kharkiv 1928 30 pages. The author died in 1936, so this work is in the public domain in countries where the copyright term is the author's life plus 80 years or fewer. Published before January 1, 1931. Public Domain Mark 1.0.";
 const author="Stefanyk, Vasyl (Стефаник, Василь), born 14 May 1871, died 7 December 1936.";
 const edition="Василь Стефаник Злодій. Кленові листки Харків Український Робітник 1928. Усі сторінки індексу перевірені. Повністю включено.";
 const ukrainianLaw="Стаття 31. Строк чинності майнових прав інтелектуальної власності на твір становить 70 років, що обчислюються з 1 січня року, наступного за роком смерті автора.";
 const brazilianLaw="Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subsequente ao de seu falecimento.";
 const proof=verifyRuntime30UkrainianRightsEvidence(source,rights,author,edition,ukrainianLaw,brazilianLaw,{currentYear:2026});
 assert.equal(proof.jurisdiction,"Ukraine and Brazil");
 assert.equal(proof.termExpiryDate,"2006-12-31");
 assert.equal(proof.publicDomainFrom,"2007-01-01");
 assert.equal(proof.ocrPageRange.from,4);
 assert.equal(proof.ocrPageRange.to,28);
 assert.throws(()=>verifyRuntime30UkrainianRightsEvidence(source,rights,author,edition,ukrainianLaw.replace("70 років","50 років"),brazilianLaw,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30UkrainianRightsEvidence(source,rights,author.replace("1936","1937"),edition,ukrainianLaw,brazilianLaw,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30UkrainianRightsEvidence({...source,authorDeathYear:1937},rights,author,edition,ukrainianLaw,brazilianLaw,{currentYear:2026}),{code:"SOURCE_NOT_ALLOWLISTED"});
});

test("Ukrainian Commons PDF validator enforces the signature and 10 MiB size ceiling",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-uk-zlodii-klenovi-lystky-1928");
 assert.ok(source);
 const bytes=new Uint8Array(2048);
 bytes.set(new TextEncoder().encode("%PDF-1.7"));
 assert.equal(verifyRuntime30UkrainianPdfHeader(source,bytes),true);
 assert.throws(()=>verifyRuntime30UkrainianPdfHeader({...source,maxBytes:1024},bytes),{code:"SOURCE_SCAN_INVALID"});
 const invalid=new Uint8Array(2048);
 invalid.set(new TextEncoder().encode("NOTPDF"));
 assert.throws(()=>verifyRuntime30UkrainianPdfHeader(source,invalid),{code:"SOURCE_SCAN_INVALID"});
});

test("Thai PDF validation enforces the PDF header and 12 MiB size ceiling",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-th-private-international-law-1936");
 assert.ok(source);
 const bytes=new Uint8Array(1024);
 bytes.set(new TextEncoder().encode("%PDF-1.4"));
 assert.equal(verifyRuntime30ThaiPdfHeader(source,bytes),true);
 assert.throws(()=>verifyRuntime30ThaiPdfHeader({...source,maxBytes:512},bytes),{code:"SOURCE_SCAN_INVALID"});
 const invalid=new Uint8Array(1024);
 invalid.set(new TextEncoder().encode("NOTPDF"));
 assert.throws(()=>verifyRuntime30ThaiPdfHeader(source,invalid),{code:"SOURCE_SCAN_INVALID"});
});

test("Korean KCC expired-work rights require exact work/author records and Korean/Brazilian statutory terms",()=>{
 const source=registry.sources.find(item=>item.sourceId==="kcc-ko-un-su-joeun-nal-1924");
 const metadata="한국저작권위원회 record 9002094 운수 좋은 날 1924.6 만료 저작물";
 const author="저작자 상세정보 현진건 1900년 8월 9일 출생 1943년 4월 25일 사망";
 const lti="Hyun Jin-geon (1900 – 1943) Birth 1900 Death 1943";
 const koreanLaw="Copyright Act Article 39: during the lifetime of an author and for 70 years after the death of the author. Article 44: the term shall commence from the next year of the death of the author.";
 const brazilLaw="Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.";
 const proof=verifyRuntime30KoreanRightsEvidence(source,metadata,author,lti,koreanLaw,brazilLaw,{currentYear:2026});
 assert.equal(proof.jurisdiction,"South Korea and Brazil");
 assert.equal(proof.termExpiryDate,"2013-12-31");
 assert.equal(proof.publicDomainFrom,"2014-01-01");
 assert.throws(()=>verifyRuntime30KoreanRightsEvidence(source,metadata,author,lti,koreanLaw.replace("Article 39","Article 38"),brazilLaw,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30KoreanRightsEvidence(source,metadata,author,lti,koreanLaw,brazilLaw.replace("Art. 41","Art. 40"),{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30KoreanRightsEvidence(source,metadata.replace("만료 저작물","일반 저작물"),author,lti,koreanLaw,brazilLaw,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("Korean KCC plaintext validator pins SHA-256, UTF-8, title, author, size and Hangul/Hanja counts",()=>{
 const source=registry.sources.find(item=>item.sourceId==="kcc-ko-un-su-joeun-nal-1924");
 const prefix=source.title+" "+source.author+" ";
 const sample=prefix+"가".repeat(source.expectedCodePoints-Array.from(prefix).length);
 const bytes=new TextEncoder().encode(sample);
 const hangul=Array.from(sample).filter(character=>/[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/u.test(character)).length;
 const fixture={...source,expectedFileBytes:bytes.length,expectedFileSha256:createHash("sha256").update(bytes).digest("hex"),
  expectedHangulCodePoints:hangul,expectedHanjaCodePoints:0};
 const verified=verifyRuntime30KoreanPlaintext(fixture,bytes);
 assert.equal(verified.codePoints,source.expectedCodePoints);
 assert.equal(verified.hangulCodePoints,hangul);
 assert.equal(verified.hanjaCodePoints,0);
 assert.equal(verified.textSha256,createHash("sha256").update(new TextEncoder().encode(sample)).digest("hex"));
 assert.throws(()=>verifyRuntime30KoreanPlaintext({...fixture,expectedFileSha256:"0".repeat(64)},bytes),{code:"SOURCE_HASH_MISMATCH"});
 assert.throws(()=>verifyRuntime30KoreanPlaintext({...fixture,expectedFileBytes:bytes.length+1},bytes),{code:"SOURCE_SIZE_INVALID"});
 const invalid=new Uint8Array([0xff,0xfe,0xfd]);
 assert.throws(()=>verifyRuntime30KoreanPlaintext({...fixture,expectedFileBytes:invalid.length,
  expectedFileSha256:createHash("sha256").update(invalid).digest("hex")},invalid),{code:"SOURCE_ENCODING_INVALID"});
});

test("Korean KCC safe downloader checks exact Content-Disposition before reading attachment bytes",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="kcc-ko-un-su-joeun-nal-1924");
 const bytes=new TextEncoder().encode("preflight-only test bytes");
 const body=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 const mojibake='attachment; filename="íì§ê±´-ì´ì_ì¢ì_ë +B3356-ê°ë²½.txt"';
 let readBody=false,validated=0;
 const result=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,{
  maxAttempts:1,
  fetchImpl:async url=>({ok:true,status:200,url,headers:{get:name=>name==="content-disposition"?mojibake:null},
   arrayBuffer:async()=>{readBody=true;return body;}}),
  validateResponse:({headers,status})=>{
   validated++;
   assert.equal(status,200);
   assert.equal(resolveRuntime30ContentDispositionFilename(headers.get("content-disposition")),source.expectedFileName);
   return true;
  }
 });
 assert.equal(validated,1);
 assert.equal(readBody,true);
 assert.deepEqual([...result],[...bytes]);
 let rejectedRead=false;
 await assert.rejects(()=>getBytes(source.sourceUrl,source.sourceId,source.maxBytes,{
  maxAttempts:1,
  fetchImpl:async url=>({ok:true,status:200,url,headers:{get:name=>name==="content-disposition"?"attachment; filename=wrong.txt":null},
   arrayBuffer:async()=>{rejectedRead=true;return body;}}),
  validateResponse:({headers})=>{
   const filename=resolveRuntime30ContentDispositionFilename(headers.get("content-disposition"));
   if(filename!==source.expectedFileName)throw Object.assign(new Error("wrong attachment"),{code:"SOURCE_ATTACHMENT_IDENTITY_MISMATCH"});
   return true;
  }
 }),{code:"SOURCE_ATTACHMENT_IDENTITY_MISMATCH"});
 assert.equal(rejectedRead,false);
 let unapprovedBodyRead=false;
 await assert.rejects(()=>getBytes("https://example.invalid/unapproved.txt","unapproved-host",source.maxBytes,{
  maxAttempts:1,
  fetchImpl:async url=>({ok:true,status:200,url,headers:{get:()=>null},
   arrayBuffer:async()=>{unapprovedBodyRead=true;return body;}})
 }),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 assert.equal(unapprovedBodyRead,false);
});

test("Korean KCC, LTI and statutory proof endpoints pass only through their pinned HTTPS hosts",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="kcc-ko-un-su-joeun-nal-1924");
 const urls=[source.sourceUrl,source.rightsProofUrl,source.authorProofUrl,
  source.secondaryAuthorProofUrl,source.lawProofUrl,source.brazilLawProofUrl];
 const bytes=new TextEncoder().encode("metadata transport fixture");
 const expected=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 for(const url of urls){
  assert.equal(new URL(url).protocol,"https:");
  let bodyRead=false;
  const result=await getBytes(url,"korean-official-proof-host-test",1024,{
   maxAttempts:1,
   fetchImpl:async requestedUrl=>({
    ok:true,status:200,url:requestedUrl,headers:{get:()=>null},
    arrayBuffer:async()=>{bodyRead=true;return expected;}
   })
  });
  assert.equal(bodyRead,true,new URL(url).hostname);
  assert.deepEqual([...result],[...bytes],new URL(url).hostname);
 }
});

test("hyparquet receives a standalone ArrayBuffer containing only the requested Uint8Array view",()=>{
 const backing=new Uint8Array([99,1,2,3,88]),view=backing.subarray(1,4);
 const result=createRuntime30ParquetArrayBuffer(view);
 assert.ok(result instanceof ArrayBuffer);
 assert.equal(result.byteLength,3);
 assert.deepEqual([...new Uint8Array(result)],[1,2,3]);
 assert.throws(()=>createRuntime30ParquetArrayBuffer(new Uint8Array()),{code:"SOURCE_PARQUET_BYTES_INVALID"});
});

test("Romanian DraCor TEI parser verifies CC0/original PD and extracts only exact text body",()=>{
 const source=registry.sources.find(item=>item.sourceId==="dracor-ro-carlanii-1849");
 assert.ok(source);
 const prose=("Măi, aceasta este o propoziție românească pentru verificarea corpului textului și a dialogului. ").repeat(100);
 const xml = "<?xml version='1.0' encoding='UTF-8'?>" +
 "<TEI xmlns='http://www.tei-c.org/ns/1.0' xml:lang='ro'>" +
 "<teiHeader><fileDesc><titleStmt><title>Cârlanii</title><author><persName>Constantin Negruzzi</persName></author></titleStmt>" +
 "<publicationStmt><availability><licence target='https://creativecommons.org/publicdomain/zero/1.0/'>CC0 1.0</licence></availability></publicationStmt>" +
 "<sourceDesc><bibl type='digitalSource'><availability><licence target='https://creativecommons.org/publicdomain/zero/1.0/'>CC0 1.0</licence></availability></bibl>" +
 "<bibl type='originalSource'><availability><licence target='https://creativecommons.org/share-your-work/public-domain/'>public domain</licence></availability></bibl>" +
 "<listEvent><event type='print' when='1849'><desc>1849</desc></event></listEvent></sourceDesc></fileDesc>" +
 "<profileDesc><textClass><term>not body text</term></textClass></profileDesc></teiHeader>" +
 "<text><front><head>Front matter must not enter the training sample</head></front><body><div type='act'><head>ACTUL I</head><sp><speaker>MIRON</speaker><p>" +
 prose + "</p></sp></div></body></text></TEI>";
 const license="Creative Commons Legal Code\n\nCC0 1.0 Universal\n\nStatement of Purpose";
 const parsed=parseRuntime30DracorTeiDocument(source,xml,license);
 assert.equal(parsed.title,"Cârlanii");
 assert.equal(parsed.author,"Constantin Negruzzi");
 assert.equal(parsed.publicationYear,1849);
 assert.ok(parsed.codePoints>4000);
 assert.match(parsed.text,/propoziție românească/u);
 assert.doesNotMatch(parsed.text,/Front matter must not enter/u);
 assert.doesNotMatch(parsed.text,/not body text/u);
 assert.doesNotMatch(parsed.text, /<(?:TEI|body|p)>/u);
 assert.throws(()=>parseRuntime30DracorTeiDocument(source,xml.replace("when='1849'","when='1949'"),license),{code:"SOURCE_PUBLICATION_YEAR_MISMATCH"});
 assert.throws(()=>parseRuntime30DracorTeiDocument(source,xml.replace("CC0 1.0","CC-BY-4.0"),license),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>parseRuntime30DracorTeiDocument(source,xml,"CC0 1.0 Universal Public Domain Dedication"),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>parseRuntime30DracorTeiDocument(source,xml,"all rights reserved"),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("pinned Romanian DraCor acquisition rejects altered bytes before parsing",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="dracor-ro-carlanii-1849");
 assert.ok(source);
 await assert.rejects(()=>fetchRuntime30PinnedDracorFile(source,{
  fetchImpl:async url=>({ok:true,status:200,url,headers:{get:()=> "4"},arrayBuffer:async()=>new Uint8Array([1,2,3,4]).buffer}),
  maxAttempts:1
 }),{code:"SOURCE_HASH_MISMATCH"});
});

test("RabiChaya rights proof requires the pinned card, CC0 collection, Tagore life dates and exact work date",()=>{
 const source=registry.sources.find(item=>item.sourceId==="rabi-chaya-bn-gora");
 assert.ok(source);
 const readme=[
  "RabiChaya — Rabindranath Tagore Bengali Prose Corpus",
  "license: cc0-1.0",
  "Rabindranath Tagore (1861-1941)",
  "The author died in 1941",
  "Every Galpaguchchha story and the remaining eight novels are pre-1929 and unaffected.",
  "| Gora | 1910 |"
 ].join("\n");
 const result=verifyRuntime30RabiChayaRightsProof({
  text:readme,sourceUrl:source.licenseProofUrl,sha256:"a".repeat(64)
 },source);
 assert.equal(result.collectionLicense,"CC0-1.0");
 assert.equal(result.workLicense,"Public domain in the United States");
 assert.equal(result.firstPublicationYear,1910);
 assert.throws(()=>verifyRuntime30RabiChayaRightsProof({
  text:readme,sourceUrl:"https://example.invalid/card",sha256:"a".repeat(64)
 },source),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("RabiChaya source provenance uses the raw immutable Parquet digest and only declared blob pins",()=>{
 const source=registry.sources.find(item=>item.sourceId==="rabi-chaya-bn-gora");
 const rawSha256="a".repeat(64);
 const provenance=buildRuntime30RabiChayaSourceProvenance(source,rawSha256);
 assert.equal(provenance.sourceVersion,
  "rabi-chaya:"+source.sourceCommit+":"+source.path+"#work:Gora:"+rawSha256);
 assert.equal(provenance.sourceCommit,source.sourceCommit);
 assert.equal(provenance.sourcePath,source.path);
 assert.equal(provenance.sourceBlobSha1,null);
 assert.equal(provenance.sourceBlobSha256,null,
  "expectedParquetSha256 is retained as rawSha256, not misreported as a separate Git blob pin");
 assert.throws(()=>buildRuntime30RabiChayaSourceProvenance(source,"invalid"),
  error=>error?.code==="SOURCE_PROVENANCE_INVALID");
});

test("RabiChaya isolates a pre-1929 Bengali work and filters record/page OCR quality without leaking another work",()=>{
 const source=registry.sources.find(item=>item.sourceId==="rabi-chaya-bn-gora");
 const rows=createRabiChayaRowsFixture();
 const storyRecord=rows.find(row=>row.unit_type==="story");
 assert.ok(storyRecord,"fixture must include a RabiChaya short-story record");
 assert.equal(storyRecord.ia_identifier,"in.ernet.dli.2015.300327");
 assert.equal(storyRecord.source_pdf,".rawdata/Tagore/Galpoguccha.pdf");
 assert.equal(storyRecord.source_url,"https://archive.org/details/in.ernet.dli.2015.300327");
 const novelRecord=rows.find(row=>row.work_en==="Gora");
 assert.equal(novelRecord.source_pdf,".rawdata/Tagore/Upanyas-Samagra.pdf");
 assert.equal(novelRecord.source_url,"https://archive.org/details/in.ernet.dli.2015.455797");
 const result=buildRuntime30RabiChayaWorkText(source,rows);
 assert.equal(result.sourceWorkId,"gora");
 assert.equal(result.sourceRecordCount,58);
 assert.equal(result.retainedRecordCount,56);
 assert.equal(result.filteredRecordCount,2);
 assert.equal(result.filteredRecordIds.length,2);
 assert.ok(result.text.includes("বাংলা"));
 assert.ok(result.text.includes("😀"));
 assert.ok(result.sampledCodePoints>4000);
 assert.equal(result.text,result.text.normalize("NFC"));
 assert.equal(result.sourceUrl,source.sourceUrl);
 assert.equal(result.license,"Public domain in the United States");
 const wrongSource={...source,workTitleEn:"Jogajog",title:"Jogajog",firstPublicationYear:1929};
 assert.throws(()=>buildRuntime30RabiChayaWorkText(wrongSource,rows),{code:"SOURCE_NOT_ALLOWLISTED"});
 const wrongProvenance=rows.map(row=>({...row}));
 wrongProvenance[0].ia_identifier="unverified-archive-item";
 assert.throws(()=>buildRuntime30RabiChayaWorkText(source,wrongProvenance),{code:"SOURCE_PROVENANCE_INVALID"});
 const wrongPdf=rows.map(row=>({...row}));
 wrongPdf[0].source_pdf=".rawdata/Tagore/Unverified.pdf";
 assert.throws(()=>buildRuntime30RabiChayaWorkText(source,wrongPdf),{code:"SOURCE_PROVENANCE_INVALID"});
});

test("MCM editorial quality review markers quarantine acquisition without revoking rights authorization",async()=>{
 assert.equal(isRuntime30McmEditorialQualityBlocked("machine-ocr-two-engine-97-percent-unproofread"),true);
 assert.equal(isRuntime30McmEditorialQualityBlocked("mixed-hanja-hangul-source-review-required"),true);
 assert.equal(isRuntime30McmEditorialQualityBlocked("manifest-length-candidate"),false,
  "a word-count candidate marker is not an editorial rejection");
 assert.equal(isRuntime30McmEditorialQualityBlocked("unspecified"),false);
 assert.equal(isRuntime30McmEditorialQualityBlocked(undefined),false);

 const heldSources=registry.sources.filter(source=>
  source.sourceRepo==="tideswellgroup/multilingual-classics-markdown"&&
  isRuntime30McmEditorialQualityBlocked(source.textQuality)
 );
 assert.deepEqual(heldSources.map(source=>source.sourceId).sort(),[
  "mcm-add-es-486a12c2",
  "mcm-add-ko-0734b2bc"
 ]);
 for(const source of heldSources){
  const item={
   path:source.path,title:source.repositoryBookTitle??source.title,
   author:source.author,locale:source.locale,
   license:"Public domain in the United States",sacred_text:false
  };
  let fetchCalls=0;
  await assert.rejects(
   ()=>acquireRuntime30McmWork(source,{manifest:{books:[item]}},{
    fetchImpl:async()=>{fetchCalls++;throw new Error("must not fetch held source");}
   }),
   error=>error?.code==="SOURCE_QUALITY_REVIEW_REQUIRED"
  );
  assert.equal(fetchCalls,0,"quality hold must apply before any external bytes are fetched");
 }
});

test("new Turkish MCM stories enforce exact normalized Unicode code-point counts",()=>{
 const cases=[
  ["mcm-tr-story-falaka-1917",11546],
  ["mcm-tr-story-diyet-1918",17609]
 ];
 for(const [sourceId,expected] of cases){
  const source=registry.sources.find(item=>item.sourceId===sourceId);
  assert.ok(source,sourceId);
  assert.equal(source.expectedSegmentCodePoints,expected);
  assert.equal(assertRuntime30McmSegmentCodePoints(source,"x".repeat(expected)),expected);
  assert.throws(
   ()=>assertRuntime30McmSegmentCodePoints(source,"x".repeat(expected-1)),
   error=>error?.code==="SOURCE_SEGMENT_LENGTH_MISMATCH"
  );
 }
 assert.throws(
  ()=>assertRuntime30McmSegmentCodePoints({},"x"),
  error=>error?.code==="SOURCE_SEGMENT_LENGTH_INVALID"
 );
});

test("pinned MCM story acquisition returns full immutable source provenance",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="mcm-tr-story-pembe-incili-kaftan-1917");
 assert.ok(source);
 const rawUrl="https://raw.githubusercontent.com/tideswellgroup/multilingual-classics-markdown/9b46e42725b2a7409d057eed93498682a3801099/"+source.path.split("/").map(encodeURIComponent).join("/");
 const markdown=[
  "---","title: Seçme Hikâyeler","author: Ömer Seyfettin","language: tr",
  "license: Public domain in the United States","---",
  "## Kaşağı","K".repeat(900),
  "## Pembe İncili Kaftan","P".repeat(1200),
  "## Başını Vermeyen Şehit","S".repeat(900)
 ].join("\n");
 const bytes=new TextEncoder().encode(markdown);
 const proof={manifest:{books:[{
  path:source.path,title:"Seçme Hikâyeler",author:"Ömer Seyfettin",
  locale:"tr",license:"Public domain in the United States",sacred_text:false
 }]}};
 const result=await acquireRuntime30McmWork(source,proof,{
  fetchImpl:async url=>{
   assert.equal(url,rawUrl);
   return {ok:true,status:200,url,headers:{get:()=>String(bytes.length)},
    arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
  },maxAttempts:1
 });
 const rawSha256=createHash("sha256").update(bytes).digest("hex");
 assert.equal(result.rawSha256,rawSha256);
 assert.equal(result.textSha256,createHash("sha256").update(result.text,"utf8").digest("hex"));
 assert.equal(result.rawBytes,bytes.length);
 assert.equal(result.sourceVersion,resolveRuntime30SourceVersion(source,rawSha256));
 assert.equal(result.sourceCommit,source.sourceCommit);
 assert.equal(result.sourcePath,source.path);
 assert.equal(result.sourceEbookId,null);
 assert.equal(result.sourceBlobSha1,null);
 assert.equal(result.sourceBlobSha256,null);
 assert.ok(Number.isFinite(Date.parse(result.acquiredAtUtc)));
 assert.equal(result.segmentTitle,source.segmentTitle);
 assert.equal(result.segmentCodePoints,null);
 assert.equal(result.text,"P".repeat(1200));
});

test("pinned MCM CC0 file uses GitHub Contents only after raw transport failure and verifies the exact Git blob",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="mcm-add-ar-fc3ab7b7");
 assert.ok(source);
 const rawUrl="https://raw.githubusercontent.com/tideswellgroup/multilingual-classics-markdown/9b46e42725b2a7409d057eed93498682a3801099/"+source.path.split("/").map(encodeURIComponent).join("/");
 const bytes=new TextEncoder().encode("---\ntitle: fixture\n---\nArabic fixture prose.");
 const blobHeader=new TextEncoder().encode("blob "+bytes.length+"\0");
 const blob=new Uint8Array(blobHeader.length+bytes.length);blob.set(blobHeader);blob.set(bytes,blobHeader.length);
 const gitSha=createHash("sha1").update(blob).digest("hex");
 const calls=[],events=[];
 const wrappedBase64=Buffer.from(bytes).toString("base64").replace(/(.{8})/gu,"$1"+String.fromCharCode(10));
 assert.ok(wrappedBase64.includes(String.fromCharCode(10)),"fallback fixture must contain real line breaks");
 const payload=JSON.stringify({type:"file",path:source.path,sha:gitSha,size:bytes.length,encoding:"base64",content:wrappedBase64,download_url:rawUrl});
 const fetchImpl=async(url)=>{
  calls.push(url);
  if(url===rawUrl)throw new Error("temporary raw host transport reset");
  assert.match(url,/^https:\/\/api\.github\.com\/repos\/tideswellgroup\/multilingual-classics-markdown\/contents\//u);
  const body=new TextEncoder().encode(payload);
  return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>body.buffer.slice(body.byteOffset,body.byteOffset+body.byteLength)};
 };
 const result=await fetchRuntime30PinnedMcmFile(source,{fetchImpl,sleepImpl:async()=>{},maxAttempts:2,onProgress:event=>events.push(event)});
 assert.deepEqual(result.bytes,bytes);
 assert.equal(result.acquisitionRoute,"mcm-pinned-github-contents-api");
 assert.equal(result.sourceUrl,rawUrl);
 assert.equal(calls.filter(url=>url===rawUrl).length,2);
 assert.equal(calls.length,3);
 assert.ok(events.some(event=>event.event==="mcm-pinned-contents-api-fallback-started"));
 assert.ok(events.some(event=>event.event==="mcm-pinned-contents-api-fallback-completed"&&event.gitBlobSha1===gitSha));
});

test("pinned MCM Contents fallback rejects a different Git blob even when the path and commit match",async()=>{
 const source=registry.sources.find(item=>item.sourceType==="cc0-repository-file");
 const rawUrl="https://raw.githubusercontent.com/tideswellgroup/multilingual-classics-markdown/9b46e42725b2a7409d057eed93498682a3801099/"+source.path.split("/").map(encodeURIComponent).join("/");
 const bytes=new TextEncoder().encode("pinned file bytes"),badSha="0".repeat(40);
 const payload=JSON.stringify({type:"file",path:source.path,sha:badSha,size:bytes.length,encoding:"base64",content:Buffer.from(bytes).toString("base64"),download_url:rawUrl});
 const fetchImpl=async(url)=>{
  if(url===rawUrl)throw new Error("temporary raw host transport reset");
  const body=new TextEncoder().encode(payload);
  return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>body.buffer.slice(body.byteOffset,body.byteOffset+body.byteLength)};
 };
 await assert.rejects(()=>fetchRuntime30PinnedMcmFile(source,{fetchImpl,sleepImpl:async()=>{},maxAttempts:1}),{code:"SOURCE_HASH_MISMATCH"});
});


test("official Indonesian BPK PDF legally verifies the Indonesian public-domain fallback after WIPO Lex HTTP 403",async()=>{
 const source=registry.sources.find(item=>item.sourceType==="commons-public-domain-scan");
 assert.ok(source);
 const calls=[],events=[];
 const pdf=new TextEncoder().encode("%PDF-1.7\nlicensed statute fixture");
 const statute=[
  "UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 28 TAHUN 2014 TENTANG HAK CIPTA",
  "PASAL 58 (1) buku, pamflet, dan semua hasil karya tulis lainnya",
  "berlaku selama hidup Pencipta dan terus berlangsung selama 70 (tujuh puluh) tahun setelah Pencipta meninggal dunia, terhitung mulai tanggal 1 Januari tahun berikutnya."
 ].join(" ");
 const result=await fetchRuntime30IndonesianLawProof(source,{
  fetchImpl:async url=>{
   calls.push(url);
   if(url===source.lawProofUrl)return {ok:false,status:403,url,headers:{get:()=>null}};
   assert.equal(url,"https://peraturan.bpk.go.id/Download/28018/UU%20Nomor%2028%20Tahun%202014.pdf");
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>pdf.buffer.slice(pdf.byteOffset,pdf.byteOffset+pdf.byteLength)};
  },
  pdfToTextImpl:async filePath=>{
  assert.match(filePath,/copyright-law\.pdf$/u);
   return {stdout:statute};
  },
  onProgress:event=>events.push(event)
 });
 assert.deepEqual(calls,[source.lawProofUrl,"https://peraturan.bpk.go.id/Download/28018/UU%20Nomor%2028%20Tahun%202014.pdf"]);
 assert.equal(result.proofProvider,"indonesia-bpk-official-pdf");
 assert.equal(result.proofFallbackReason,"SOURCE_HTTP_403");
 assert.equal(result.sourceUrl,calls[1]);
 assert.deepEqual(result.bytes,pdf);
 assert.ok(events.some(event=>event.event==="indonesian-copyright-proof-fallback-verified"&&event.article===58));
});

test("Indonesian BPK fallback rejects a PDF that does not prove the exact Article 58 term",async()=>{
 const source=registry.sources.find(item=>item.sourceType==="commons-public-domain-scan");
 const pdf=new TextEncoder().encode("%PDF-1.7\nnot the approved law");
 await assert.rejects(()=>fetchRuntime30IndonesianLawProof(source,{
  fetchImpl:async url=>{
   if(url===source.lawProofUrl)return {ok:false,status:403,url,headers:{get:()=>null}};
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>pdf.buffer.slice(pdf.byteOffset,pdf.byteOffset+pdf.byteLength)};
  },
  pdfToTextImpl:async()=>({stdout:"Undang-Undang Republik Indonesia Nomor 28 Tahun 2014. Pasal 57. Hak moral berlaku tanpa batas waktu."})
 }),{code:"SOURCE_LICENSE_UNVERIFIED"});
});


test("Indonesian WIPO Lex success requires the correct book and written-work class",async()=>{
 const source=registry.sources.find(item=>item.sourceType==="commons-public-domain-scan");
 const law="Law No. 28 of 2014 Article 58: performances are protected for 70 years after the author's death.";
 let calls=0;
 await assert.rejects(()=>fetchRuntime30IndonesianLawProof(source,{
  fetchImpl:async url=>{
   calls++;
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(law).buffer};
  }
 }),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.equal(calls,1,"a successful but insufficient primary response must not be hidden by the fallback");
});

test("Indonesian WIPO Lex success still requires Article 58 and the author-death term",async()=>{
 const source=registry.sources.find(item=>item.sourceType==="commons-public-domain-scan");
 const law="Law No. 28 of 2014 Article 58: books and written works are protected for 70 years after the author's death.";
 const result=await fetchRuntime30IndonesianLawProof(source,{
  fetchImpl:async url=>({ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(law).buffer})
 });
 assert.equal(result.proofProvider,"wipo-lex");
 assert.equal(result.proofFallbackReason,null);
 assert.equal(verifyRuntime30IndonesianCopyrightLawText(law),true);
});

test("one exact Indonesian Article 58 proof is shared by all five works without sharing their individual rights checks",async()=>{
 const sources=registry.sources.filter(item=>item.sourceType==="commons-public-domain-scan");
 assert.equal(sources.length,5);
 assert.ok(sources.every(item=>item.lawProofUrl===sources[0].lawProofUrl));
 const calls=[],events=[];
 let extractionCount=0;
 const pdf=new TextEncoder().encode("%PDF-1.7\\nlicensed statute fixture");
 const statute=[
  "UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 28 TAHUN 2014 TENTANG HAK CIPTA",
  "PASAL 58 (1) buku, pamflet, dan semua hasil karya tulis lainnya",
  "berlaku selama hidup Pencipta dan terus berlangsung selama 70 (tujuh puluh) tahun setelah Pencipta meninggal dunia, terhitung mulai tanggal 1 Januari tahun berikutnya."
 ].join(" ");
 const fetchImpl=async url=>{
  calls.push(url);
  if(url===sources[0].lawProofUrl)return {ok:false,status:403,url,headers:{get:()=>null}};
  assert.equal(url,"https://peraturan.bpk.go.id/Download/28018/UU%20Nomor%2028%20Tahun%202014.pdf");
  return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>pdf.buffer.slice(pdf.byteOffset,pdf.byteOffset+pdf.byteLength)};
 };
 const pdfToTextImpl=async filePath=>{
  extractionCount++;
  assert.match(filePath,/copyright-law\.pdf$/u);
  return {stdout:statute};
 };
 const results=await Promise.all(sources.map(item=>fetchRuntime30IndonesianLawProof(item,{
  fetchImpl,pdfToTextImpl,onProgress:event=>events.push(event)
 })));
 assert.equal(calls.length,2,"WIPO Lex and the official BPK PDF should each be fetched once");
 assert.deepEqual(calls,[sources[0].lawProofUrl,"https://peraturan.bpk.go.id/Download/28018/UU%20Nomor%2028%20Tahun%202014.pdf"]);
 assert.equal(extractionCount,1,"the verified statute PDF should be extracted once");
 assert.ok(results.every(result=>result.proofProvider==="indonesia-bpk-official-pdf"));
 assert.ok(events.some(event=>event.event==="indonesian-copyright-proof-fallback-verified"));
 assert.equal(events.filter(event=>event.event==="indonesian-copyright-proof-cache-reused").length,sources.length-1);
});

test("Indonesian PDF pin verification treats null metadata as absent but enforces every supplied pin",()=>{
 const bytes=new TextEncoder().encode("%PDF-1.7\\nfixture scan");
 const sha1=createHash("sha1").update(bytes).digest("hex");
 assert.equal(verifyRuntime30IndonesianPdfPins({expectedFileBytes:null,expectedFileSha1:null},bytes),true);
 assert.equal(verifyRuntime30IndonesianPdfPins({},bytes),true);
 assert.equal(verifyRuntime30IndonesianPdfPins({expectedFileBytes:bytes.length,expectedFileSha1:sha1},bytes),true);
 assert.throws(()=>verifyRuntime30IndonesianPdfPins({expectedFileBytes:bytes.length+1,expectedFileSha1:sha1},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
 assert.throws(()=>verifyRuntime30IndonesianPdfPins({expectedFileBytes:bytes.length,expectedFileSha1:"0".repeat(40)},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
 assert.throws(()=>verifyRuntime30IndonesianPdfPins({expectedFileSha1:"not-a-sha1"},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
});

test("Sair rempah-rempah requires pinned origin-country PD status, the author death year and Article 58",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-id-sair-rempah-rempah-1918");
 assert.ok(source);
 const rights=[
  "File:Sair rempah rempah.pdf",
  "Description Sair rempah rempah.pdf",
  "Short title Sair rempah-rempah",
  "Date 1918",
  "Author Marco Kartodikromo",
  "Public domain",
  "This work is in the public domain in its country of origin and other countries and areas where the copyright term is the author's life plus 70 years or fewer."
 ].join(" ");
 const author="Marco Kartodikromo Date of birth 1890 Date of death 18 March 1932 Country of citizenship Indonesia";
 const law="Law No. 28 of 2014 Article 58: books and all other written works are protected during the author's life and for 70 years after death, commencing on 1 January of the following year.";
 const proof=verifyRuntime30IndonesianRightsEvidence(source,rights,author,law,{currentYear:2026});
 assert.equal(proof.publicDomainFrom,"2003-01-01");
 assert.equal(proof.rightsBasis,"commons-origin-country-life-plus-70-and-article-58");
 assert.throws(()=>verifyRuntime30IndonesianRightsEvidence(source,rights,author,law,{currentYear:2002}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30IndonesianRightsEvidence({...source,publicDomainProofBasis:null},rights,author,law,{currentYear:2026}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>verifyRuntime30IndonesianRightsEvidence(source,rights,author.replace("1932","1933"),law,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("Bwee Hoa is rights-checked against its exact Commons scan, Indonesia Article 58 and Brazilian Article 41",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-id-bwee-hoa-1940");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights=[
  "File:Bwee Hoa.pdf","Description Bwee Hoa.pdf","Author Chen Wen Zwan",
  "Public domain in Indonesia","Article 58 of 2014 Indonesian Copyright Act No. 28",
  "53,285,947 bytes","02a372fc6fd1f139629fa91dce80e290cfb248ad"
 ].join(" ");
 const author="Chen Wen Zwan, also known as Tan Boen Soan, born 25 June 1905, died 12 August 1952";
 const indonesianLaw="Law No. 28 of 2014 Article 58: books and all other written works are protected for the author's life and 70 years after death, commencing on 1 January of the following year.";
 const proof=verifyRuntime30IndonesianRightsEvidence(source,rights,author,indonesianLaw,{currentYear:2026});
 assert.equal(proof.publicDomainFrom,"2023-01-01");
 assert.equal(proof.authorDeathYear,1952);
 assert.equal(verifyRuntime30IndonesianPageCount(source,148),true);
 assert.throws(()=>verifyRuntime30IndonesianPageCount(source,147),{code:"SOURCE_SCAN_INCOMPLETE"});
 assert.throws(()=>verifyRuntime30IndonesianRightsEvidence(source,rights.replace(source.expectedFileSha1,"0".repeat(40)),author,indonesianLaw,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30IndonesianRightsEvidence(source,rights,author,indonesianLaw,{currentYear:2022}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 const brazilLaw=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento, obedecida a ordem sucessória da lei civil.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join(" ");
 const calls=[];
 const brazilProof=await fetchRuntime30BrazilianRightsProof(source,{
  fetchImpl:async url=>{
   calls.push(url);
   return {ok:true,status:200,url,headers:{get:()=>null},
    arrayBuffer:async()=>new TextEncoder().encode(brazilLaw).buffer};
  }
 });
 assert.deepEqual(calls,[source.additionalRightsEvidence.proofUrl]);
 const brazilRights=validateRuntime30BrazilianGutenbergRights(source,brazilProof.text);
 assert.equal(brazilRights.article,41);
 assert.equal(brazilRights.latestAuthorDeathYear,1952);
 assert.equal(brazilRights.publicDomainFrom,"2023-01-01");
});

test("Manoesia is rights-checked against Indonesia Article 58 and its exact 70-page microfilm scan",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-id-manoesia-1930");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights=["File:Manoesia.pdf","Description Manoesia.pdf","Date 1930","Author Liem Khing Hoo","Public domain in Indonesia","Article 58 of Law No. 28 of 2014"].join(" ");
 const author="Liem Khing Hoo (25 July 1905 – 4 April 1945)";
 const law="Law No. 28 of 2014 Article 58: books and all other written works are protected for the author's life and 70 years after death, commencing on 1 January of the following year.";
 const proof=verifyRuntime30IndonesianRightsEvidence(source,rights,author,law,{currentYear:2026});
 assert.equal(proof.publicDomainFrom,"2016-01-01");
 assert.equal(proof.rightsBasis,"explicit-indonesian-public-domain-and-article-58");
 assert.throws(()=>verifyRuntime30IndonesianRightsEvidence(source,rights,author,law,{currentYear:2015}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.equal(verifyRuntime30IndonesianPdfPins(source,new TextEncoder().encode("%PDF-1.7")),true);
 assert.equal(verifyRuntime30IndonesianPageCount(source,70),true);
 assert.throws(()=>verifyRuntime30IndonesianPageCount(source,69),{code:"SOURCE_SCAN_INCOMPLETE"});
 assert.throws(()=>verifyRuntime30IndonesianPageCount(source,71),{code:"SOURCE_SCAN_INCOMPLETE"});
});
test("Manoesia requires separate Brazilian Article 41 proof from the official Planalto statute",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-id-manoesia-1930");
 assert.ok(source);
 assert.deepEqual(source.additionalRightsEvidence,{
  jurisdiction:"Brazil",law:"Lei 9.610/1998",article:41,termYears:70,
  publicDomainFrom:"2016-01-01",
  proofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"
 });
 const law=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento, obedecida a ordem sucessória da lei civil.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join(" ");
 const calls=[];
 const proof=await fetchRuntime30BrazilianRightsProof(source,{
  fetchImpl:async url=>{
   calls.push(url);
   return {ok:true,status:200,url,headers:{get:()=>null},
    arrayBuffer:async()=>new TextEncoder().encode(law).buffer};
  }
 });
 assert.deepEqual(calls,[source.additionalRightsEvidence.proofUrl]);
 assert.equal(proof.proofProvider,"planalto");
 const rights=validateRuntime30BrazilianGutenbergRights(source,proof.text);
 assert.equal(rights.article,41);
 assert.equal(rights.latestAuthorDeathYear,1945);
 assert.equal(rights.publicDomainFrom,"2016-01-01");
 assert.throws(()=>validateRuntime30BrazilianGutenbergRights({...source,additionalRightsEvidence:{...source.additionalRightsEvidence,publicDomainFrom:"2015-01-01"}},law),{code:"SOURCE_NOT_ALLOWLISTED"});
});
test("pinned MCM 404 is permanent and never switches to the Contents fallback",async()=>{
 const source=registry.sources.find(item=>item.sourceType==="cc0-repository-file");
 let calls=0;
 const fetchImpl=async(url)=>{
  calls++;
  return {ok:false,status:404,url,headers:{get:()=>null},arrayBuffer:async()=>new ArrayBuffer(0)};
 };
 await assert.rejects(()=>fetchRuntime30PinnedMcmFile(source,{fetchImpl,maxAttempts:1}),{code:"SOURCE_HTTP_404"});
 assert.equal(calls,1);
});

test("Brazilian rights proof verifies the owner-pinned Planalto source directly",async()=>{
 const source=registry.sources.find(item=>item.sourceType==="project-gutenberg");
 const calls=[];
 const law="LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.\nArt. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.\nArt. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes.";
 const result=await fetchRuntime30BrazilianRightsProof(source,{
  fetchImpl:async url=>{
   calls.push(url);
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(law).buffer};
  }
 });
 assert.deepEqual(calls,["https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"]);
 assert.equal(result.proofProvider,"planalto");
 assert.equal(result.proofFallbackReason,null);
 assert.equal(source.additionalRightsEvidence.proofUrl,"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm");
});

test("Brazilian copyright proof reaches the official ANTT legal database after primary and Câmara transport failures",async()=>{
 // Pin an individual-author Gutenberg work: Article 41 applies here.
 // The registry's first Gutenberg entry is indivisible co-authorship (Article 42).
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-cs-cviceni-malickych-16843");
 assert.ok(source);
 assert.notEqual(source.authorshipType,"coauthored-indivisible");
 assert.equal(source.additionalRightsEvidence.article,41);
 const urls=[];
 const law=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41 . Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento, obedecida a ordem sucessória da lei civil.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join("\n");
 const progress=[];
 const result=await fetchRuntime30BrazilianRightsProof(source,{
  onProgress:event=>progress.push(event),
  fetchImpl:async url=>{
   urls.push(url);
   if(!url.startsWith("https://anttlegis.antt.gov.br/")){
    return {ok:false,status:403,url,headers:{get:()=>null},arrayBuffer:async()=>new ArrayBuffer(0)};
   }
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(law).buffer};
  }
 });
 assert.equal(urls.length,3);
 assert.ok(urls[0].startsWith("https://www.planalto.gov.br/"));
 assert.ok(urls[1].startsWith("https://www2.camara.leg.br/"));
 assert.ok(urls[2].startsWith("https://anttlegis.antt.gov.br/"));
 assert.equal(result.proofProvider,"antt");
 assert.equal(result.proofFallbackReason,"SOURCE_HTTP_403");
 assert.equal(result.sourceUrl,urls[2]);
 assert.ok(progress.some(item=>item.event==="brazilian-copyright-proof-primary-failed"&&item.fallbackProvider==="camara"));
 assert.ok(progress.some(item=>item.event==="brazilian-copyright-proof-fallback-failed"&&item.fallbackProvider==="antt"));
 const rights=validateRuntime30BrazilianGutenbergRights(source,result.text);
 assert.equal(rights.article,41);
 assert.equal(rights.latestAuthorDeathYear,1891);
 assert.equal(rights.publicDomainFrom,"1962-01-01");
});

test("Brazilian territorial proof selects Article 42 only for the exact indivisible co-authored source",()=>{
 const coauthored=registry.sources.find(item=>item.sourceId==="project-gutenberg-cs-citanka-skoly-59765");
 const individual=registry.sources.find(item=>item.sourceId==="project-gutenberg-cs-cviceni-malickych-16843");
 assert.equal(coauthored.authorshipType,"coauthored-indivisible");
 assert.deepEqual(validateRuntime30BrazilianGutenbergRights(coauthored,"LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.\nArt. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.\nArt. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."),
  {article:42,latestAuthorDeathYear:1913,publicDomainFrom:"1984-01-01"});
 assert.deepEqual(validateRuntime30BrazilianGutenbergRights(individual,"LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.\nArt. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.\nArt. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."),
  {article:41,latestAuthorDeathYear:1891,publicDomainFrom:"1962-01-01"});
 assert.throws(()=>validateRuntime30BrazilianGutenbergRights(coauthored,
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.\nArt. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.\nArt. 43. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("Brazilian territorial proof uses the pinned creator death year for an individually identified compiler",()=>{
 const compiler=registry.sources.find(item=>item.sourceId==="project-gutenberg-he-bet-nekhot-ha-alakhot-43740");
 assert.ok(compiler);
 assert.equal(compiler.creatorMetadataField,"Compiler");
 assert.equal(compiler.creatorDeathYear,1905);
 assert.equal(compiler.authorDeathYear,undefined);
 const law=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join("\n");
 assert.deepEqual(validateRuntime30BrazilianGutenbergRights(compiler,law),{
  article:41,latestAuthorDeathYear:1905,publicDomainFrom:"1976-01-01"
 });
 assert.throws(()=>validateRuntime30BrazilianGutenbergRights({...compiler,creatorDeathYear:1906},law),{code:"SOURCE_NOT_ALLOWLISTED"});
});

test("Brazilian Article 41 expires an independently protected translator term separately from the original author",()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-ro-tara-mea-65565");
 assert.ok(source);
 const law=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 7. As traduções e outras transformações de obras originais são obras derivadas.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join("\n");
 assert.deepEqual(validateRuntime30BrazilianGutenbergRights(source,law),{
  article:41,
  latestAuthorDeathYear:1938,
  latestAdditionalRightsHolderDeathYear:1940,
  latestRightsHolderDeathYear:1940,
  additionalRightsHolders:[{name:"Nicolae Iorga",role:"translator",deathYear:1940}],
  publicDomainFrom:"2011-01-01"
 });
 assert.throws(()=>validateRuntime30BrazilianGutenbergRights({
  ...source,additionalRightsHolders:[{name:"Nicolae Iorga",role:"translator",deathYear:1941}]
 },law),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>validateRuntime30BrazilianGutenbergRights(source,
  law.replace("Art. 41.","Art. 40.")),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("Țara mea Gutenberg acquisition verifies both author and translator rights without inventing a translator grant",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-ro-tara-mea-65565");
 assert.ok(source);
 assert.equal(source.translator,"Nicolae Iorga");
 assert.equal(source.translatorGrantStatement,undefined);
 const law=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 7. As traduções e outras transformações de obras originais são obras derivadas.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join("\n");
 const textBody="Fragment românesc folosit numai pentru testarea achiziției autorizate.";
 const book=[
  "The Project Gutenberg eBook of "+source.title,
  "This eBook is for the use of anyone anywhere in the United States and most other parts of the world at no cost.",
  "Project Gutenberg License",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Translator: "+source.translator,
  "",
  "Release date: June 8, 2021 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title+" ***",
  textBody,
  "*** END OF THE PROJECT GUTENBERG EBOOK "+source.title+" ***"
 ].join("\n");
 const lawBytes=new TextEncoder().encode(law),bookBytes=new TextEncoder().encode(book);
 const fetchImpl=async url=>{
  const bytes=url===source.additionalRightsEvidence.proofUrl?lawBytes:bookBytes;
  return {ok:true,status:200,url,headers:{get:()=>null},
   arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
 };
 const parsed=verifyRuntime30GutenbergTextHeader(source,book);
 assert.equal(parsed.translator,"Nicolae Iorga");
 assert.equal(parsed.translatorPublicDomainGrantVerified,undefined);
 const acquired=await acquireRuntime30GutenbergWork(source,{fetchImpl,enableOfficialRsyncFallback:false});
 assert.equal(acquired.text,textBody);
 assert.equal(acquired.additionalRightsEvidence.publicDomainFrom,"2011-01-01");
 assert.equal(acquired.additionalRightsEvidence.latestAuthorDeathYear,1938);
 assert.equal(acquired.additionalRightsEvidence.latestAdditionalRightsHolderDeathYear,1940);
 assert.equal(acquired.additionalRightsEvidence.latestRightsHolderDeathYear,1940);
 assert.deepEqual(acquired.additionalRightsEvidence.additionalRightsHolders,source.additionalRightsHolders);
});

test("full Gutenberg acquisition retains the exact owner-pinned territorial rights evidence",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-cs-citanka-skoly-59765");
 assert.ok(source);
 const law=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join("\n");
 const book=[
  "Title: "+source.title,
  "Author: "+source.author,
  "Language: "+source.expectedLanguage,
  "[eBook #"+source.ebookId+"]",
  "",
  "The Project Gutenberg eBook of "+source.title,
  "This eBook is for the use of anyone anywhere in the United States and most other parts of the world at no cost.",
  "Project Gutenberg License",
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title+" ***",
  "Texto de prueba adquirido desde el espejo oficial y limitado a esta obra autorizada.",
  "*** END OF THE PROJECT GUTENBERG EBOOK "+source.title+" ***"
 ].join("\n");
 const lawBytes=new TextEncoder().encode(law);
 const bookBytes=new TextEncoder().encode(book);
 const calls=[];
 const fetchImpl=async url=>{
  calls.push(url);
  const bytes=url===source.additionalRightsEvidence.proofUrl?lawBytes:bookBytes;
  return {ok:true,status:200,url,headers:{get:()=>null},
   arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
 };
 const acquired=await acquireRuntime30GutenbergWork(source,{fetchImpl,enableOfficialRsyncFallback:false});
 assert.equal(acquired.text,"Texto de prueba adquirido desde el espejo oficial y limitado a esta obra autorizada.");
 assert.equal(acquired.license,"Public domain in the USA");
 assert.equal(acquired.proofUrl,source.rightsProofUrl);
 assert.deepEqual(calls,[source.additionalRightsEvidence.proofUrl,resolveRuntime30GutenbergMirrorUrl(source)]);
 assert.deepEqual(
  Object.fromEntries(["jurisdiction","law","article","termYears","publicDomainFrom","proofUrl"].map(key=>[key,acquired.additionalRightsEvidence[key]])),
  source.additionalRightsEvidence
 );
 assert.match(acquired.additionalRightsEvidence.proofSha256,/^[0-9a-f]{64}$/u);
 assert.equal(acquired.additionalRightsEvidence.retrievedProofSourceUrl,source.additionalRightsEvidence.proofUrl);
 assert.equal(acquired.additionalRightsEvidence.proofProvider,"planalto");
 assert.equal(acquired.additionalRightsEvidence.proofFallbackReason,null);
 assert.equal(acquired.additionalRightsEvidence.latestAuthorDeathYear,1913,
  "the returned rights record must preserve the result derived by the legal validator");
 assert.equal(acquired.additionalRightsEvidence.article,42);
 assert.equal(acquired.additionalRightsEvidence.publicDomainFrom,"1984-01-01");
});
test("Brazilian rights-proof event records the exact Article 42 selected for co-authorship",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-cs-citanka-skoly-59765");
 const events=[];
 await fetchRuntime30BrazilianRightsProof(source,{
  fetchImpl:async url=>({ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode("LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.\nArt. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.\nArt. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes.").buffer}),
  onProgress:event=>events.push(event)
 });
 assert.ok(events.some(event=>event.event==="brazilian-copyright-proof-verified"&&event.verifiedArticle===42&&
  JSON.stringify(event.verifiedArticles)==="[41,42]"));
});

test("Brazilian rights proof falls back to official Câmara only after transient Planalto failure",async()=>{
 const source=registry.sources.find(item=>item.sourceType==="project-gutenberg");
 assert.ok(source?.additionalRightsEvidence);
 const calls=[],events=[];
 const law=[
  "<html><body>",
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento, obedecida a ordem sucessória da lei civil.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes.",
  "</body></html>"
 ].join("\n");
 const result=await fetchRuntime30BrazilianRightsProof(source,{
  fetchImpl:async url=>{
   calls.push(url);
   if(new URL(url).hostname==="www.planalto.gov.br")
    return {ok:false,status:503,url,headers:{get:()=>null}};
   assert.equal(new URL(url).hostname,"www2.camara.leg.br");
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(law).buffer};
  },
  sleepImpl:async()=>{},
  onProgress:event=>events.push(event)
 });
 assert.equal(calls.filter(url=>new URL(url).hostname==="www.planalto.gov.br").length,2);
 assert.equal(calls.at(-1),"https://www2.camara.leg.br/legin/fed/lei/1998/lei-9610-19-fevereiro-1998-365399-publicacaooriginal-1-pl.html");
 assert.equal(result.proofProvider,"camara");
 assert.equal(result.proofFallbackReason,"SOURCE_HTTP_503");
 assert.equal(result.sourceUrl,calls.at(-1));
 assert.equal(source.additionalRightsEvidence.proofUrl,"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm");
 assert.ok(events.some(event=>event.event==="brazilian-copyright-proof-fallback-used"&&event.verifiedArticle===source.additionalRightsEvidence.article));
});
test("Brazilian rights proof does not mask invalid Planalto content behind another publisher",async()=>{
 const source=registry.sources.find(item=>item.sourceType==="project-gutenberg");
 let calls=0;
 await assert.rejects(()=>fetchRuntime30BrazilianRightsProof(source,{
  fetchImpl:async url=>{
   calls++;
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode("<html>Different law, no Article "+source.additionalRightsEvidence.article+".</html>").buffer};
  }
 }),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.equal(calls,1);
});
test("official Gutenberg rsync recovery falls through to PGLAF and verifies the exact text",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-da-hans-raaskov-41956");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: January 1, 2020 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title.toUpperCase()+" ***",
  "",
  "Authorized source fixture."
 ].join("\n");
 const attempts=[];
 const payload=await fetchRuntime30GutenbergSource(source,{
  runtime30GutenbergRsyncImpl:async request=>{
   attempts.push(request);
   if(request.mirror==="ibiblio"||request.mirror==="mirrorservice"){
    throw Object.assign(new Error("temporary official rsync outage"),{code:"ETIMEDOUT"});
   }
   assert.equal(request.mirror,"pglaf");
   assert.equal(request.remoteDirectory,resolveRuntime30GutenbergRsyncDirectory(source,"pglaf"));
   assert.equal(request.maxBytes,12*1024*1024);
   return {filename:source.ebookId+"-8.txt",bytes:new TextEncoder().encode(header)};
  },
  fetchImpl:async()=>{throw new Error("HTTPS fallback must not run after a verified rsync acquisition");}
 });
 assert.deepEqual(attempts.map(item=>item.mirror),["ibiblio","mirrorservice","pglaf"]);
 assert.equal(payload.acquisitionRoute,"project-gutenberg-official-rsync-pglaf");
 assert.equal(payload.sourceUrl,"rsync://gutenberg.pglaf.org/gutenberg/4/1/9/5/41956/"+source.ebookId+"-8.txt");
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });
});

test("Gutenberg rsync listing accepts only text filenames for the pinned ebook ID and prefers UTF-8 variants",()=>{
 const listing=[
  "-rw-r--r-- 100 2026/12/09 00:00:00 1234-0.txt",
  "-rw-r--r-- 100 2026/12/09 00:00:00 41956-0.txt",
  "-rw-r--r-- 100 2026/12/09 00:00:00 41956-8.txt",
  "-rw-r--r-- 100 2026/12/09 00:00:00 41956.zip",
  "-rw-r--r-- 100 2026/12/09 00:00:00 419560-8.txt",
  "-rw-r--r-- 100 2026/12/09 00:00:00 README.txt"
 ].join("\n");
 assert.deepEqual(parseRuntime30GutenbergRsyncTextFiles(listing,41956),["41956-0.txt","41956-8.txt"]);
 const source=registry.sources.find(item=>item.ebookId===41956);
 assert.throws(()=>resolveRuntime30GutenbergRsyncDirectory(source,"unlisted"),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
});

test("Persian Project Gutenberg translation requires its exact translator public-domain grant before training",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-fa-five-selected-short-stories-46740");
 assert.ok(source);
 assert.equal(source.languageBase,"fa");
 assert.equal(source.authorDeathYear,1930);
 assert.equal(source.translator,"Siaavash M. Malekei");
 const law=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join("\n");
 const book=[
  "Title: "+source.title,
  "Author: "+source.author,
  "Translator: "+source.translator,
  "Language: "+source.expectedLanguage,
  "[eBook #"+source.ebookId+"]",
  "The Project Gutenberg eBook of "+source.title,
  "This eBook is for the use of anyone anywhere in the United States and most other parts of the world at no cost.",
  "Project Gutenberg License",
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title.toUpperCase()+" ***",
  source.translatorGrantStatement,
  "Based on Project Gutenberg English-language texts.",
  "نمونهٔ فارسی مستقل برای آزمون acquisition.",
  "*** END OF THE PROJECT GUTENBERG EBOOK "+source.title.toUpperCase()+" ***"
 ].join("\n");
 const parsed=verifyRuntime30GutenbergTextHeader(source,book);
 assert.deepEqual(parsed,{
  title:source.title,author:source.author,language:source.expectedLanguage,
  ebookId:source.ebookId,translator:source.translator,translatorPublicDomainGrantVerified:true
 });
 assert.throws(()=>verifyRuntime30GutenbergTextHeader(source,book.replace(source.translatorGrantStatement,"")),
  {code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30GutenbergTextHeader(source,book.replace("Translator: "+source.translator,"Translator: Other translator")),
  {code:"SOURCE_METADATA_MISMATCH"});

 const lawBytes=new TextEncoder().encode(law),bookBytes=new TextEncoder().encode(book);
 const fetchImpl=async url=>{
  const bytes=url===source.additionalRightsEvidence.proofUrl?lawBytes:bookBytes;
  return {ok:true,status:200,url,headers:{get:()=>null},
   arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
 };
 const acquired=await acquireRuntime30GutenbergWork(source,{fetchImpl,enableOfficialRsyncFallback:false});
 assert.equal(acquired.license,"Public domain in the USA");
 assert.equal(acquired.text,"نمونهٔ فارسی مستقل برای آزمون acquisition.");
 assert.equal(acquired.text.includes(source.translatorGrantStatement),false);
 assert.match(acquired.rawSha256,/^[0-9a-f]{64}$/u);
 assert.match(acquired.textSha256,/^[0-9a-f]{64}$/u);
 assert.equal(acquired.additionalRightsEvidence.article,41);
 assert.equal(acquired.additionalRightsEvidence.publicDomainFrom,"2001-01-01");
});

test("Così parlarono due imbecilli acquisition verifies single-author Italian text and Brazilian Article 41 expiry",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-it-cosi-parlarono-due-imbecilli-79683");
 assert.ok(source);
 assert.equal(source.author,"Luigi Lucatelli");
 assert.equal(source.authorDeathYear,1915);
 assert.equal(source.translator,undefined);
 assert.equal(source.additionalRightsHolders,undefined);
 const law=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join("\n");
 const textBody="Testo italiano fittizio usato solo per provare l'acquisizione autorizzata.";
 const book=[
  "The Project Gutenberg eBook of "+source.title,
  "This eBook is for the use of anyone anywhere in the United States and most other parts of the world at no cost.",
  "Project Gutenberg License",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: September 29, 2026 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title.toUpperCase()+" ***",
  textBody,
  "*** END OF THE PROJECT GUTENBERG EBOOK "+source.title.toUpperCase()+" ***"
 ].join("\n");
 const lawBytes=new TextEncoder().encode(law),bookBytes=new TextEncoder().encode(book);
 const fetchImpl=async url=>{
  const bytes=url===source.additionalRightsEvidence.proofUrl?lawBytes:bookBytes;
  return {ok:true,status:200,url,headers:{get:()=>null},
   arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
 };
 const parsed=verifyRuntime30GutenbergTextHeader(source,book);
 assert.deepEqual(parsed,{title:source.title,author:source.author,language:source.expectedLanguage,ebookId:79683});
 const acquired=await acquireRuntime30GutenbergWork(source,{fetchImpl,enableOfficialRsyncFallback:false});
 assert.equal(acquired.text,textBody);
 assert.equal(acquired.license,"Public domain in the USA");
 assert.equal(acquired.additionalRightsEvidence.article,41);
 assert.equal(acquired.additionalRightsEvidence.latestAuthorDeathYear,1915);
 assert.equal(acquired.additionalRightsEvidence.publicDomainFrom,"1986-01-01");
 assert.equal(acquired.translator,undefined);
});

test("all individually authorized Project Gutenberg works use only the official pinned HTTPS mirrors",()=>{
 const gutenberg=registry.sources.filter(source=>source.sourceType==="project-gutenberg");
 assert.equal(gutenberg.length,53);
 for(const source of gutenberg){
  assert.equal(
   resolveRuntime30GutenbergMirrorUrl(source),
   "https://mirror.cs.odu.edu/gutenberg/"+[...String(source.ebookId).padStart(4,"0").slice(0,4)].join("/")+"/"+source.ebookId+"/"+source.ebookId+"-0.txt",
  );
  assert.equal(
   resolveRuntime30GutenbergWaterlooMirrorUrl(source),
   "https://mirror.csclub.uwaterloo.ca/gutenberg/"+[...String(source.ebookId).padStart(4,"0").slice(0,4)].join("/")+"/"+source.ebookId+"/"+source.ebookId+"-0.txt"
  );
  assert.equal(
   resolveRuntime30GutenbergXmissionMirrorUrl(source,"0"),
   "https://mirrors.xmission.com/gutenberg/"+[...String(source.ebookId).padStart(4,"0").slice(0,4)].join("/")+"/"+source.ebookId+"/"+source.ebookId+"-0.txt"
  );
  assert.equal(
   resolveRuntime30GutenbergXmissionMirrorUrl(source,"8"),
   "https://mirrors.xmission.com/gutenberg/"+[...String(source.ebookId).padStart(4,"0").slice(0,4)].join("/")+"/"+source.ebookId+"/"+source.ebookId+"-8.txt"
  );
  assert.equal(
   resolveRuntime30GutenbergFallbackMirrorUrl(source),
   "https://gutenberg.pglaf.org/cache/epub/"+source.ebookId+"/pg"+source.ebookId+".txt",
  );
  assert.equal(source.rightsProofUrl,"https://www.gutenberg.org/ebooks/"+source.ebookId);
  const digits=String(source.ebookId).padStart(4,"0").slice(0,4);
  assert.equal(
   resolveRuntime30GutenbergRsyncDirectory(source,"ibiblio"),
   "rsync.ibiblio.org::gutenberg/"+[...digits].join("/")+"/"+source.ebookId+"/"
  );
  assert.equal(
   resolveRuntime30GutenbergRsyncDirectory(source,"pglaf"),
   "gutenberg.pglaf.org::gutenberg/"+[...digits].join("/")+"/"+source.ebookId+"/"
  );
 }
 const source=gutenberg.find(item=>item.ebookId===34169);
 assert.throws(()=>resolveRuntime30GutenbergMirrorUrl({...source,sourceUrl:"https://www.gutenberg.org/cache/epub/1/pg1.txt"}),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 assert.throws(()=>resolveRuntime30GutenbergFallbackMirrorUrl({...source,sourceUrl:"http://www.gutenberg.org/cache/epub/34169/pg34169.txt"}),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 assert.throws(()=>resolveRuntime30GutenbergFallbackMirrorUrl({...source,sourceUrl:"https://example.invalid/cache/epub/34169/pg34169.txt"}),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
});

test("Project Gutenberg rejects non-UTF-8 rsync bytes and falls back to the pinned ODU HTTPS work",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-da-samlede-vaerker-24486");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: February 2, 2008 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK SAMLEDE VÆRKER ***",
  "",
  "Authorized Danish fixture."
 ].join("\n");
 const invalidUtf8=new Uint8Array([0xff,0xfe,0xc3,0x28,0x80]);
 const events=[],calls=[];
 const payload=await fetchRuntime30GutenbergSource(source,{
  runtime30GutenbergRsyncImpl:async request=>{
   assert.equal(request.mirror,"ibiblio");
   return {filename:String(source.ebookId)+"-8.txt",bytes:invalidUtf8};
  },
  fetchImpl:async url=>{
   calls.push(url);
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(header).buffer};
  },
  onProgress:event=>events.push(event)
 });
 assert.equal(payload.sourceUrl,resolveRuntime30GutenbergMirrorUrl(source));
 assert.equal(payload.acquisitionRoute,"project-gutenberg-odu-official-mirror");
 assert.equal(calls.length,1);
 assert.ok(events.some(event=>event.event==="gutenberg-rsync-content-rejected"&&
  event.errorCode==="SOURCE_FORMAT_INVALID"&&event.transportErrorCode==="SOURCE_ENCODING_INVALID"));
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });
});

test("Project Gutenberg rejects a non-UTF-8 HTTPS mirror and tries the next official mirror",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-da-det-graa-hus-12987");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: January 1, 2020 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title.toUpperCase()+" ***",
  "",
  "Authorized source fixture."
 ].join("\n");
 const invalidUtf8=new Uint8Array([0xff,0xfe,0xc3,0x28]);
 const calls=[],events=[];
 const payload=await fetchRuntime30GutenbergSource(source,{
  enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   calls.push(url);
   const bytes=new URL(url).hostname==="mirror.cs.odu.edu"?invalidUtf8:new TextEncoder().encode(header);
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
  },
  onProgress:event=>events.push(event)
 });
 assert.deepEqual(calls,[resolveRuntime30GutenbergMirrorUrl(source),resolveRuntime30GutenbergWaterlooMirrorUrl(source)]);
 assert.equal(payload.sourceUrl,resolveRuntime30GutenbergWaterlooMirrorUrl(source));
 assert.equal(payload.acquisitionRoute,"project-gutenberg-waterloo-official-mirror");
 assert.ok(events.some(event=>event.event==="gutenberg-https-mirror-content-rejected"&&
  event.mirror==="odu"&&event.errorCode==="SOURCE_FORMAT_INVALID"&&event.transportErrorCode==="SOURCE_ENCODING_INVALID"));
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });
});

test("Project Gutenberg rejects all non-UTF-8 official mirrors as malformed without accepting any bytes",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-da-det-graa-hus-12987");
 assert.ok(source);
 const invalidUtf8=new Uint8Array([0xff,0xfe,0xc3,0x28]);
 const calls=[];
 await assert.rejects(()=>fetchRuntime30GutenbergSource(source,{
  enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   calls.push(url);
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>invalidUtf8.buffer.slice(invalidUtf8.byteOffset,invalidUtf8.byteOffset+invalidUtf8.byteLength)};
  }
 }),{code:"SOURCE_FORMAT_INVALID"});
 assert.deepEqual(calls,[
  resolveRuntime30GutenbergMirrorUrl(source),
  resolveRuntime30GutenbergWaterlooMirrorUrl(source),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"0"),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"8"),
  resolveRuntime30GutenbergFallbackMirrorUrl(source),
  source.sourceUrl
 ]);
});

test("Project Gutenberg rejects stale rsync metadata and falls back to the pinned HTTPS source",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-da-hans-raaskov-41956");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: January 31, 2013 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK HANS RÅSKOV ***",
  "",
  "Authorized exact-work fixture."
 ].join("\n");
 const staleHeader=header.replace("Title: "+source.title,"Title: Stale unauthorized title");
 const events=[],calls=[];
 const payload=await fetchRuntime30GutenbergSource(source,{
  runtime30GutenbergRsyncImpl:async request=>{
   assert.equal(request.mirror,"ibiblio");
   return {filename:String(source.ebookId)+"-8.txt",bytes:new TextEncoder().encode(staleHeader)};
  },
  fetchImpl:async url=>{
   calls.push(url);
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(header).buffer};
  },
  onProgress:event=>events.push(event)
 });
 assert.equal(payload.acquisitionRoute,"project-gutenberg-odu-official-mirror");
 assert.equal(payload.sourceUrl,resolveRuntime30GutenbergMirrorUrl(source));
 assert.equal(calls.length,1);
 assert.ok(events.some(event=>event.event==="gutenberg-rsync-content-rejected"&&event.errorCode==="SOURCE_METADATA_MISMATCH"));
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });
});

test("Project Gutenberg rejects an rsync copy without the rights notice and accepts only a verified canonical text fallback",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-ro-poezii-35323");
 assert.ok(source);
 const withoutRights=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: February 18, 2011 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK POEZII ***",
  "",
  "This mirror copy intentionally omits the redistribution notice."
 ].join("\n");
 const canonical=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "at www.gutenberg.org. If you are not located in the United States,",
  "you will have to check the laws of the country where you are located",
  "before using this eBook.",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: February 18, 2011 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK POEZII ***",
  "",
  "Verified canonical work text."
 ].join("\n");
 const rsyncMirrors=[],httpsCalls=[],events=[];
 const payload=await fetchRuntime30GutenbergSource(source,{
  runtime30GutenbergRsyncImpl:async request=>{
   rsyncMirrors.push(request.mirror);
   if(request.mirror!=="pglaf"){
    throw Object.assign(new Error("temporary rsync outage"),{code:"ETIMEDOUT"});
   }
   return {filename:String(source.ebookId)+"-8.txt",bytes:new TextEncoder().encode(withoutRights)};
  },
  fetchImpl:async url=>{
   httpsCalls.push(url);
   if(url===source.sourceUrl){
    const bytes=new TextEncoder().encode(canonical);
    return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>bytes.buffer};
   }
   return {ok:false,status:404,url,headers:{get:()=>null},arrayBuffer:async()=>new ArrayBuffer(0)};
  },
  onProgress:event=>events.push(event)
 });
 assert.deepEqual(rsyncMirrors,["ibiblio","mirrorservice","pglaf"]);
 assert.deepEqual(httpsCalls,[
  resolveRuntime30GutenbergMirrorUrl(source),
  resolveRuntime30GutenbergWaterlooMirrorUrl(source),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"0"),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"8"),
  resolveRuntime30GutenbergFallbackMirrorUrl(source),
  source.sourceUrl
 ]);
 assert.ok(events.some(event=>event.event==="gutenberg-rsync-content-rejected"&&
  event.errorCode==="SOURCE_LICENSE_UNVERIFIED"&&event.mirror==="pglaf"));
 assert.equal(payload.sourceUrl,source.sourceUrl);
 assert.equal(payload.acquisitionRoute,"project-gutenberg-owner-pinned-source-text");
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });
});

test("Project Gutenberg remains blocked when every pinned copy omits the redistribution notice",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-ro-poezii-35323");
 assert.ok(source);
 const withoutRights=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: February 18, 2011 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK POEZII ***"
 ].join("\n");
 const calls=[];
 await assert.rejects(()=>fetchRuntime30GutenbergSource(source,{
  runtime30GutenbergRsyncImpl:async request=>{
   if(request.mirror!=="pglaf")throw Object.assign(new Error("temporary rsync outage"),{code:"ETIMEDOUT"});
   return {filename:String(source.ebookId)+"-8.txt",bytes:new TextEncoder().encode(withoutRights)};
  },
  fetchImpl:async url=>{
   calls.push(url);
   const bytes=new TextEncoder().encode(withoutRights);
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>bytes.buffer};
  }
 }),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.deepEqual(calls,[
  resolveRuntime30GutenbergMirrorUrl(source),
  resolveRuntime30GutenbergWaterlooMirrorUrl(source),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"0"),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"8"),
  resolveRuntime30GutenbergFallbackMirrorUrl(source),
  source.sourceUrl
 ]);
});

test("Project Gutenberg uses the exact allowlisted canonical Don Quijote text after all mirrors fail",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-es-don-quijote-2000");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: December 1, 1999 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK DON QUIJOTE ***",
  "",
  "Authorized canonical-text fixture."
 ].join("\n");
 const calls=[],events=[];
 const payload=await fetchRuntime30GutenbergSource(source,{
  enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   calls.push(url);
   if(url===source.sourceUrl){
    const bytes=new TextEncoder().encode(header);
    return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>bytes.buffer};
   }
   return {ok:false,status:404,url,headers:{get:()=>null},arrayBuffer:async()=>new ArrayBuffer(0)};
  },
  onProgress:event=>events.push(event)
 });
 assert.deepEqual(calls,[
  resolveRuntime30GutenbergMirrorUrl(source),
  resolveRuntime30GutenbergWaterlooMirrorUrl(source),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"0"),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"8"),
  resolveRuntime30GutenbergFallbackMirrorUrl(source),
  source.sourceUrl
 ]);
 assert.equal(payload.sourceUrl,source.sourceUrl);
 assert.equal(payload.acquisitionRoute,"project-gutenberg-owner-pinned-source-text");
 assert.ok(events.some(event=>event.event==="gutenberg-canonical-source-started"&&event.mirror==="owner-pinned-source"));
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });
});

test("Project Gutenberg follows only the allowlisted redirect of the pinned direct-text URL",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-fr-voyage-centre-terre-4791");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: December 1, 2003 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK VOYAGE AU CENTRE DE LA TERRE ***",
  "",
  "Authorized canonical-text fixture."
 ].join("\n");
 const calls=[];
 const canonical="https://www.gutenberg.org/cache/epub/"+source.ebookId+"/pg"+source.ebookId+".txt";
 const payload=await fetchRuntime30GutenbergSource(source,{
  enableOfficialRsyncFallback:false,
  fetchImpl:async(url,options)=>{
   calls.push({url,redirect:options.redirect});
   if(url===source.sourceUrl)return {ok:false,status:302,url,headers:{get:()=>canonical}};
   if(url===canonical){
    const bytes=new TextEncoder().encode(header);
    return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>bytes.buffer};
   }
   return {ok:false,status:404,url,headers:{get:()=>null},arrayBuffer:async()=>new ArrayBuffer(0)};
  }
 });
 assert.deepEqual(calls,[
  {url:resolveRuntime30GutenbergMirrorUrl(source),redirect:"manual"},
  {url:resolveRuntime30GutenbergWaterlooMirrorUrl(source),redirect:"manual"},
  {url:resolveRuntime30GutenbergXmissionMirrorUrl(source,"0"),redirect:"manual"},
  {url:resolveRuntime30GutenbergXmissionMirrorUrl(source,"8"),redirect:"manual"},
  {url:resolveRuntime30GutenbergFallbackMirrorUrl(source),redirect:"manual"},
  {url:source.sourceUrl,redirect:"manual"},
  {url:canonical,redirect:"manual"}
 ]);
 assert.equal(payload.sourceUrl,source.sourceUrl);
 assert.equal(payload.acquisitionRoute,"project-gutenberg-owner-pinned-source-text");
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });
});

test("Project Gutenberg falls back from ODU to the official Waterloo mirror and revalidates the exact work",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-da-det-graa-hus-12987");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: January 1, 2020 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title.toUpperCase()+" ***",
  "",
  "Authorized source fixture."
 ].join("\n");
 const calls=[];
 const payload=await fetchRuntime30GutenbergSource(source,{enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   calls.push(url);
   if(new URL(url).hostname==="mirror.cs.odu.edu")throw new TypeError("temporary ODU mirror network failure");
   return {
    ok:true,status:200,url,headers:{get:()=>null},
    arrayBuffer:async()=>new TextEncoder().encode(header).buffer
   };
  },
  sleepImpl:async()=>{},
  runtime30GutenbergCurlImpl:async()=>{throw new TypeError("simulated ODU curl fallback failure");},
  runtime30GutenbergCurlImpl:async()=>{throw new TypeError("simulated ODU curl fallback failure");}
 });
 assert.equal(calls.filter(url=>new URL(url).hostname==="mirror.cs.odu.edu").length,2);
 assert.equal(calls.at(-1),resolveRuntime30GutenbergWaterlooMirrorUrl(source));
 assert.equal(payload.sourceUrl,resolveRuntime30GutenbergWaterlooMirrorUrl(source));
 assert.equal(payload.acquisitionRoute,"project-gutenberg-waterloo-official-mirror");
 assert.equal(calls.length,3);
 assert.equal(payload.acquisitionFallbackReason,"SOURCE_NETWORK_RETRIES_EXHAUSTED");
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });
});

test("Project Gutenberg rejects mismatched HTTPS mirror metadata and tries the next pinned mirror",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-da-det-graa-hus-12987");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: January 1, 2020 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title.toUpperCase()+" ***",
  "",
  "Authorized exact-work fixture."
 ].join("\n");
 const stale=header.replace("Title: "+source.title,"Title: A different book");
 const calls=[],events=[];
 const payload=await fetchRuntime30GutenbergSource(source,{
  enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   calls.push(url);
   const body=new URL(url).hostname==="mirror.cs.odu.edu"?stale:header;
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(body).buffer};
  },
  onProgress:event=>events.push(event)
 });
 assert.deepEqual(calls,[resolveRuntime30GutenbergMirrorUrl(source),resolveRuntime30GutenbergWaterlooMirrorUrl(source)]);
 assert.equal(payload.acquisitionRoute,"project-gutenberg-waterloo-official-mirror");
 assert.ok(events.some(event=>event.event==="gutenberg-https-mirror-content-rejected"));
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });
});

test("Project Gutenberg records a missing ODU mirror object and uses its pinned official Waterloo mirror",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-da-stuk-12698");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of "+source.title,
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "",
  "Title: "+source.title,
  "",
  "Author: "+source.author,
  "",
  "Release date: January 1, 2020 [eBook #"+source.ebookId+"]",
  "",
  "Language: "+source.expectedLanguage,
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title.toUpperCase()+" ***",
  "",
  "Authorized source fixture."
 ].join("\n");
 const calls=[];
 const payload=await fetchRuntime30GutenbergSource(source,{enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   calls.push(url);
   if(new URL(url).hostname==="mirror.cs.odu.edu"){
    return {ok:false,status:404,url,headers:{get:()=>null}};
   }
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(header).buffer};
  }
 });
 assert.equal(calls.length,2);
 assert.equal(calls[0],resolveRuntime30GutenbergMirrorUrl(source));
 assert.equal(calls[1],resolveRuntime30GutenbergWaterlooMirrorUrl(source));
 assert.equal(payload.acquisitionRoute,"project-gutenberg-waterloo-official-mirror");
 assert.equal(payload.sourceUrl,resolveRuntime30GutenbergWaterlooMirrorUrl(source));
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });
});

test("Project Gutenberg uses only pinned mirrors and the exact allowlisted direct-text URL, never a catalog page",async()=>{
 const source=registry.sources.find(item=>item.sourceType==="project-gutenberg");
 assert.ok(source);
 const calls=[];
 await assert.rejects(()=>fetchRuntime30GutenbergSource(source,{enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   calls.push(url);
   throw new TypeError("temporary mirror connection failure");
  },
  sleepImpl:async()=>{},
  runtime30GutenbergCurlImpl:async()=>{
   throw new TypeError("temporary pinned-mirror curl failure");
  }
 }),{code:"SOURCE_NETWORK_RETRIES_EXHAUSTED"});
 assert.equal(calls.filter(url=>url===resolveRuntime30GutenbergMirrorUrl(source)).length,2);
 assert.equal(calls.filter(url=>url===resolveRuntime30GutenbergWaterlooMirrorUrl(source)).length,2);
 assert.equal(calls.filter(url=>url===resolveRuntime30GutenbergXmissionMirrorUrl(source,"0")).length,2);
 assert.equal(calls.filter(url=>url===resolveRuntime30GutenbergXmissionMirrorUrl(source,"8")).length,2);
 assert.equal(calls.filter(url=>url===resolveRuntime30GutenbergFallbackMirrorUrl(source)).length,2);
 assert.equal(calls.filter(url=>url===source.sourceUrl).length,2);
 const allowed=new Set([
  resolveRuntime30GutenbergMirrorUrl(source),
  resolveRuntime30GutenbergWaterlooMirrorUrl(source),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"0"),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"8"),
  resolveRuntime30GutenbergFallbackMirrorUrl(source),
  source.sourceUrl
 ]);
 assert.ok(calls.every(url=>allowed.has(url)),"no unpinned or catalog URL may be requested");
 assert.ok(calls.every(url=>new URL(url).pathname!=="/ebooks/"+source.ebookId),
  "the human-facing catalog page must never be requested");
});

test("Project Gutenberg Greek #34169 retries malformed mirrors but never relaxes rights or identity checks",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-el-erga-poiimata-pez-34169");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of "+source.title,"",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online","",
  "Title: "+source.title,"","Author: "+source.author,"",
  "Release date: October 30, 2010 [eBook #"+source.ebookId+"]","",
  "Language: "+source.expectedLanguage,"",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title.toUpperCase()+" ***","",
  "Authorized exact-work fixture."
 ].join("\n");
 const calls=[],events=[];
 const payload=await fetchRuntime30GutenbergSource(source,{enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   calls.push(url);
   const body=new URL(url).hostname==="mirror.cs.odu.edu"
    ?"Truncated mirror response without the Gutenberg start marker.":header;
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(body).buffer};
  },
  onProgress:event=>events.push(event)
 });
 assert.deepEqual(calls,[resolveRuntime30GutenbergMirrorUrl(source),resolveRuntime30GutenbergWaterlooMirrorUrl(source)]);
 assert.equal(payload.acquisitionRoute,"project-gutenberg-waterloo-official-mirror");
 assert.equal(payload.sourceUrl,resolveRuntime30GutenbergWaterlooMirrorUrl(source));
 assert.ok(events.some(event=>event.event==="gutenberg-https-mirror-content-rejected"&&
  event.sourceId===source.sourceId&&event.mirror==="odu"&&event.errorCode==="SOURCE_FORMAT_INVALID"));
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
  title:source.title,author:source.author,language:source.expectedLanguage,ebookId:source.ebookId
 });

 const malformedCalls=[];
 await assert.rejects(()=>fetchRuntime30GutenbergSource(source,{enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   malformedCalls.push(url);
   return {ok:true,status:200,url,headers:{get:()=>null},
    arrayBuffer:async()=>new TextEncoder().encode("Malformed body without authorized metadata.").buffer};
  }
 }),{code:"SOURCE_FORMAT_INVALID"});
 assert.deepEqual(malformedCalls,[
  resolveRuntime30GutenbergMirrorUrl(source),
  resolveRuntime30GutenbergWaterlooMirrorUrl(source),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"0"),
  resolveRuntime30GutenbergXmissionMirrorUrl(source,"8"),
  resolveRuntime30GutenbergFallbackMirrorUrl(source),
  source.sourceUrl
 ]);

 let rightsCalls=0;
 const invalidRightsHeader=header.replace("Project Gutenberg License","unverified redistribution notice");
 await assert.rejects(()=>fetchRuntime30GutenbergSource(source,{enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   rightsCalls++;
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode(invalidRightsHeader).buffer};
  }
 }),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.equal(rightsCalls,6,"the validator must inspect all six pinned copies, then keep SOURCE_LICENSE_UNVERIFIED fatal if none proves redistribution rights");

 let accessCalls=0;
 await assert.rejects(()=>fetchRuntime30GutenbergSource(source,{enableOfficialRsyncFallback:false,
  fetchImpl:async url=>{
   accessCalls++;
   return {ok:false,status:403,url,headers:{get:()=>null}};
  }
 }),{code:"SOURCE_HTTP_403"});
 assert.equal(accessCalls,1,"non-retryable access failures must not trigger fallback");
});

test("mirrored Project Gutenberg text must prove pinned title, author, language, eBook ID and redistribution notice",()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-ro-povesti-62916");
 assert.ok(source);
 const header=[
  "The Project Gutenberg eBook of Povești",
  "",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "at www.gutenberg.org. If you are not located in the United States,",
  "you will have to check the laws of the country where you are located",
  "before using this eBook.",
  "",
  "Title: Povești",
  "",
  "Author: Ioan Slavici",
  "",
  "Release date: August 12, 2020 [eBook #62916]",
  "",
  "Language: Romanian",
  "",
  "*** START OF THE PROJECT GUTENBERG EBOOK POVEȘTI ***",
  "",
  "POVEȘTI"
 ].join("\n");
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,header),{
  title:"Povești",author:"Ioan Slavici",language:"Romanian",ebookId:62916
 });
 assert.throws(()=>verifyRuntime30GutenbergTextHeader({...source,author:"Another Author"},header),{code:"SOURCE_METADATA_MISMATCH"});
 assert.throws(()=>verifyRuntime30GutenbergTextHeader({...source,expectedLanguage:"Greek"},header),{code:"SOURCE_METADATA_MISMATCH"});
 assert.throws(()=>verifyRuntime30GutenbergTextHeader(source,header.replace("eBook #62916","eBook #1")),{code:"SOURCE_METADATA_MISMATCH"});
 assert.throws(()=>verifyRuntime30GutenbergTextHeader(source,header.replace("Project Gutenberg License","unverified license")),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("Project Gutenberg validates the Compiler metadata field without falsely treating a compiler as Author",()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-he-bet-nekhot-ha-alakhot-43740");
 assert.ok(source);
 assert.equal(source.creatorMetadataField,"Compiler");
 const header=[
  "The Project Gutenberg eBook of "+source.title,"",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online","",
  "Title: "+source.title,"","Compiler: "+source.author,"",
  "Release date: September 16, 2013 [eBook #43740]","",
  "Language: Hebrew","",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+source.title+" ***","",
  "Exact compiler-role fixture."
 ].join("\n");
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,header),{
  title:source.title,author:source.author,language:"Hebrew",ebookId:43740
 });
 assert.throws(()=>verifyRuntime30GutenbergTextHeader(source,header.replace("Compiler:","Author:")),{code:"SOURCE_METADATA_MISMATCH"});
 assert.throws(()=>verifyRuntime30GutenbergTextHeader({...source,creatorMetadataField:"Translator"},header),{code:"SOURCE_METADATA_MISMATCH"});
});

test("Gutenberg metadata validation reads all indented authors from real Czech headers",()=>{
 const coauthored=registry.sources.find(item=>item.sourceId==="project-gutenberg-cs-citanka-skoly-59765");
 const singleA=registry.sources.find(item=>item.sourceId==="project-gutenberg-cs-cviceni-malickych-16843");
 const singleB=registry.sources.find(item=>item.sourceId==="project-gutenberg-cs-sto-jisker-ethickych-68828");
 const common=[
  "The Project Gutenberg eBook of",
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "at www.gutenberg.org."
 ];
 const header=(title,authorLines,date,id,startTitle)=>[
  common[0]+" "+title,"",...common.slice(1),"",
  "Title: "+title,"","Author: "+authorLines[0],...authorLines.slice(1).map(name=>"        "+name),"",
  "Release date: "+date+" [eBook #"+id+"]","","Language: Czech","",
  "*** START OF THE PROJECT GUTENBERG EBOOK "+startTitle+" ***"
 ].join("\n");
 const coauthoredHeader=header("Cítanka pro skoly obecné. Díl I",
  ["Jan Stastný","Jan Lepar","Josef Sokol"],"June 16, 2019",59765,"CÍTANKA PRO SKOLY OBECNÉ. DÍL I");
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(coauthored,coauthoredHeader),{
  title:coauthored.title,author:"Jan Stastný Jan Lepar Josef Sokol",language:"Czech",ebookId:59765
 });
 assert.throws(()=>verifyRuntime30GutenbergTextHeader(coauthored,
  coauthoredHeader.replace("        Jan Lepar\n","")),{code:"SOURCE_METADATA_MISMATCH"});
 const singleHeaderA=header(singleA.title,["Peregrin Obdržálek"],"October 9, 2005",16843,
  "CVIČENÍ MALIČKÝCH VE SVATÉM NÁBOŽENSTVÍ KŘESŤANSKO-KATOLICKÉM");
 assert.equal(verifyRuntime30GutenbergTextHeader(singleA,singleHeaderA).ebookId,16843);
 const singleHeaderB=header(singleB.title,["Alexandr Batěk"],"August 24, 2022",68828,"STO JISKER ETHICKÝCH");
 assert.equal(verifyRuntime30GutenbergTextHeader(singleB,singleHeaderB).ebookId,68828);
});

test("official Project Gutenberg mirror host passes the HTTPS source gate",async()=>{
 const url="https://gutenberg.pglaf.org/cache/epub/34169/pg34169.txt";
 const bytes=await getBytes(url,"mirror allowlist test",1024,{
  fetchImpl:async requestUrl=>({
   ok:true,status:200,url:requestUrl,
   headers:{get:()=>null},
   arrayBuffer:async()=>new TextEncoder().encode("mirror-ok").buffer,
  }),
 });
 assert.equal(new TextDecoder().decode(bytes),"mirror-ok");
});

test("XMission Project Gutenberg mirror can serve the pinned legacy -8 text variant",async()=>{
  // Reuse an exact work/header combination independently covered by the
  // full Gutenberg metadata test above; only the transport route changes here.
  const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-ro-povesti-62916");
  assert.ok(source);
  const body=[
   "The Project Gutenberg eBook of Povești",
   "",
   "This eBook is for the use of anyone anywhere in the United States and",
   "most other parts of the world at no cost and with almost no restrictions",
   "whatsoever. You may copy it, give it away or re-use it under the terms",
   "of the Project Gutenberg License included with this eBook or online",
   "at www.gutenberg.org. If you are not located in the United States,",
   "you will have to check the laws of the country where you are located",
   "before using this eBook.",
   "",
   "Title: Povești",
   "",
   "Author: Ioan Slavici",
   "",
   "Release date: August 12, 2020 [eBook #62916]",
   "",
   "Language: Romanian",
   "",
   "*** START OF THE PROJECT GUTENBERG EBOOK POVEȘTI ***",
   "",
   "Pinned XMission UTF-8 text fixture."
  ].join("\n");
  const calls=[],events=[];
  const payload=await fetchRuntime30GutenbergSource(source,{
   enableOfficialRsyncFallback:false,
   fetchImpl:async url=>{
    calls.push(url);
    if(url===resolveRuntime30GutenbergXmissionMirrorUrl(source,"0"))
     return {ok:false,status:404,url,headers:{get:()=>null},arrayBuffer:async()=>new ArrayBuffer(0)};
    if(url===resolveRuntime30GutenbergXmissionMirrorUrl(source,"8")){
     const bytes=new TextEncoder().encode(body);
     return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>bytes.buffer};
    }
    return {ok:false,status:404,url,headers:{get:()=>null},arrayBuffer:async()=>new ArrayBuffer(0)};
   },
   onProgress:event=>events.push(event)
  });
  assert.equal(payload.sourceUrl,resolveRuntime30GutenbergXmissionMirrorUrl(source,"8"));
  assert.equal(payload.acquisitionRoute,"project-gutenberg-xmission-legacy-text-mirror");
  assert.ok(calls.includes(resolveRuntime30GutenbergXmissionMirrorUrl(source,"0")));
  assert.ok(calls.includes(resolveRuntime30GutenbergXmissionMirrorUrl(source,"8")));
  assert.ok(events.some(event=>event.event==="gutenberg-https-mirror-file-not-found"&&event.mirror==="xmission-main"));
  assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,payload.text),{
   title:"Povești",author:"Ioan Slavici",language:"Romanian",ebookId:62916
  });
});
test("public corpus host requests can be serialized without overlapping downloads",async()=>{
 const queue=createRuntime30SerialQueue();
 let active=0,maximum=0;
 const results=await Promise.all(Array.from({length:6},(_,index)=>queue(async()=>{
  active++;
  maximum=Math.max(maximum,active);
  await new Promise(resolve=>setTimeout(resolve,2));
  active--;
  return index;
 })));
 assert.equal(maximum,1);
 assert.deepEqual(results,[0,1,2,3,4,5]);
});

test("keyed mirror queues serialize each host but allow independent mirrors to progress together",async()=>{
 const queue=createRuntime30KeyedSerialQueue();
 const activeByHost=new Map();
 const maxByHost=new Map();
 let differentHostsOverlapped=false;
 let totalActive=0;
 const task=(host,delay)=>queue(host,async()=>{
  const active=(activeByHost.get(host)??0)+1;
  activeByHost.set(host,active);
  maxByHost.set(host,Math.max(maxByHost.get(host)??0,active));
  totalActive++;
  if(totalActive>1&&new Set([...activeByHost].filter(([,count])=>count>0).map(([key])=>key)).size>1){
   differentHostsOverlapped=true;
  }
  await new Promise(resolve=>setTimeout(resolve,delay));
  activeByHost.set(host,activeByHost.get(host)-1);
  totalActive--;
  return host;
 });
 const results=await Promise.all([
  task("rsync:ibiblio",12),
  task("rsync:ibiblio",2),
  task("rsync:mirrorservice",8),
  task("https:mirror.cs.odu.edu",4),
 ]);
 assert.deepEqual(results,["rsync:ibiblio","rsync:ibiblio","rsync:mirrorservice","https:mirror.cs.odu.edu"]);
 assert.equal(maxByHost.get("rsync:ibiblio"),1,"a mirror must never receive overlapping acquisitions");
 assert.equal(maxByHost.get("rsync:mirrorservice"),1);
 assert.equal(maxByHost.get("https:mirror.cs.odu.edu"),1);
 assert.equal(differentHostsOverlapped,true,"independent hosts should not wait behind one global queue");
});

test("Gutenberg rsync acquisitions share one active request per mirror across books",async()=>{
 const sources=[
  registry.sources.find(source=>source.sourceId==="project-gutenberg-da-hans-raaskov-41956"),
  registry.sources.find(source=>source.sourceId==="project-gutenberg-da-det-graa-hus-12987"),
 ];
 assert.ok(sources.every(Boolean));
 let active=0,maximum=0;
 const results=await Promise.all(sources.map(source=>fetchRuntime30GutenbergRsyncSource(source,{
  runtime30GutenbergRsyncImpl:async request=>{
   assert.equal(request.mirror,"ibiblio");
   active++;
   maximum=Math.max(maximum,active);
   await new Promise(resolve=>setTimeout(resolve,8));
   active--;
   return {
    bytes:new TextEncoder().encode("pinned fixture bytes"),
    filename:"pg"+source.ebookId+".txt",
   };
  },
 })));
 assert.equal(results.length,2);
 assert.equal(maximum,1,"parallel books must be serialized only while using the same rsync host");
 assert.ok(results.every(result=>result.mirror==="ibiblio"));
});

test("OCR subprocesses preserve cancellation, bound runtime and cap per-page Tesseract CPU threads",async()=>{
 let captured;
 const controller=new AbortController();
 const result=await runRuntime30OcrCommand("tesseract",["--version"],{
  encoding:"utf8",signal:controller.signal,env:{RUNTIME30_OCR_TEST_FLAG:"preserved",OMP_THREAD_LIMIT:"8"}
 },async(command,args,options)=>{
  captured={command,args,options};
  return {stdout:"tesseract 5.3.0",stderr:""};
 });
 assert.equal(result.stdout,"tesseract 5.3.0");
 assert.equal(captured.command,"tesseract");
 assert.equal(captured.options.signal,controller.signal,"every OCR subprocess must remain cancellable by the acquisition signal");
 assert.equal(captured.options.env.OMP_THREAD_LIMIT,"1","page workers must not each create a multi-threaded Tesseract pool");
 assert.equal(captured.options.env.RUNTIME30_OCR_TEST_FLAG,"preserved","caller environment settings must remain available");
 assert.equal(RUNTIME30_OCR_COMMAND_TIMEOUT_MS,900_000,"large scanned books receive a bounded fifteen-minute OCR window");
 assert.equal(captured.options.timeout,RUNTIME30_OCR_COMMAND_TIMEOUT_MS);
 assert.equal(captured.options.killSignal,"SIGKILL");

 let nonOcr;
 await runRuntime30OcrCommand("pdfinfo",["-v"],{encoding:"utf8",env:{RUNTIME30_TOOL_TEST_FLAG:"unchanged"}},async(command,args,options)=>{
  nonOcr={command,args,options};
  return {stdout:"pdfinfo version test",stderr:""};
 });
 assert.equal(nonOcr.command,"pdfinfo");
 assert.deepEqual(nonOcr.options.env,{RUNTIME30_TOOL_TEST_FLAG:"unchanged"},"non-Tesseract tools must keep their original environment");

 await assert.rejects(()=>runRuntime30OcrCommand("tesseract",["cancelled"],{signal:controller.signal},async()=>{
  throw Object.assign(new Error("process aborted"),{name:"AbortError",code:"ABORT_ERR"});
 }),{code:"SOURCE_ACQUISITION_ABORTED"});
 await assert.rejects(()=>runRuntime30OcrCommand("tesseract",["hung"],{},async()=>{
  throw Object.assign(new Error("process timed out"),{code:"ETIMEDOUT",killed:true});
 }),{code:"SOURCE_OCR_TIMEOUT"});
});

test("Indonesian OCR processes two pages concurrently and reconstructs text in source order",async()=>{
 assert.equal(RUNTIME30_INDONESIAN_OCR_PAGE_WORKERS,2);
 const images=["page-1.jpg","page-2.jpg","page-3.jpg","page-4.jpg","page-5.jpg"];
 const delays=[25,2,12,1,5];
 let active=0,maximum=0;
 const started=[],completed=[];
 const text=await runRuntime30IndonesianOcrPagesWithConcurrency(
  images,
  async(image,index,signal)=>{
   assert.equal(signal.aborted,false);
   started.push(image);
   active++;
   maximum=Math.max(maximum,active);
   try{
    await new Promise(resolve=>setTimeout(resolve,delays[index]));
    return "recognized-"+(index+1);
   }finally{active--;}
  },
  {
   pageFrom:7,
   onPageStarted:event=>assert.ok(event.pageNumber>=7&&event.pageNumber<=11),
   onPageCompleted:event=>completed.push(event)
  }
 );
 assert.equal(maximum,2,"each document must use two Tesseract page workers, never more");
 assert.equal(started.length,5);
 assert.deepEqual(text,[
  "recognized-1","recognized-2","recognized-3","recognized-4","recognized-5"
 ]);
 assert.equal(completed.length,5);
 assert.deepEqual(completed.map(event=>event.pageNumber).sort((a,b)=>a-b),[7,8,9,10,11]);
 assert.deepEqual(completed.map(event=>event.completedPages).sort((a,b)=>a-b),[1,2,3,4,5]);
 assert.equal(Object.isFrozen(text),true);
});

test("Indonesian OCR page pool stops scheduling after one page fails and cancels active peers",async()=>{
 const started=[];
 const failure=Object.assign(new Error("Tesseract page checksum mismatch"),{code:"SOURCE_HASH_MISMATCH"});
 await assert.rejects(
  ()=>runRuntime30IndonesianOcrPagesWithConcurrency(
   ["page-1.jpg","page-2.jpg","page-3.jpg","page-4.jpg"],
   async(_image,index,signal)=>{
    started.push(index);
    if(index===0){
     await new Promise(resolve=>setTimeout(resolve,5));
     throw failure;
    }
    await new Promise(resolve=>{
     if(signal.aborted){resolve();return;}
     signal.addEventListener("abort",resolve,{once:true});
    });
    throw runtime30OcrAbortErrorForTest();
   }
  ),
  error=>error===failure
 );
 assert.deepEqual(started,[0,1],"the two active workers are the only pages scheduled before failure");
});

test("Indonesian OCR page pool propagates caller cancellation and does not return partial pages",async()=>{
 const controller=new AbortController();
 let started=0;
 const work=runRuntime30IndonesianOcrPagesWithConcurrency(
  ["page-1.jpg","page-2.jpg","page-3.jpg"],
  async(_image,_index,signal)=>{
   started++;
   await new Promise(resolve=>{
    if(signal.aborted){resolve();return;}
    signal.addEventListener("abort",resolve,{once:true});
   });
   throw Object.assign(new Error("page process cancelled"),{code:"SOURCE_ACQUISITION_ABORTED"});
  },
  {signal:controller.signal}
 );
 await new Promise(resolve=>setImmediate(resolve));
 controller.abort();
 await assert.rejects(work,{code:"SOURCE_ACQUISITION_ABORTED"});
 assert.equal(started,2,"caller cancellation must stop additional page scheduling");
});

test("cancels a queued Indonesian OCR document immediately without blocking later FIFO work",async()=>{
 const firstController=new AbortController();
 let releaseFirst,releaseSecond,releaseFourth,fourthStarted;
 const fourthHasStarted=new Promise(resolve=>{fourthStarted=resolve;});
 const first=withRuntime30IndonesianOcrSlot(undefined,()=>new Promise(resolve=>{releaseFirst=resolve;}));
 const second=withRuntime30IndonesianOcrSlot(undefined,()=>new Promise(resolve=>{releaseSecond=resolve;}));
 const cancelled=withRuntime30IndonesianOcrSlot(firstController.signal,async()=>assert.fail("cancelled queued OCR must not start"));
 const fourth=withRuntime30IndonesianOcrSlot(undefined,()=>{fourthStarted();return new Promise(resolve=>{releaseFourth=resolve;});});
 await new Promise(resolve=>setImmediate(resolve));
 firstController.abort();
 await assert.rejects(()=>cancelled,{code:"SOURCE_ACQUISITION_ABORTED"});
 releaseFirst();
 await fourthHasStarted;
 releaseSecond();
 releaseFourth();
 await Promise.all([first,second,fourth]);
});

test("runs two Indonesian OCR documents concurrently with one page worker per document",async()=>{
 let active=0,maximum=0,releaseFirst,releaseSecond,releaseThird,thirdStarted;
 const order=[];
 const thirdHasStarted=new Promise(resolve=>{thirdStarted=resolve;});
 const first=withRuntime30IndonesianOcrSlot(undefined,async()=>{
  active++;maximum=Math.max(maximum,active);order.push("first-start");
  await new Promise(resolve=>{releaseFirst=resolve;});
  order.push("first-end");active--;
 });
 const second=withRuntime30IndonesianOcrSlot(undefined,async()=>{
  active++;maximum=Math.max(maximum,active);order.push("second-start");
  await new Promise(resolve=>{releaseSecond=resolve;});
  order.push("second-end");active--;
 });
 const third=withRuntime30IndonesianOcrSlot(undefined,async()=>{
  active++;maximum=Math.max(maximum,active);order.push("third-start");thirdStarted();
  await new Promise(resolve=>{releaseThird=resolve;});
  order.push("third-end");active--;
 });
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(maximum,2,"two OCR documents may run at once; each uses one Tesseract worker to limit memory pressure");
 assert.deepEqual(order,["first-start","second-start"]);
 releaseFirst();
 await thirdHasStarted;
 assert.equal(maximum,2,"the queued document receives the released slot without exceeding the cap");
 releaseSecond();releaseThird();
 await Promise.all([first,second,third]);
 assert.deepEqual(order,["first-start","second-start","first-end","third-start","second-end","third-end"]);
 await assert.rejects(()=>withRuntime30IndonesianOcrSlot({aborted:true},async()=>assert.fail("cancelled OCR worker must not start")),{code:"SOURCE_ACQUISITION_ABORTED"});
});

test("approved corpus downloads retry transient server errors with bounded backoff",async()=>{
 let calls=0;const delays=[];
 const bytes=await getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","fixture",100,{
  fetchImpl:async()=>{calls++;return calls<3?{ok:false,status:503}:{ok:true,status:200,url:"https://raw.githubusercontent.com/owner/repo/file.txt",arrayBuffer:async()=>new TextEncoder().encode("approved text").buffer};},
  sleepImpl:async milliseconds=>delays.push(milliseconds)
 });
 assert.equal(new TextDecoder().decode(bytes),"approved text");
 assert.equal(calls,3);
 assert.deepEqual(delays,[250,500]);
});

test("aborts a pending transient-retry wait immediately when the acquisition is cancelled",async()=>{
 const controller=new AbortController();
 let notifySleepStarted;
 const sleepStarted=new Promise(resolve=>{notifySleepStarted=resolve;});
 const pending=getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","cancelled retry fixture",100,{
  signal:controller.signal,
  fetchImpl:async()=>({ok:false,status:503}),
  sleepImpl:async(milliseconds,signal)=>{
   notifySleepStarted({milliseconds,signal});
   await new Promise((resolve,reject)=>{
    if(signal?.aborted){
     reject(Object.assign(new Error("cancelled"),{code:"SOURCE_ACQUISITION_ABORTED"}));
     return;
    }
    signal?.addEventListener("abort",()=>reject(
     Object.assign(new Error("cancelled"),{code:"SOURCE_ACQUISITION_ABORTED"})
    ),{once:true});
   });
  }
 });
 const waiting=await sleepStarted;
 assert.equal(waiting.milliseconds,250);
 assert.equal(waiting.signal,controller.signal);
 controller.abort();
 await assert.rejects(pending,error=>error?.code==="SOURCE_ACQUISITION_ABORTED");
});

test("bounds and parses Retry-After delta-seconds and HTTP-date values",()=>{
 const now=Date.parse("2026-12-08T00:00:00.000Z");
 assert.equal(resolveRetryAfterMilliseconds("2",now),2000);
 assert.equal(resolveRetryAfterMilliseconds("Tue, 08 Dec 2026 00:00:05 GMT",now),5000);
 assert.equal(resolveRetryAfterMilliseconds("120",now),60000);
 assert.equal(resolveRetryAfterMilliseconds("-1",now),null);
 assert.equal(resolveRetryAfterMilliseconds("+1",now),null);
 assert.equal(resolveRetryAfterMilliseconds("-0.5",now),null);
 assert.equal(resolveRetryAfterMilliseconds("not-a-date",now),null);
 assert.equal(resolveRetryAfterMilliseconds("0",now),0);
});

test("invalid signed Retry-After values use the bounded exponential fallback",async()=>{
 let calls=0;const delays=[];
 await getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","invalid retry-after fixture",100,{
  fetchImpl:async()=>{
   calls++;
   return calls===1
    ?{ok:false,status:429,headers:{get:name=>name==="retry-after"?"-1":null}}
    :{ok:true,status:200,url:"https://raw.githubusercontent.com/owner/repo/file.txt",arrayBuffer:async()=>new TextEncoder().encode("approved text").buffer};
  },
  sleepImpl:async milliseconds=>delays.push(milliseconds)
 });
 assert.equal(calls,2);
 assert.deepEqual(delays,[250]);
});

test("transient HTTP retries honor Retry-After but retain bounded fallback backoff",async()=>{
 let calls=0;const delays=[];
 const bytes=await getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","retry-after fixture",100,{
  fetchImpl:async()=>{
   calls++;
   return calls===1
    ?{ok:false,status:429,headers:{get:name=>name==="retry-after"?"3":null}}
    :{ok:true,status:200,url:"https://raw.githubusercontent.com/owner/repo/file.txt",arrayBuffer:async()=>new TextEncoder().encode("approved text").buffer};
  },
  sleepImpl:async milliseconds=>delays.push(milliseconds)
 });
 assert.equal(new TextDecoder().decode(bytes),"approved text");
 assert.equal(calls,2);
 assert.deepEqual(delays,[3000]);
});

test("approved corpus downloads do not retry permanent HTTP failures",async()=>{
 let calls=0;
 await assert.rejects(()=>getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","fixture",100,{
  fetchImpl:async()=>{calls++;return {ok:false,status:404};},
  sleepImpl:async()=>{throw new Error("must not sleep for a permanent 404");}
 }),{code:"SOURCE_HTTP_404"});
 assert.equal(calls,1);
});

test("Wikimedia curl fallback retries transient HTTP errors without relaxing HTTPS, host or byte limits",()=>{
 const args=createWikimediaCurlArguments("https://upload.wikimedia.org/wikipedia/commons/3/33/Si_Djamin_dan_si_Djohan.pdf","/tmp/runtime30-source.pdf",12*1024*1024);
 assert.ok(args.includes("--retry"));
 assert.equal(args[args.indexOf("--retry")+1],"6");
 assert.equal(args[args.indexOf("--retry-delay")+1],"2");
 assert.equal(args[args.indexOf("--retry-max-time")+1],"180");
 assert.equal(args[args.indexOf("--max-filesize")+1],String(12*1024*1024));
 assert.equal(args[args.indexOf("--proto")+1],"=https");
 assert.equal(args[args.indexOf("--proto-redir")+1],"=https");
 assert.equal(args.at(-1),"https://upload.wikimedia.org/wikipedia/commons/3/33/Si_Djamin_dan_si_Djohan.pdf");
 const largeArgs=createWikimediaCurlArguments("https://upload.wikimedia.org/wikipedia/commons/d/d0/Hidoep.pdf","/tmp/runtime30-large.pdf",60*1024*1024);
 assert.equal(largeArgs[largeArgs.indexOf("--max-time")+1],"120");
 assert.equal(largeArgs[largeArgs.indexOf("--retry-max-time")+1],"600");
 assert.throws(()=>createWikimediaCurlArguments("https://example.org/scan.pdf","/tmp/source.pdf",100),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 assert.throws(()=>createWikimediaCurlArguments("https://upload.wikimedia.org/scan.pdf","",100),{code:"SOURCE_ARGUMENT_INVALID"});
});

test("Project Gutenberg curl fallback is pinned to ODU, Waterloo, PGLAF and canonical Gutenberg HTTPS paths",()=>{
  const odu="https://mirror.cs.odu.edu/gutenberg/3/4/1/6/34169/34169-0.txt";
  const args=createRuntime30GutenbergMirrorCurlArguments(odu,"/tmp/runtime30-pg.txt",12*1024*1024);
  assert.equal(args[args.indexOf("--max-time")+1],"30");
  assert.equal(args[args.indexOf("--retry")+1],"3");
  assert.ok(args.includes("--retry-connrefused"));
  assert.ok(!args.includes("--retry-all-errors"));
  assert.equal(args[args.indexOf("--retry-delay")+1],"1");
  assert.equal(args[args.indexOf("--retry-max-time")+1],"90");
  assert.equal(args[args.indexOf("--max-filesize")+1],String(12*1024*1024));
  assert.equal(args[args.indexOf("--proto")+1],"=https");
  assert.equal(args[args.indexOf("--proto-redir")+1],"=https");
  assert.equal(args.at(-1),odu);
  const waterloo="https://mirror.csclub.uwaterloo.ca/gutenberg/3/4/1/6/34169/34169-0.txt";
  assert.equal(createRuntime30GutenbergMirrorCurlArguments(waterloo,"/tmp/runtime30-pg.txt",1024).at(-1),waterloo);
  const xmission0="https://mirrors.xmission.com/gutenberg/1/2/9/8/12987/12987-0.txt";
  const xmission8="https://mirrors.xmission.com/gutenberg/1/2/9/8/12987/12987-8.txt";
  assert.equal(createRuntime30GutenbergMirrorCurlArguments(xmission0,"/tmp/runtime30-pg.txt",1024).at(-1),xmission0);
  assert.equal(createRuntime30GutenbergMirrorCurlArguments(xmission8,"/tmp/runtime30-pg.txt",1024).at(-1),xmission8);
  const pglaf="https://gutenberg.pglaf.org/cache/epub/62916/pg62916.txt";
  assert.equal(createRuntime30GutenbergMirrorCurlArguments(pglaf,"/tmp/runtime30-pg.txt",1024).at(-1),pglaf);
  const canonical="https://www.gutenberg.org/cache/epub/12987/pg12987.txt";
  assert.equal(createRuntime30GutenbergMirrorCurlArguments(canonical,"/tmp/runtime30-pg.txt",1024).at(-1),canonical);
  assert.throws(()=>createRuntime30GutenbergMirrorCurlArguments("https://www.gutenberg.org/cache/epub/12987/pg1.txt","/tmp/a",100),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
  assert.throws(()=>createRuntime30GutenbergMirrorCurlArguments("https://example.org/cache/epub/34169/pg34169.txt","/tmp/a",100),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
  assert.throws(()=>createRuntime30GutenbergMirrorCurlArguments("https://mirror.cs.odu.edu/cache/epub/34169/pg1.txt","/tmp/a",100),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
  assert.throws(()=>createRuntime30GutenbergMirrorCurlArguments("https://mirror.cs.odu.edu/gutenberg/3/4/1/7/34169/34169-0.txt","/tmp/a",100),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
  assert.throws(()=>createRuntime30GutenbergMirrorCurlArguments("https://mirror.cs.odu.edu/gutenberg/3/4/1/6/34169/1-8.txt","/tmp/a",100),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
  assert.throws(()=>createRuntime30GutenbergMirrorCurlArguments("https://mirror.csclub.uwaterloo.ca/gutenberg/3/4/1/7/34169/34169-0.txt","/tmp/a",100),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
  assert.throws(()=>createRuntime30GutenbergMirrorCurlArguments("https://mirrors.xmission.com/gutenberg/1/2/9/7/12987/12987-0.txt","/tmp/a",100),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
  assert.throws(()=>createRuntime30GutenbergMirrorCurlArguments("https://mirrors.xmission.com/cache/epub/12987/pg12987.txt","/tmp/a",100),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
  assert.throws(()=>createRuntime30GutenbergMirrorCurlArguments("https://mirror.csclub.uwaterloo.ca/gutenberg/3/4/1/6/34169/1-0.txt","/tmp/a",100),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
  assert.throws(()=>createRuntime30GutenbergMirrorCurlArguments(odu,"","100"),{code:"SOURCE_ARGUMENT_INVALID"});
});

test("Project Gutenberg mirrors use HTTPS-only curl after bounded Node fetch network failure",async()=>{
 const url="https://mirror.cs.odu.edu/gutenberg/3/4/1/6/34169/34169-0.txt";
 let fetchCalls=0,curlCalls=0;
 const bytes=await getBytes(url,"Gutenberg mirror fixture",1024,{
  fetchImpl:async()=>{fetchCalls++;throw new TypeError("temporary TLS failure");},
  sleepImpl:async()=>{},
  runtime30GutenbergCurlImpl:async(requestUrl,maxBytes)=>{
   curlCalls++;
   assert.equal(requestUrl,url);
   assert.equal(maxBytes,1024);
   return {bytes:new TextEncoder().encode("gutenberg text"),finalUrl:url};
  }
 });
 assert.equal(fetchCalls,8,"the shared byte fetcher uses its default eight-attempt network bound");
 assert.equal(curlCalls,1);
 assert.equal(new TextDecoder().decode(bytes),"gutenberg text");
});

test("canonical Project Gutenberg text uses bounded HTTPS-only curl after Node fetch network failure",async()=>{
 const url="https://www.gutenberg.org/cache/epub/12987/pg12987.txt";
 let fetchCalls=0,curlCalls=0;
 const bytes=await getBytes(url,"canonical Gutenberg fixture",1024,{
  fetchImpl:async()=>{fetchCalls++;throw new TypeError("temporary TLS failure");},
  sleepImpl:async()=>{},
  runtime30GutenbergCurlImpl:async(requestUrl,maxBytes)=>{
   curlCalls++;
   assert.equal(requestUrl,url);
   assert.equal(maxBytes,1024);
   return {bytes:new TextEncoder().encode("canonical Gutenberg text"),finalUrl:url};
  }
 });
 assert.equal(fetchCalls,8);
 assert.equal(curlCalls,1);
 assert.equal(new TextDecoder().decode(bytes),"canonical Gutenberg text");
});

test("Project Gutenberg curl fallback rejects mirror redirects that change the ebook ID or host",async()=>{
 const url="https://mirror.cs.odu.edu/gutenberg/3/4/1/6/34169/34169-0.txt";
 await assert.rejects(()=>getBytes(url,"Gutenberg mirror fixture",1024,{
  fetchImpl:async()=>{throw new TypeError("temporary network failure");},
  sleepImpl:async()=>{},
  runtime30GutenbergCurlImpl:async()=>({
   bytes:new TextEncoder().encode("not accepted"),
   finalUrl:"https://gutenberg.pglaf.org/cache/epub/1/pg1.txt"
  })
 }),{code:"SOURCE_REDIRECT_INVALID"});
});

test("Stefanyk author authority permits only its exact owner-approved Encyclopedia of Ukraine URL",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-uk-zlodii-klenovi-lystky-1928");
 assert.ok(source);
 let requested="";
 const bytes=await getBytes(source.authorProofUrl,"Stefanyk author authority proof",1024,{
  fetchImpl:async url=>{
   requested=url;
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode("Vasyl Stefanyk 1936-12-07").buffer};
  }
 });
 assert.equal(requested,source.authorProofUrl);
 assert.match(new TextDecoder().decode(bytes),/Vasyl Stefanyk/u);
 await assert.rejects(()=>getBytes(
  "https://www.encyclopediaofukraine.com/display.asp?linkpath=pagesS%5CT%5COtherPerson",
  "unapproved Encyclopedia of Ukraine URL",1024,{
   fetchImpl:async()=>{throw new Error("must not reach the network");}
  }
 ),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
});

test("Stefanyk edition proof permits only its exact owner-approved Ukrainian Wikisource index URL",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-uk-zlodii-klenovi-lystky-1928");
 assert.ok(source);
 let requested="";
 const bytes=await getBytes(source.editionProofUrl,"Stefanyk edition index proof",1024,{
  fetchImpl:async url=>{
   requested=url;
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode("Індекс: Стефаник 1928").buffer};
  }
 });
 assert.equal(requested,source.editionProofUrl);
 assert.match(new TextDecoder().decode(bytes),/Стефаник/u);
 await assert.rejects(()=>getBytes(
  "https://uk.wikisource.org/wiki/Інший_індекс",
  "unapproved Ukrainian Wikisource URL",1024,{
   fetchImpl:async()=>{throw new Error("must not reach the network");}
  }
 ),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
});

test("Stefanyk Ukrainian statutory proof permits only the exact primary-law URL",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-uk-zlodii-klenovi-lystky-1928");
 assert.ok(source);
 let requested="";
 const bytes=await getBytes(source.lawProofUrl,"Stefanyk Ukrainian copyright statute proof",1024,{
  fetchImpl:async url=>{
   requested=url;
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>new TextEncoder().encode("Стаття 31 строк чинності майнових прав 70 років").buffer};
  }
 });
 assert.equal(requested,source.lawProofUrl);
 assert.match(new TextDecoder().decode(bytes),/Стаття 31/u);
 await assert.rejects(()=>getBytes(
  "https://data.rada.gov.ua/ogd/zak/perv/text/other-law.htm",
  "unapproved Ukrainian statutory URL",1024,{
   fetchImpl:async()=>{throw new Error("must not reach the network");}
  }
 ),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
});

test("Tamil and Thai Commons proof URLs use their canonical file names",()=>{
 const tamil=registry.sources.find(item=>item.sourceId==="commons-ta-panchathanthiram-1898");
 const thai=registry.sources.find(item=>item.sourceId==="commons-th-private-international-law-1936");
 assert.ok(tamil&&thai);
 const sourceFileName=source=>decodeURIComponent(new URL(source.sourceUrl).pathname.split("/").pop());
 const proofFileName=source=>decodeURIComponent(new URL(source.rightsProofUrl).pathname.split("/").pop()).replace(/^File:/u,"");
 assert.equal(proofFileName(tamil),sourceFileName(tamil));
 assert.equal(proofFileName(thai),sourceFileName(thai));
 assert.equal(thai.sourceUrl,"https://upload.wikimedia.org/wikipedia/commons/f/ff/%E0%B8%84%E0%B8%94%E0%B8%B5%E0%B8%9A%E0%B8%B8%E0%B8%84_-_%E0%B8%AA%E0%B8%B4%E0%B8%97%E0%B8%98%E0%B8%B4_%E0%B8%AE%E0%B8%B8%E0%B8%99%E0%B8%95%E0%B8%A3%E0%B8%B0%E0%B8%81%E0%B8%B9%E0%B8%A5_-_%E0%B9%92%E0%B9%94%E0%B7%97%E0%B9%99.pdf");
});

test("approved Tamil and Thai Commons scans use pinned-host curl after an upstream 404",async()=>{
 for(const sourceId of ["commons-ta-panchathanthiram-1898","commons-th-private-international-law-1936"]){
  const source=registry.sources.find(item=>item.sourceId===sourceId);
  assert.ok(source);
  let fetchCalls=0,curlCalls=0;
  const bytes=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,{
   fetchImpl:async url=>{
    fetchCalls++;
    return {ok:false,status:404,url,headers:{get:()=>null}};
   },
   wikimediaCurlImpl:async(url,maxBytes)=>{
    curlCalls++;
    assert.equal(url,source.sourceUrl);
    assert.equal(maxBytes,source.maxBytes);
    return {bytes:new TextEncoder().encode("%PDF-1.4"),finalUrl:url};
   }
  });
  assert.equal(fetchCalls,1,"a pinned 404 proceeds directly to the bounded curl fallback");
  assert.equal(curlCalls,1);
  assert.equal(new TextDecoder().decode(bytes),"%PDF-1.4");
 }
});

test("Wikimedia 404 fallback is not enabled for unpinned source labels",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ta-panchathanthiram-1898");
 assert.ok(source);
 let curlCalls=0;
 await assert.rejects(()=>getBytes(source.sourceUrl,"unapproved-source-label",source.maxBytes,{
  fetchImpl:async url=>({ok:false,status:404,url,headers:{get:()=>null}}),
  wikimediaCurlImpl:async url=>{curlCalls++;return {bytes:new TextEncoder().encode("%PDF-1.4"),finalUrl:url};}
 }),{code:"SOURCE_HTTP_404"});
 assert.equal(curlCalls,0);
});

test("Wikimedia upload hands an explicit HTTP 429 to the bounded pinned-host curl fallback",async()=>{
 let fetchCalls=0,curlCalls=0;
 const sourceUrl="https://upload.wikimedia.org/wikipedia/commons/3/33/Si_Djamin_dan_si_Djohan.pdf";
 const bytes=new TextEncoder().encode("%PDF-1.4 rate-limited fixture");
 const result=await getBytes(sourceUrl,"commons-id-si-djamin-dan-si-djohan-1918",100,{
  fetchImpl:async url=>{
   fetchCalls++;
   return {ok:false,status:429,url,headers:{get:name=>name==="retry-after"?"60":null}};
  },
  wikimediaCurlImpl:async(url,maxBytes)=>{
   curlCalls++;
   assert.equal(url,sourceUrl);
   assert.equal(maxBytes,100);
   return {bytes,finalUrl:sourceUrl};
  }
 });
 assert.equal(fetchCalls,1,"a Wikimedia rate limit must not consume the remaining Node fetch retry window");
 assert.equal(curlCalls,1);
 assert.deepEqual([...result],[...bytes]);
});

test("Wikimedia HTTP 403 is not bypassed by the curl fallback",async()=>{
 let curlCalls=0;
 await assert.rejects(()=>getBytes(
  "https://upload.wikimedia.org/wikipedia/commons/3/33/Si_Djamin_dan_si_Djohan.pdf",
  "commons-id-si-djamin-dan-si-djohan-1918",100,{
   fetchImpl:async url=>({ok:false,status:403,url,headers:{get:()=>null}}),
   wikimediaCurlImpl:async url=>{curlCalls++;return {bytes:new TextEncoder().encode("%PDF-1.4"),finalUrl:url};}
  }
 ),{code:"SOURCE_HTTP_403"});
 assert.equal(curlCalls,0);
});

test("Wikimedia upload uses bounded HTTPS-only fallback after Node fetch network errors",async()=>{
 let calls=0,curlCalls=0;
 const bytes=await getBytes("https://upload.wikimedia.org/wikipedia/commons/3/33/Si_Djamin_dan_si_Djohan.pdf","Indonesian scan",100,{
  fetchImpl:async()=>{calls++;throw new TypeError("fetch failed");},
  sleepImpl:async()=>{},
  wikimediaCurlImpl:async(url,max)=>{curlCalls++;assert.equal(max,100);return {bytes:new TextEncoder().encode("%PDF-1.4"),finalUrl:url};}
 });
 assert.equal(calls,8,"Wikimedia network fallback uses all eight bounded fetch attempts before curl");
 assert.equal(curlCalls,1);
 assert.equal(new TextDecoder().decode(bytes),"%PDF-1.4");
});

test("Wikimedia fallback rejects redirects outside the pinned upload host",async()=>{
 await assert.rejects(()=>getBytes("https://upload.wikimedia.org/wikipedia/commons/3/33/Si_Djamin_dan_si_Djohan.pdf","Indonesian scan",100,{
  fetchImpl:async()=>{throw new TypeError("fetch failed");},
  sleepImpl:async()=>{},
  wikimediaCurlImpl:async()=>({bytes:new TextEncoder().encode("%PDF-1.4"),finalUrl:"https://example.org/scan.pdf"})
 }),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
});

test("Urdu Asbab transport fallback is source-ID-bound and preserves the original byte-verification gate",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ur-asbab-e-baghawat-e-hind-1864");
 assert.ok(source);
 const fallback="https://www.urduchannel.in/wp-content/uploads/2018/09/Asbab-e-Baghawat-e-Hind.pdf";
 const bytes=new Uint8Array([0x25,0x50,0x44,0x46,0x2d,0x31,0x2e,0x34]);
 const body=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 const requests=[];let curlCalls=0;
 const result=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,{
  maxAttempts:1,
  fetchImpl:async url=>{
   requests.push(url);
   if(url===source.sourceUrl)throw new TypeError("pinned Wikimedia upload unavailable");
   assert.equal(url,fallback);
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>body};
  },
  wikimediaCurlImpl:async()=>{curlCalls++;throw new Error("Wikimedia curl transport unavailable");}
 });
 assert.deepEqual([...result],[...bytes]);
 assert.equal(curlCalls,1);
 assert.deepEqual(requests,[source.sourceUrl,fallback]);
 assert.throws(()=>verifyRuntime30UrduPdfPins(source,result),{code:"SOURCE_FILE_HASH_MISMATCH"},
  "transport fallback bytes still pass through the canonical Commons SHA-1/size pin");
});

test("Deewan Internet Archive fallback permits only its pinned IA storage path and rejects other item redirects",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ur-deewan-e-muneer-1847");
 assert.ok(source);
 const fallback="https://archive.org/download/in.ernet.dli.2015.398193/2015.398193.Deewan-E-Muneer.pdf";
 const storage="https://ia801504.us.archive.org/9/items/in.ernet.dli.2015.398193/2015.398193.Deewan-E-Muneer.pdf";
 const bytes=new Uint8Array([0x25,0x50,0x44,0x46,0x2d,0x31,0x2e,0x34]);
 const body=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 const requests=[];
 const result=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,{
  maxAttempts:1,
  fetchImpl:async url=>{
   requests.push(url);
   if(url===source.sourceUrl)throw new TypeError("pinned Wikimedia upload unavailable");
   if(url===fallback)return {ok:false,status:302,url,headers:{get:name=>name==="location"?storage:null}};
   assert.equal(url,storage);
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>body};
  },
  wikimediaCurlImpl:async()=>{throw new Error("Wikimedia curl transport unavailable");}
 });
 assert.deepEqual([...result],[...bytes]);
 assert.deepEqual(requests,[source.sourceUrl,fallback,storage]);
 await assert.rejects(()=>getBytes(source.sourceUrl,source.sourceId,source.maxBytes,{
  maxAttempts:1,
  fetchImpl:async url=>{
   if(url===source.sourceUrl)throw new TypeError("pinned Wikimedia upload unavailable");
   if(url===fallback)return {ok:false,status:302,url,headers:{get:name=>name==="location"?"https://ia801504.us.archive.org/9/items/another.book/another.pdf":null}};
   throw new Error("unexpected request");
  },
  wikimediaCurlImpl:async()=>{throw new Error("Wikimedia curl transport unavailable");}
 }),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
});


test("Huqooq-e-Niswan Internet Archive fallback is exact-source and exact-file bounded",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ur-huqooq-e-niswan-1898");
 assert.ok(source);
 const fallback="https://archive.org/download/HuqooqENiswan/HuqooqENiswan.pdf";
 const storage="https://ia801503.us.archive.org/9/items/HuqooqENiswan/HuqooqENiswan.pdf";
 const bytes=new Uint8Array([0x25,0x50,0x44,0x46,0x2d,0x31,0x2e,0x34]);
 const body=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 const requests=[];
 const result=await getBytes(source.sourceUrl,source.sourceId,source.maxBytes,{
  maxAttempts:1,
  fetchImpl:async url=>{
   requests.push(url);
   if(url===source.sourceUrl)throw new TypeError("pinned Wikimedia upload unavailable");
   if(url===fallback)return {ok:false,status:302,url,headers:{get:name=>name==="location"?storage:null}};
   assert.equal(url,storage);
   return {ok:true,status:200,url,headers:{get:()=>null},arrayBuffer:async()=>body};
  },
  wikimediaCurlImpl:async()=>{throw new Error("Wikimedia curl transport unavailable");}
 });
 assert.deepEqual([...result],[...bytes]);
 assert.deepEqual(requests,[source.sourceUrl,fallback,storage]);
 assert.throws(()=>verifyRuntime30UrduPdfPins(source,result),{code:"SOURCE_FILE_HASH_MISMATCH"},
  "alternate transport bytes still pass through the canonical Commons SHA-1/size pin");
 await assert.rejects(()=>getBytes(source.sourceUrl,source.sourceId,source.maxBytes,{
  maxAttempts:1,
  fetchImpl:async url=>{
   if(url===source.sourceUrl)throw new TypeError("pinned Wikimedia upload unavailable");
   if(url===fallback)return {ok:false,status:302,url,headers:{get:name=>name==="location"?"https://ia801503.us.archive.org/9/items/another.item/another.pdf":null}};
   throw new Error("unexpected request");
  },
  wikimediaCurlImpl:async()=>{throw new Error("Wikimedia curl transport unavailable");}
 }),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
});

test("approved corpus downloads stop after eight bounded network failures",async()=>{
 let calls=0;const delays=[];
 const error=await getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","fixture",100,{
  fetchImpl:async()=>{calls++;throw new Error("temporary network outage");},
  sleepImpl:async milliseconds=>delays.push(milliseconds)
 }).then(()=>null,caught=>caught);
 assert.ok(error instanceof Error);
 assert.equal(error.code,"SOURCE_NETWORK_RETRIES_EXHAUSTED");
 assert.match(error.message,/after 8 bounded attempts/u);
 assert.doesNotMatch(error.message,/after 6 bounded attempts/u);
 assert.equal(calls,8);
 assert.deepEqual(delays,[500,1000,2000,4000,8000,10000,10000]);
});

test("extractors strip only metadata and transport markers",()=>{
 assert.equal(stripMarkdownFrontmatter("---\ntitle: x\n---\n# Chapter\nText."),"Chapter\nText.");
 assert.equal(stripProjectGutenberg("*** START OF THE PROJECT GUTENBERG EBOOK X ***\nStory.\n*** END OF THE PROJECT GUTENBERG EBOOK X ***"),"Story.");
 assert.throws(()=>stripProjectGutenberg("no markers"),{code:"SOURCE_FORMAT_INVALID"});
});
test("divides each language's corpus budget across its authorized sources",()=>{
 assert.equal(resolveRuntime30BalancedSourceSampleBudget(4000,2),2000);
 assert.equal(resolveRuntime30BalancedSourceSampleBudget(4000,4),1000);
 assert.equal(resolveRuntime30BalancedSourceSampleBudget(4000,15),267);
 assert.equal(resolveRuntime30BalancedSourceSampleBudget(20000,5),4000);
  assert.equal(resolveRuntime30BalancedSourceSampleBudget(24000,4),6000);
  const bengaliBudgetBefore=resolveRuntime30BalancedSourceSampleBudget(36000,43);
  const bengaliBudgetAfter=resolveRuntime30BalancedSourceSampleBudget(120000,43);
  assert.equal(bengaliBudgetBefore,838);
  assert.ok(Math.floor(bengaliBudgetBefore*0.75)<1000,"the previous 36k budget could not satisfy the per-work post-holdout floor");
  assert.equal(bengaliBudgetAfter,2791);
  assert.ok(Math.floor(bengaliBudgetAfter*0.75)>=1000,"the 120k budget leaves enough text in each sufficiently long work after its within-work holdout");
 assert.throws(()=>resolveRuntime30BalancedSourceSampleBudget(3999,4),{code:"INVALID_ARGUMENT"});
 assert.throws(()=>resolveRuntime30BalancedSourceSampleBudget(4000,0),{code:"INVALID_ARGUMENT"});
 const source="A😀漢字—".repeat(1000);
 const sample=sampleTextEvenly(source,267,16);
 assert.equal(Array.from(sample).length,267);
 assert.ok(sample.length>0);
});

test("36k default acquisition budget keeps training minimum after the observed Gutenberg source outage",async()=>{
 const languageCounts=new Map();
 for(const source of registry.sources)languageCounts.set(source.languageBase,(languageCounts.get(source.languageBase)??0)+1);
 const expected={da:{sources:6,perSource:6000,training:4500},el:{sources:6,perSource:6000,training:4500},ro:{sources:6,perSource:6000,training:4500}};
 for(const [language,values] of Object.entries(expected)){
  assert.equal(languageCounts.get(language),values.sources,language+" source registry count changed");
  const perSource=resolveRuntime30BalancedSourceSampleBudget(36000,languageCounts.get(language));
  assert.equal(perSource,values.perSource,language+" source budget changed");
  // The runtime holdout reserves every fourth block from each surviving training
  // work; 12 of 16 blocks (75%) remain available to the model trainer.
  assert.equal(Math.floor(perSource*12/16),values.training);
  assert.ok(Math.floor(perSource*12/16)>=4000,language+" must stay above MIN_CODE_POINTS even when only one approved source is trainable");
 }
});

test("Common Voice record sanitizer removes exact duplicates, contact details, URLs, IPs and control characters",()=>{
 const source=[
  "Duplicate phrase.",
  "Duplicate phrase.",
  "Call +1 (555) 123-4567 for help.",
  "Visit https://example.org/private",
  "The event begins on 2024-12-11.",
  "Contact person@example.org",
  "Server 192.0.2.10 is unavailable.",
  "Broken"+String.fromCodePoint(2)+"control character.",
  "مَرحبًا بالعالم — नमस्ते दुनिया."
 ].join("\r\n");
 const result=sanitizeRuntime30CommonVoiceSentenceCollector(source);
 assert.equal(result.text,"Duplicate phrase.\nThe event begins on 2024-12-11.\nمَرحبًا بالعالم — नमस्ते दुनिया.");
 assert.deepEqual(result.audit,{
  rawRecordCount:9,
  retainedRecords:3,
  emptyRecords:0,
  duplicateRecordsRemoved:1,
  sensitiveRecordsRemoved:4,
  controlRecordsRemoved:1
 });
});

test("Common Voice record sanitizer is stable for CRLF, NFC duplicates and blank lines",()=>{
 const composed="café — 世界.";
 const decomposed="cafe\u0301 — 世界.";
 const result=sanitizeRuntime30CommonVoiceSentenceCollector([composed,"",decomposed,"", "नमस्ते."].join("\r\n"));
 assert.equal(result.text,"café — 世界.\nनमस्ते.");
 assert.equal(result.audit.rawRecordCount,3);
 assert.equal(result.audit.retainedRecords,2);
 assert.equal(result.audit.duplicateRecordsRemoved,1);
 assert.equal(result.audit.emptyRecords,2);
});

test("Common Voice sentence sampling keeps whole line records and spreads selection across the full source",()=>{
 const sentences=Array.from({length:200},(_,index)=>"Record "+String(index).padStart(3,"0")+" — complete sentence with Unicode café 漢字.");
 const source=sentences.join("\r\n");
 const sample=sampleRuntime30SentenceLinesEvenly(source,1200,200);
 const chosen=sample.split("\n");
 assert.ok(chosen.length>1);
 assert.ok(Array.from(sample).length<=1200);
 assert.ok(Array.from(sample).length>=200);
 assert.ok(chosen.every(line=>sentences.includes(line)),"every selected record must be an unchanged source line");
 const indices=chosen.map(line=>sentences.indexOf(line));
 assert.deepEqual(indices,[...indices].sort((a,b)=>a-b),"source order must be preserved");
 assert.ok(indices[0]<25&&indices.at(-1)>175,"selection must cover the beginning and end of the lexically ordered source");
 const gaps=indices.slice(1).map((value,index)=>value-indices[index]);
 assert.ok(Math.max(...gaps)-Math.min(...gaps)<=2,"selection gaps must be close to uniform");
});

test("Common Voice sentence sampling fills uneven-length buckets without cutting sentence records",()=>{
 const sentences=Array.from({length:200},(_,index)=>index%10===0
  ?"Long record "+index+" "+("x".repeat(430))+"."
  :"Short record "+String(index).padStart(3,"0")+" remains a complete sentence.");
 const source=sentences.join("\n");
 const sample=sampleRuntime30SentenceLinesEvenly(source,1000,200);
 const selected=sample.split("\n");
 assert.ok(Array.from(sample).length>=200);
 assert.ok(Array.from(sample).length<=1000);
 assert.ok(selected.every(line=>sentences.includes(line)));
 const indices=selected.map(line=>sentences.indexOf(line));
 assert.ok(indices[0]<25&&indices.at(-1)>175);
 assert.deepEqual(indices,[...indices].sort((a,b)=>a-b));
});

test("Common Voice sentence sampling handles short files and rejects invalid budgets",()=>{
 const source=[" प्रथम वाक्य.","","第二句。","третє речення."].join("\n");
 assert.equal(sampleRuntime30SentenceLinesEvenly(source,100,10)," प्रथम वाक्य.\n第二句。\nтретє речення.");
 assert.throws(()=>sampleRuntime30SentenceLinesEvenly("sentence",100,101),{code:"INVALID_ARGUMENT"});
 assert.throws(()=>sampleRuntime30SentenceLinesEvenly("\n \n",100,10),{code:"SOURCE_TEXT_TOO_SHORT"});
});

test("sampling is bounded by Unicode code points and preserves real text only in memory",()=>{
 const value="あ🙂".repeat(5000),sample=sampleTextEvenly(value,4000);
 assert.equal(Array.from(sample).length,4000);
 assert.equal(Array.from(sampleTextEvenly(value,6000)).length,6000);
 assert.equal(sample.includes("あ"),true);
 assert.equal(sample.includes("🙂"),true);
});
test("runtime chunks preserve locale-aware sentence boundaries and exact source reconstruction",()=>{
 const first="A".repeat(7000)+". ";
 const second="B".repeat(7000)+"!";
 const english=first+second;
 const englishChunks=splitRuntimeChunks(english,"en-GB");
 assert.deepEqual(englishChunks,[first,second]);
 assert.equal(englishChunks.join(""),english);
 assert.ok(englishChunks.every(chunk=>Array.from(chunk).length<=12000));

 const cjkFirst="字".repeat(7000)+"。";
 const cjkSecond="語".repeat(7000)+"！";
 const cjk=cjkFirst+cjkSecond;
 const cjkChunks=splitRuntimeChunks(cjk,"zh-Hans");
 assert.deepEqual(cjkChunks,[cjkFirst,cjkSecond]);
 assert.equal(cjkChunks.join(""),cjk);
});

test("oversized sentences fall back to grapheme-safe Unicode chunks",()=>{
 const emoji="👩‍💻";
 const source=emoji.repeat(5000);
 const chunks=splitRuntimeChunks(source,"en");
 assert.equal(chunks.length,2);
 assert.equal(chunks.join(""),source);
 assert.ok(chunks.every(chunk=>Array.from(chunk).length<=12000));
 assert.ok(chunks.every(chunk=>Array.from(chunk).length%3===0));

 const combining="e\u0301".repeat(6500);
 const combiningChunks=splitRuntimeChunks(combining,"fr-FR");
 assert.equal(combiningChunks.join(""),combining);
 assert.ok(combiningChunks.every(chunk=>Array.from(chunk).length<=12000));
 assert.ok(combiningChunks.every(chunk=>Array.from(chunk).length%2===0));
});

test("CLI accepts only a bounded sample size and refuses model/output paths",()=>{
 assert.deepEqual(parseOptions([]),{maxCodePoints:120000});
 assert.equal(parseOptions(["--max-code-points=4000"]).maxCodePoints,4000);
 assert.throws(()=>parseOptions(["--output-dir=/tmp/out"]),{code:"INVALID_ARGUMENT"});
 assert.throws(()=>parseOptions(["--max-code-points=2000"]),{code:"INVALID_ARGUMENT"});
 assert.throws(()=>parseOptions(["--train=true"]),{code:"INVALID_ARGUMENT"});
});

test("German §64 proof accepts only the two exact official URLs and preserves strict Windows-1252 validation",()=>{
 const url="https://www.gesetze-im-internet.de/urhg/__64.html";
 const page="<!doctype html><html><body><h1>§ 64 Allgemeines</h1><p>Das Urheberrecht erlischt siebzig Jahre nach dem Tode des Urhebers.</p></body></html>";
 const bytes=Uint8Array.from([...page].map(character=>{
  const code=character.codePointAt(0);
  if(code>255)throw new Error("Fixture must contain only Windows-1252 code points.");
  return code;
 }));
 assert.throws(()=>new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 const decoded=decodeRuntime30ApprovedSourceText(url,bytes,"German Copyright Act §64");
 assert.match(decoded,/§ 64/u);
 const consolidatedUrl="https://www.gesetze-im-internet.de/urhg/BJNR012730965.html";
 assert.equal(assertRuntime30SourceUrlAllowlisted(consolidatedUrl),true);
 const consolidatedPage="<!doctype html><html><body><h2>§ 64 Allgemeines</h2><p>Das Urheberrecht erlischt siebzig Jahre nach dem Tode des Urhebers.</p></body></html>";
 const consolidatedBytes=Uint8Array.from([...consolidatedPage].map(character=>{
  const code=character.codePointAt(0);
  if(code>255)throw new Error("Fixture must contain only Windows-1252 code points.");
  return code;
 }));
 assert.throws(()=>new TextDecoder("utf-8",{fatal:true}).decode(consolidatedBytes));
 const consolidatedDecoded=decodeRuntime30ApprovedSourceText(consolidatedUrl,consolidatedBytes,"German consolidated Copyright Act");
 assert.match(consolidatedDecoded,/§ 64/u);
 assert.match(consolidatedDecoded,/siebzig Jahre nach dem Tode des Urhebers/u);
 assert.throws(()=>assertRuntime30SourceUrlAllowlisted(
  "https://www.gesetze-im-internet.de/urhg/__65.html"
 ),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 assert.match(decoded,/siebzig Jahre nach dem Tode des Urhebers/u);
 assert.throws(()=>decodeRuntime30ApprovedSourceText(
  "https://www.iranicaonline.org/articles/cahar-maqala/",
  bytes,"Unrelated authority page"
 ),{code:"SOURCE_ENCODING_INVALID"});
 assert.throws(()=>decodeRuntime30ApprovedSourceText(
  "https://www.gesetze-im-internet.de/urhg/__65.html",
  bytes,"Unpinned German statute section"
 ),{code:"SOURCE_ENCODING_INVALID"});
 assert.throws(()=>decodeRuntime30ApprovedSourceText(
  url,Uint8Array.from([0xff,0xfe,0xff]),"Malformed German statute page"
 ),{code:"SOURCE_ENCODING_INVALID"});
});

test("German §64 proof accepts numeric HTML section entities and verifies legal wording under UTF-8 and Windows-1252",()=>{
 const url="https://www.gesetze-im-internet.de/urhg/__64.html";
 const windows1252Pages=[
  "<!doctype html><html><head><title>Über das Urheberrecht</title></head><body><h1>&#167;&#160;64 Allgemeines</h1><p>Das Urheberrecht erlischt siebzig Jahre nach dem Tode des Urhebers.</p></body></html>",
  "<!doctype html><html><head><title>Über das Urheberrecht</title></head><body><h1>&#xA7;&nbsp;64 Allgemeines</h1><p>Das Urheberrecht erlischt 70 Jahre nach dem Tode des Urhebers.</p></body></html>"
 ];
 for(const page of windows1252Pages){
  const bytes=Uint8Array.from([...page].map(character=>{
   const code=character.codePointAt(0);
   if(code>255)throw new Error("Fixture must contain only Windows-1252 code points.");
   return code;
  }));
  assert.throws(()=>new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  const decoded=decodeRuntime30ApprovedSourceText(url,bytes,"German statute with numeric HTML references");
  assert.match(decoded,/Über/u);
 }
 const utf8Correct=new TextEncoder().encode("<html><body><h2>§ 64 Allgemeines</h2><p>Das Urheberrecht erlischt siebzig Jahre nach dem Tode des Urhebers.</p></body></html>");
 assert.doesNotThrow(()=>decodeRuntime30ApprovedSourceText(url,utf8Correct,"German UTF-8 §64 proof"));
 const utf8Wrong=new TextEncoder().encode("<html><body><h2>§ 65 Miturheber</h2><p>Das Urheberrecht erlischt siebzig Jahre nach dem Tode des Urhebers.</p></body></html>");
 assert.throws(()=>decodeRuntime30ApprovedSourceText(url,utf8Wrong,"Wrong UTF-8 German statute section"),{code:"SOURCE_ENCODING_INVALID"});
 const wrongText="<html><head><title>Über</title></head><body><h1>&#167; 65</h1><p>Das Urheberrecht erlischt siebzig Jahre nach dem Tode des Urhebers.</p></body></html>";
 const wrongBytes=Uint8Array.from([...wrongText].map(character=>character.codePointAt(0)));
 assert.throws(()=>decodeRuntime30ApprovedSourceText(url,wrongBytes,"Wrong Windows-1252 German statute section"),{code:"SOURCE_ENCODING_INVALID"});
});

test("Brazilian Article 41 supports Windows-1252 only for the exact official statute URL and exact posthumous-work wording",()=>{
 const url="https://www.planalto.gov.br/ccivil_03/leis/l9610.htm";
 const page="<!doctype html><html><body><p>Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1 de janeiro do ano subsequente ao de seu falecimento.</p><p>Parágrafo único. Aplica-se às obras póstumas o prazo de proteção a que alude o caput deste artigo.</p></body></html>";
 const bytes=Uint8Array.from([...page].map(character=>{
  const code=character.codePointAt(0);
  if(code>255)throw new Error("Fixture must contain only Windows-1252 code points.");
  return code;
 }));
 assert.throws(()=>new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 const decoded=decodeRuntime30ApprovedSourceText(url,bytes,"Brazilian Copyright Law No. 9.610/1998");
 assert.match(decoded,/Art\. 41/u);
 assert.match(decoded,/setenta anos/u);
 assert.match(decoded,/obras póstumas/u);
 assert.throws(()=>decodeRuntime30ApprovedSourceText(
  "https://www.planalto.gov.br/ccivil_03/leis/l9611.htm",bytes,"Unpinned Brazilian statute"
 ),{code:"SOURCE_ENCODING_INVALID"});
 const malformed=page.replace("obras póstumas","obras comuns");
 const malformedBytes=Uint8Array.from([...malformed].map(character=>character.codePointAt(0)));
 assert.throws(()=>decodeRuntime30ApprovedSourceText(url,malformedBytes,"Malformed Article 41 proof"),{code:"SOURCE_ENCODING_INVALID"});
});

test("Persian Chahār Maqāla scan verifies the exact 1927 edition, Qazvini editor term and German/Brazil public-domain evidence",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-fa-chahar-maqaleh-1927");
 assert.ok(source);assert.equal(source.languageBase,"fa");assert.equal(source.ocrLanguage,"fas");
 assert.equal(source.expectedFileSha1,"37943da7b3c3ef1b260dd6dd26af98d0bc8ccee3");
 assert.equal(source.expectedFileBytes,7072810);assert.equal(source.expectedPageCount,139);
 assert.deepEqual(source.pdfPageRange,{from:7,to:139});
 assert.equal(assertApprovedTestValidationSource(source),true);
 const rights="چهار مقاله ChaharMaqaleh.pdf Mohammad Ghazvini 1927 139 pages 6.75 MB Public Domain Mark 1.0 public domain 37943da7b3c3ef1b260dd6dd26af98d0bc8ccee3 7,072,810 bytes";
 const author="Nizami Aruzi Samarqandi, author of Chahar Maqala (Four Discourses), a twelfth-century Persian work.";
 const editor="Mohammad Qazvini (Mohammad Ghazvini), born 30 March 1877, died 27 May 1949.";
 const german="§ 64 Das Urheberrecht erlischt siebzig Jahre nach dem Tode des Urhebers.";
 const brazil="Art. 41 Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subsequente ao de seu falecimento.";
 const proof=verifyRuntime30FarsiRightsEvidence(source,rights,author,editor,german,brazil,{currentYear:2026});
 assert.equal(proof.publicDomainFrom,"2020-01-01");assert.equal(proof.termExpiryDate,"2019-12-31");
 assert.equal(proof.titlePageVerifiedByPinnedFile,true);
 assert.throws(()=>verifyRuntime30FarsiRightsEvidence(source,rights.replace("139 pages","138 pages"),author,editor,german,brazil,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>verifyRuntime30FarsiRightsEvidence(source,rights,author,editor,german.replace("siebzig","fünfzig"),brazil,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>assertApprovedTestValidationSource({...source,expectedFileSha1:"0".repeat(40)}),{code:"SOURCE_NOT_ALLOWLISTED"});
 const bytes=Buffer.concat([Buffer.from("%PDF-1.7\n"),Buffer.alloc(4096,0x41)]);
 const pinned={...source,maxBytes:bytes.length+1,expectedFileBytes:bytes.length,expectedFileSha1:createHash("sha1").update(bytes).digest("hex")};
 assert.equal(verifyRuntime30FarsiPdfHeader(pinned,bytes),true);assert.equal(verifyRuntime30FarsiPdfPins(pinned,bytes),true);
 assert.throws(()=>verifyRuntime30FarsiPdfPins(pinned,Buffer.concat([bytes,Buffer.from("x")])),{code:"SOURCE_FILE_HASH_MISMATCH"});
 assert.throws(()=>verifyRuntime30FarsiPdfHeader(pinned,Buffer.from("not a PDF")),{code:"SOURCE_SCAN_INVALID"});
});

test("registry has the exact 30 base languages and only allowlisted source families",async()=>{
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const expected=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
 assert.equal(EXTERNAL_CORPUS_POLICY_ID,"OWNER-CC0-PD-TRAINING-2026-12-11");
 assert.equal(registry.registryId,RUNTIME30_AUTHORIZED_REGISTRY_ID);
 assert.equal(registry.policyId,EXTERNAL_CORPUS_POLICY_ID);
 assert.equal(registry.purpose,RUNTIME30_AUTHORIZED_REGISTRY_PURPOSE);
 assert.equal(registry.neuralTrainingPolicyId,"OWNER-RUNTIME30-NEURAL-TRAINING-2026-12-06");
 assert.equal(registry.neuralTrainingAllowed,true);
 assert.equal(registry.neuralCheckpointCreationAllowed,true);
 assert.equal(registry.neuralCheckpointPublicArtifactsAllowed,false);
 assert.equal(registry.neuralCheckpointRepositoryCommitAllowed,false);
 assert.equal(registry.trainingAllowed,true);
 assert.equal(registry.modelCreationAllowed,true);
 assert.equal(registry.derivedProfileCreationAllowed,true);
 assert.equal(registry.derivedProfileUseInRuntimeAllowed,true);
 assert.equal(registry.rawTextPersistenceAllowed,false);
 assert.equal(registry.rawTextPrintedAllowed,false);
 assert.equal(registry.rawTextUploadedAllowed,false);
 assert.equal(registry.rawTextCommittedAllowed,false);
 assert.equal(registry.productIncorporationAllowed,false);
 assert.match(registry.outputPolicy,/hashed Unicode character n-gram profile/i);
 assert.deepEqual([...new Set(registry.sources.map(source=>source.languageBase))].sort(),[...expected].sort());
 assert.equal(registry.sources.length,RUNTIME30_AUTHORIZED_SOURCE_COUNT);
 assert.equal(new Set(registry.sources.map(source=>source.sourceId)).size,registry.sources.length);
 assert.equal(registry.sources.filter(source=>source.languageBase==="en").length>1,true);
 assert.equal(registry.sources.filter(source=>source.languageBase==="zh").length,12);
 assert.equal(registry.sources.filter(source=>source.languageBase==="ko").length,6);
 const korean=registry.sources.find(source=>source.sourceId==="kcc-ko-un-su-joeun-nal-1924");
 assert.ok(korean);
 assert.equal(assertApprovedTestValidationSource(korean),true);
 assert.equal(korean.expectedFileBytes,25250);
 assert.equal(korean.expectedFileSha256,"b2263f2ada96cd4d45f557ac1c58190e692f39f996b9f7e14f77fbf6dff5fb45");
 assert.throws(()=>assertApprovedTestValidationSource({...korean,expectedFileSha256:"0".repeat(64)}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.equal(registry.sources.filter(source=>source.languageBase==="vi").length,5);
 const vietnamese=registry.sources.find(source=>source.sourceId==="commons-vi-co-nhan-dam-luan-1929");
 assert.ok(vietnamese);
 assert.equal(assertApprovedTestValidationSource(vietnamese),true);
 assert.deepEqual(vietnamese.pdfPageRange,{from:6,to:69});
 assert.equal(vietnamese.expectedFileSha1,"b386e774482367f569540b43fc142a1f63d514a4");
 assert.equal(vietnamese.expectedFileBytes,2868273);
 assert.equal(vietnamese.sourceVariety.includes("Historical Vietnamese"),true);
 assert.equal(registry.sources.filter(source=>source.languageBase==="ar").length,6);
 const arabic=registry.sources.find(source=>source.sourceId==="commons-ar-qatf-alzuhur-1885");
 assert.ok(arabic);
 assert.equal(assertApprovedTestValidationSource(arabic),true);
 assert.equal(arabic.workLicense,"Public domain in Lebanon");
 assert.equal(arabic.publicDomainFrom,"1940-01-01");
 assert.equal(arabic.expectedFileSha1,null);
 assert.equal(arabic.expectedFileBytes,null);
 assert.equal(arabic.expectedPageCount,728);
 assert.deepEqual(arabic.pdfPageRange,{from:31,to:191});
 assert.equal(arabic.ocrLanguage,"ara");
 assert.equal(registry.sources.filter(source=>source.languageBase==="th").length,80);
 const thai=registry.sources.find(source=>source.sourceId==="commons-th-private-international-law-1936");
 assert.ok(thai);
 assert.equal(assertApprovedTestValidationSource(thai),true);
 assert.equal(thai.workLicense,"Public domain in Thailand");
 assert.equal(thai.publicDomainFrom,"2014-01-01");
 assert.equal(thai.expectedFileSha1,null);
 assert.equal(thai.expectedFileBytes,null);
 assert.equal(thai.expectedPageCount,193);
 assert.deepEqual(thai.pdfPageRange,{from:1,to:193});
 assert.equal(thai.ocrLanguage,"tha");
 const tamil=registry.sources.find(source=>source.sourceId==="commons-ta-panchathanthiram-1898");
 assert.ok(tamil);
 assert.equal(assertApprovedTestValidationSource(tamil),true);
 assert.equal(tamil.workLicense,"Public domain in India and Brazil");
 assert.equal(tamil.expectedFileSha1,"25153a9baf850a54ccb343474bd8130c5ef69ff3");
 assert.equal(tamil.expectedFileBytes,6469148);
 assert.deepEqual(tamil.pdfPageRange,{from:4,to:124});
 const types=registry.sources.reduce((counts,source)=>(counts[source.sourceType]=(counts[source.sourceType]??0)+1,counts),{});
 assert.deepEqual(types,{"cc0-repository-file":107,"common-voice-sentence-collector":31,"project-gutenberg":53,"commons-public-domain-scan":5,"commons-hindi-public-domain-scan":2,"commons-urdu-public-domain-scan":5,"commons-vietnamese-public-domain-scan":1,"commons-tamil-public-domain-scan":2,"commons-arabic-public-domain-scan":2,"commons-thai-public-domain-scan":1,"commons-ukrainian-public-domain-scan":1,"commons-farsi-public-domain-scan":1,"macocu-parallel-sentence-tsv":3,"soranoha-public-domain-plaintext":21,"cc0-bengali-rabichaya-work":39,"cc0-thai-oldbooks-work":75,"korean-expired-work-plaintext":1});
 assert.equal(registry.sources.filter(source=>source.sourceType==="project-gutenberg").length,53);
 assert.equal(registry.sources.filter(source=>source.sourceType==="commons-public-domain-scan").length,5);
 const historicIndonesianPoetryScan=registry.sources.find(source=>source.sourceId==="commons-id-sair-rempah-rempah-1918");
 assert.ok(historicIndonesianPoetryScan);
 assert.equal(assertApprovedTestValidationSource(historicIndonesianPoetryScan),true);
 assert.deepEqual(historicIndonesianPoetryScan.pdfPageRange,{from:10,to:54});
 assert.equal(historicIndonesianPoetryScan.ocrLanguage,"ind");
 assert.equal(historicIndonesianPoetryScan.expectedFileSha1,null);
 assert.equal(historicIndonesianPoetryScan.expectedFileBytes,null);
 assert.equal(historicIndonesianPoetryScan.publicDomainProofBasis,"commons-pd-mark-origin-country-life-70-plus-indonesia-article-58");
 assert.match(historicIndonesianPoetryScan.sourceVariety,/Historical Low Malay/iu);
 const manoesiaScan=registry.sources.find(source=>source.sourceId==="commons-id-manoesia-1930");
 assert.ok(manoesiaScan);
 assert.equal(assertApprovedTestValidationSource(manoesiaScan),true);
 assert.deepEqual(manoesiaScan.pdfPageRange,{from:1,to:70});
 assert.equal(manoesiaScan.expectedPageCount,70);
 assert.equal(manoesiaScan.expectedFileSha1,null);
 assert.equal(manoesiaScan.expectedFileBytes,null);
 assert.equal(manoesiaScan.publicDomainFrom,"2016-01-01");
 const newIndonesianScan=registry.sources.find(source=>source.sourceId==="commons-id-azab-dan-sengsara-1936");
 assert.ok(newIndonesianScan);
 assert.equal(assertApprovedTestValidationSource(newIndonesianScan),true);
 assert.equal(newIndonesianScan.expectedFileSha1,"ec856c82176d4ee2e51b4c761e67fa5fc8f942cb");
 assert.equal(newIndonesianScan.expectedFileBytes,31276632);
 assert.equal(newIndonesianScan.maxBytes,35*1024*1024);
 assert.throws(()=>assertApprovedTestValidationSource({...newIndonesianScan,expectedFileBytes:31276631}),{code:"SOURCE_NOT_ALLOWLISTED"});
 const macocu=registry.sources.filter(source=>source.sourceType==="macocu-parallel-sentence-tsv");
 assert.equal(macocu.length,3);
 assert.deepEqual(macocu.map(source=>source.languageBase).sort(),["el","tr","uk"]);
 for(const source of macocu){
  assert.equal(source.workLicense,"CC0-1.0");
  assert.equal(source.collectionLicense,"CC0-1.0");
  assert.equal(source.cc0Verified,true);
  assert.equal(source.rightsJurisdiction,"Worldwide");
  assert.match(source.expectedMd5,/^[a-f0-9]{32}$/u);
  assert.ok(source.expectedEntries>100000);
  assert.equal(source.minimumBicleanerAiScore,0.85);
  assert.equal(source.bifixerRankingPolicy,"positive-finite; higher-is-better; duplicate-resolution-only; not-a-normalized-probability");
  assert.equal(source.minimumBleualignScore,0.70);
  assert.equal(source.maximumRecordsPerDomain,20);
 }
 for(const source of registry.sources)assert.equal(assertApprovedTestValidationSource(source),true,source.languageBase);
});
test("unlisted, CC-BY, unpinned and generic external-training operations are rejected",()=>{
 assert.throws(()=>assertApprovedTestValidationSource({sourceId:"tatoeba",languageBase:"en",sourceType:"tatoeba"}),{code:"SOURCE_NOT_ALLOWLISTED"});
 const base={sourceId:"x",languageBase:"en",sourceType:"cc0-repository-file",collectionLicense:"CC0-1.0",workLicense:"Public domain in the United States",publicDomainVerified:true,sourceRepo:"tideswellgroup/multilingual-classics-markdown",sourceCommit:"9b46e42725b2a7409d057eed93498682a3801099",path:"books/en/x.md",licenseProofUrl:"https://example.invalid/9b46e42725b2a7409d057eed93498682a3801099/LICENSE-CONTENT.md"};
 assert.throws(()=>assertApprovedTestValidationSource({...base,collectionLicense:"CC-BY-SA"}),{code:"SOURCE_LICENSE_DENIED"});
 assert.throws(()=>assertApprovedTestValidationSource({...base,sourceCommit:"main"}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>assertExternalTrainingDisabled("train character n-gram profiles"),{code:"EXTERNAL_TRAINING_DISABLED"});
});
test("Project Gutenberg author evidence accepts abbreviated names and parenthetical aliases without weakening identity checks",()=>{
 assert.equal(authorIdentityMatches("Caragiale, I. L. (Ion Luca), 1852-1912","Ion Luca Caragiale"),true);
 assert.equal(authorIdentityMatches("I. L. Caragiale","Ion Luca Caragiale"),true,
  "the official Gutenberg plain-text author field abbreviates the forenames");
 assert.equal(authorIdentityMatches("I. M. Caragiale","Ion Luca Caragiale"),false,
  "an incorrect initial must not satisfy the expanded allowlist identity");
 assert.equal(authorIdentityMatches("Hjortø, Knud, 1869-1931","Knud Hjortø"),true);
 assert.equal(authorIdentityMatches("Verne, Jules, 1828-1905","Jules Verne"),true);
 assert.equal(authorIdentityMatches("Cervantes Saavedra, Miguel de, 1547-1616","Miguel de Cervantes Saavedra"),true);
 assert.equal(authorIdentityMatches("Assis, Machado de, 1839-1908","Machado de Assis"),true);
 assert.equal(authorIdentityMatches("Dante Alighieri, 1265-1321","Dante Alighieri"),true);
 assert.equal(authorIdentityMatches("Multatuli, 1820-1887","Multatuli"),true);
 assert.equal(authorIdentityMatches("Montgomery, Lucy Maud, 1874-1942","L. M. Montgomery"),true);
 assert.equal(authorIdentityMatches("Suze Andriessen","Suze (Suzanna Maria) Andriessen"),true,
  "the primary author name is authoritative; the parenthetical full-name alias is optional");
 assert.equal(authorIdentityMatches("Suzanna Maria Andriessen","Suze (Suzanna Maria) Andriessen"),true,
  "the parenthetical full-name alias may also match a canonical source header");
 assert.equal(authorIdentityMatches("Suze Van Blaricum","Suze (Suzanna Maria) Andriessen"),false);
 assert.equal(authorIdentityMatches("Knud Hansen, 1869-1931","Knud Hjortø"),false);
 assert.equal(authorIdentityMatches("Adam","A. A."),false);
 assert.equal(authorIdentityMatches("","Ion Luca Caragiale"),false);
});

test("Gutenberg 59353 exact Dutch primary-author header matches its authorized bibliographic alias",()=>{
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-nl-klimop-59353");
 assert.ok(source);
 const header=[
  "This eBook is for the use of anyone anywhere in the United States and",
  "most other parts of the world at no cost and with almost no restrictions",
  "whatsoever. You may copy it, give it away or re-use it under the terms",
  "of the Project Gutenberg License included with this eBook or online",
  "at www.gutenberg.org.",
  "",
  "Title: Klimop: Drie verhalen voor jongens en meisjes",
  "",
  "Author: Suze Andriessen",
  "",
  "Release date: April 25, 2019 [eBook #59353]",
  "",
  "Language: Dutch",
  "*** START OF THE PROJECT GUTENBERG EBOOK KLIMOP: DRIE VERHALEN VOOR JONGENS EN MEISJES ***"
 ].join("\n");
 assert.deepEqual(verifyRuntime30GutenbergTextHeader(source,header),{
  title:source.title,author:"Suze Andriessen",language:"Dutch",ebookId:59353
 });
});
test("real-text layer report distinguishes absent reviewed resources from executed coverage",()=>{
 const evidence=summarizeRuntime30LayerEvidence(null);
 assert.equal(evidence.morphosyntax.status,"not-executed-no-reviewed-resource");
 assert.equal(evidence.contextualMeaning.status,"not-executed-no-reviewed-resource");
 assert.equal(evidence.grammaticalSemanticRelations.status,"not-executed-no-reviewed-resource");
 assert.equal(evidence.ambiguityIdiomsPragmaticsCulturalNuance.status,"not-executed-no-reviewed-resource");
 assert.equal(evidence.ambiguityIdiomsPragmaticsCulturalNuance.culturalNotes.status,"not-executed-no-reviewed-resource");
 assert.equal(evidence.independentHumanValidation.status,"not-performed-in-this-runtime-test");
});

test("layer report preserves partial states and counts cultural notes without exposing text",()=>{
 const evidence=summarizeRuntime30LayerEvidence({
  morphologyProfiles:[{analysis:{status:"complete"}}],
  syntaxProfiles:[{analysis:{status:"partial"}}],
  grammaticalRelationProfiles:[],
  semanticContextProfiles:[{analysis:{status:"unavailable"}}],
  semanticRelationProfiles:[{analysis:{status:"complete"}}],
  interpretationProfiles:[{analysis:{status:"partial"}}],
  pragmaticsProfiles:[{analysis:{status:"complete",occurrences:[{candidates:[{culturalNote:"Regional note."},{interpretation:"no note"}]}]}}]
 });
 assert.equal(evidence.morphosyntax.status,"partial");
 assert.equal(evidence.contextualMeaning.status,"unavailable");
 assert.equal(evidence.grammaticalSemanticRelations.status,"partial");
 assert.equal(evidence.ambiguityIdiomsPragmaticsCulturalNuance.status,"partial");
 assert.equal(evidence.ambiguityIdiomsPragmaticsCulturalNuance.culturalNotes.status,"cultural-note-present-in-reviewed-resource");
 assert.equal(evidence.ambiguityIdiomsPragmaticsCulturalNuance.culturalNotes.candidateCount,1);
 assert.equal(JSON.stringify(evidence).includes("Regional note."),false);
});

test("component coverage separates all RUNTIME-30 linguistic fronts by status",()=>{
 const notExecuted="not-executed-no-reviewed-resource";
 const coverage=summarizeRuntimeLayerCoverage([
  {languageBase:"en",layersByChunk:[{
   morphosyntax:{status:"partial",components:{morphology:"complete",syntax:"partial",grammaticalRelations:"complete"}},
   contextualMeaning:{status:"complete"},
   grammaticalSemanticRelations:{status:"partial",components:{grammaticalRelations:"complete",semanticRelations:"partial"}},
   ambiguityIdiomsPragmaticsCulturalNuance:{status:"partial",components:{ambiguityReconciliation:"complete",idiomsAndPragmatics:"partial"},culturalNotes:{status:"no-note-in-observed-candidates"}}
  }]},
  {languageBase:"es",layersByChunk:[{
   morphosyntax:{status:notExecuted,components:{morphology:notExecuted,syntax:notExecuted,grammaticalRelations:notExecuted}},
   contextualMeaning:{status:notExecuted},
   grammaticalSemanticRelations:{status:notExecuted,components:{grammaticalRelations:notExecuted,semanticRelations:notExecuted}},
   ambiguityIdiomsPragmaticsCulturalNuance:{status:notExecuted,components:{ambiguityReconciliation:notExecuted,idiomsAndPragmatics:notExecuted},culturalNotes:{status:notExecuted}}
  }]}
 ]);
 assert.equal(coverage.componentCoverage.morphology.executedLanguages,1);
 assert.equal(coverage.componentCoverage.morphology.notExecutedLanguages,1);
 assert.deepEqual(coverage.componentCoverage.morphology.statusCounts,{complete:1,[notExecuted]:1});
 assert.equal(coverage.componentCoverage.syntax.statusCounts.partial,1);
 assert.equal(coverage.componentCoverage.contextualMeaning.statusCounts.complete,1);
 assert.equal(coverage.componentCoverage.semanticRelations.statusCounts.partial,1);
 assert.equal(coverage.componentCoverage.ambiguityReconciliation.statusCounts.complete,1);
 assert.equal(coverage.componentCoverage.idiomsAndPragmatics.statusCounts.partial,1);
 assert.equal(coverage.componentCoverage.culturalNotes.statusCounts["no-note-in-observed-candidates"],1);
 assert.equal(coverage.componentCoverage.culturalNotes.executedLanguages,1);
});


test("cultural-note inspection is counted as executed even when no note is found",()=>{
 const coverage=summarizeRuntimeLayerCoverage([
  {languageBase:"en",layersByChunk:[{
   morphosyntax:{status:"not-executed-no-reviewed-resource",components:{morphology:"not-executed-no-reviewed-resource",syntax:"not-executed-no-reviewed-resource",grammaticalRelations:"not-executed-no-reviewed-resource"}},
   contextualMeaning:{status:"not-executed-no-reviewed-resource"},
   grammaticalSemanticRelations:{status:"not-executed-no-reviewed-resource",components:{grammaticalRelations:"not-executed-no-reviewed-resource",semanticRelations:"not-executed-no-reviewed-resource"}},
   ambiguityIdiomsPragmaticsCulturalNuance:{status:"partial",components:{ambiguityReconciliation:"not-executed-no-reviewed-resource",idiomsAndPragmatics:"partial"},culturalNotes:{status:"cultural-note-present-in-reviewed-resource"}}
  }]}
 ]);
 assert.equal(coverage.componentCoverage.culturalNotes.executedLanguages,1);
 assert.equal(coverage.componentCoverage.culturalNotes.statusCounts["cultural-note-present-in-reviewed-resource"],1);
});

test("unknown or malformed layer states never inflate executed coverage",()=>{
 const unknown=summarizeRuntimeLayerCoverage([
  {languageBase:"en",layersByChunk:[{
   morphosyntax:{status:"partial",components:{morphology:"missing-status",syntax:"not-executed-no-reviewed-resource",grammaticalRelations:"not-executed-no-reviewed-resource"}},
   contextualMeaning:{status:"not-executed-no-reviewed-resource"},
   grammaticalSemanticRelations:{status:"not-executed-no-reviewed-resource"},
   ambiguityIdiomsPragmaticsCulturalNuance:{status:"not-executed-no-reviewed-resource",culturalNotes:{status:"not-executed-no-reviewed-resource"}}
  }]}
 ]);
 const morphology=unknown.componentCoverage.morphology;
 assert.equal(morphology.executedLanguages,0);
 assert.equal(morphology.unknownLanguages,1);
 assert.equal(morphology.notExecutedLanguages,0);
 assert.equal(morphology.statusCounts["missing-status"],1);
 const syntax=unknown.componentCoverage.syntax;
 assert.equal(syntax.executedLanguages,0);
 assert.equal(syntax.notExecutedLanguages,1);
 assert.equal(syntax.unknownLanguages,0);
});

test("missing and transiently unavailable sources are quarantined without dropping 30-language coverage",async()=>{
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const skipped404=registry.sources.find(source=>source.languageBase==="en");
 const skipped504=registry.sources.find(source=>source.languageBase==="es");
 const progress=[];
 const report=await validateApprovedLiteratureRuntime30({maxCodePoints:8000},{
  registry,cc0Proof:{manifest:{books:[]}},onProgress:event=>progress.push(event),
  acquireImpl:async source=>{
   if(source.sourceId===skipped404.sourceId)throw Object.assign(new Error("pinned source no longer exists"),{code:"SOURCE_HTTP_404"});
   if(source.sourceId===skipped504.sourceId)throw Object.assign(new Error("upstream unavailable"),{code:"SOURCE_HTTP_504"});
   const sentence="Approved sample "+source.languageBase+" — 真实文本🙂.";
   const text=source.sourceType==="common-voice-sentence-collector"
    ?Array.from({length:1200},(_,index)=>sentence+" "+index+".").join("\n")
    :(sentence+" ").repeat(1200);
   return {text,rawSha256:"a".repeat(64),textSha256:"b".repeat(64),rawBytes:1234,license:source.collectionLicense??source.workLicense,sourceUrl:"https://example.invalid/test",proofUrl:"https://example.invalid/rights",ocr:null};
  },
  runtimeImpl:(_languageBase,chunk)=>({status:"partial",reconstructionExact:true,codePointsSubmitted:Array.from(chunk).length})
 });
 assert.equal(report.languagesRuntimeValidated,30);
 assert.equal(report.worksAcquired,registry.sources.length-2);
 assert.equal(report.sources.length,registry.sources.length-2);
 assert.deepEqual(report.sourceFailures,[
  {sourceId:skipped404.sourceId,languageBase:"en",errorCode:"SOURCE_HTTP_404"},
  {sourceId:skipped504.sourceId,languageBase:"es",errorCode:"SOURCE_HTTP_504"}
 ]);
 assert.equal(report.runtime.length,30);
 assert.ok(report.runtime.find(row=>row.languageBase==="en").sourceCount>0);
 assert.ok(report.runtime.find(row=>row.languageBase==="es").sourceCount>0);
  const acquisitionFailures=progress.filter(event=>event.event==="source-acquisition-or-validation-failed");
  assert.equal(acquisitionFailures.length,3,"the 504 source is logged for both the initial and final retry failures");
  const sourceRetries=progress.filter(event=>event.event==="source-acquisition-retrying");
  assert.equal(sourceRetries.length,1);
  assert.deepEqual(sourceRetries.map(event=>({sourceId:event.sourceId,retryAttempt:event.retryAttempt,errorCode:event.errorCode})),[
   {sourceId:skipped504.sourceId,retryAttempt:1,errorCode:"SOURCE_HTTP_504"}
  ]);
});

test("propagates caller cancellation through the bounded source-acquisition pool",async()=>{
  const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
  const controller=new AbortController();
  const acquisitionSignals=[];
  let acquisitionCalls=0;
  await assert.rejects(
   ()=>validateApprovedLiteratureRuntime30({maxCodePoints:8000},{
    registry,cc0Proof:{manifest:{books:[]}},signal:controller.signal,
    acquireImpl:async(_source,_proof,dependencies)=>{
     acquisitionCalls++;
     acquisitionSignals.push(dependencies.signal);
     if(acquisitionCalls===1)controller.abort();
     await new Promise((resolve,reject)=>{
      const abort=()=>reject(Object.assign(new Error("caller cancelled acquisition"),{code:"SOURCE_ACQUISITION_ABORTED"}));
      if(dependencies.signal.aborted){abort();return;}
      dependencies.signal.addEventListener("abort",abort,{once:true});
     });
     return {text:"unused",rawSha256:"a".repeat(64),textSha256:"b".repeat(64),rawBytes:1,license:"CC0-1.0",sourceUrl:"https://example.invalid/source",proofUrl:"https://example.invalid/rights",ocr:null};
    },
    runtimeImpl:()=>{throw new Error("cancelled acquisition must not reach runtime validation");}
   }),
   {code:"SOURCE_ACQUISITION_ABORTED"}
  );
  assert.equal(acquisitionCalls,1,"no new source worker should start after caller cancellation");
  assert.equal(acquisitionSignals.length,1);
  assert.equal(acquisitionSignals[0]?.aborted,true,"the caller signal must abort the pool-owned adapter signal");
});

test("real-text validation exercises every allowlisted language without training or persistence",async()=>{
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const sourceTextByLanguage=new Map();
 let activeAcquisitions=0,maxObservedAcquisitions=0;
 const progressEvents=[];
 const acquisitionSignals=new Set();
 const report=await validateApprovedLiteratureRuntime30({maxCodePoints:16000},{
  registry,cc0Proof:{manifest:{books:[]}},
  onProgress:event=>progressEvents.push(event),
  acquireImpl:async(source,_proof,acquisitionDeps)=>{
   assert.ok(acquisitionDeps.signal instanceof AbortSignal);
   acquisitionSignals.add(acquisitionDeps.signal);
   activeAcquisitions++;
   maxObservedAcquisitions=Math.max(maxObservedAcquisitions,activeAcquisitions);
   await new Promise(resolve=>setTimeout(resolve,2));
   const sentence="Runtime check for "+source.languageBase+" — 真实文本🙂.";
   const text=source.sourceType==="common-voice-sentence-collector"
    ?Array.from({length:1500},(_,index)=>sentence+" "+index+".").join("\n")
    :(sentence+" ").repeat(1500);
   sourceTextByLanguage.set(source.languageBase,text);
   activeAcquisitions--;
   const additionalRightsEvidence=source.sourceId==="commons-id-manoesia-1930"
    ? {...source.additionalRightsEvidence,latestAuthorDeathYear:1945,proofSha256:"c".repeat(64),
       retrievedProofSourceUrl:source.additionalRightsEvidence.proofUrl,proofProvider:"planalto",proofFallbackReason:null}
    : undefined;
   return {text,rawSha256:"a".repeat(64),textSha256:"b".repeat(64),rawBytes:1234,license:source.collectionLicense??source.workLicense,sourceUrl:"https://example.invalid/test",proofUrl:"https://example.invalid/rights",...(additionalRightsEvidence?{additionalRightsEvidence}:{}),ocr:null};
  },
  runtimeImpl:(languageBase,chunk)=>({status:"partial",reconstructionExact:true,codePointsSubmitted:Array.from(chunk).length})
 });
 assert.equal(maxObservedAcquisitions,RUNTIME30_MAX_CONCURRENT_SOURCES,"source acquisition must saturate the bounded five-worker default");
 assert.equal(report.maxConcurrentSources,RUNTIME30_MAX_CONCURRENT_SOURCES);
 assert.equal(acquisitionSignals.size,1,"all source adapters must share the pool cancellation signal");
 assert.equal([...acquisitionSignals][0].aborted,false);
 assert.equal(report.languagesWithTemporaryText,30);
 assert.equal(report.languagesRuntimeValidated,30);
 assert.equal(report.trainingPerformed,false);
 assert.equal(report.externalModelCreated,false);
 assert.equal(report.derivedProfileCreated,false);
 assert.equal(report.productIncorporation,false);
 assert.equal(report.independentGoldValidation,false);
 assert.equal(report.independentHumanReview,false);
 assert.equal(report.rawTextPersisted,false);
 assert.equal(report.rawTextPrinted,false);
 assert.equal(report.rawTextUploaded,false);
 assert.equal(report.sources.length,registry.sources.length);
 assert.equal(report.authorizedSourceCount,registry.sources.length);
 assert.equal(report.worksAcquired,registry.sources.length);
 assert.equal(progressEvents.filter(event=>event.event==="source-acquisition-started").length,registry.sources.length);
 assert.equal(progressEvents.filter(event=>event.event==="source-acquisition-completed").length,registry.sources.length);
 assert.equal(progressEvents.filter(event=>event.event==="source-runtime-validation-completed").length,registry.sources.length);
 assert.equal(progressEvents.every(event=>!Object.hasOwn(event,"text")&&!Object.hasOwn(event,"sample")),true);
 assert.equal(report.runtime.length,30);
 assert.ok(report.totalRuntimeSegmentsTested>=30);
 assert.equal(report.schemaVersion,"runtime30-real-text-validation-report/1.3.0");
 assert.ok(report.sources.every(source=>typeof source.acquiredAtUtc==="string"&&Number.isFinite(Date.parse(source.acquiredAtUtc))));
 assert.ok(report.sources.every(source=>typeof source.sourceVersion==="string"&&source.sourceVersion.length>0));
 assert.ok(report.sources.every(source=>/^[0-9a-f]{64}$/u.test(source.rawSourceSha256)));
 const manoesiaLedger=report.sources.find(source=>source.sourceId==="commons-id-manoesia-1930");
 assert.ok(manoesiaLedger?.additionalRightsEvidence);
 assert.equal(manoesiaLedger.additionalRightsEvidence.jurisdiction,"Brazil");
 assert.equal(manoesiaLedger.additionalRightsEvidence.article,41);
 assert.equal(manoesiaLedger.additionalRightsEvidence.publicDomainFrom,"2016-01-01");
 assert.equal(manoesiaLedger.additionalRightsEvidence.latestAuthorDeathYear,1945);
 assert.equal(manoesiaLedger.additionalRightsEvidence.proofProvider,"planalto");
 assert.equal(manoesiaLedger.additionalRightsEvidence.retrievedProofSourceUrl,"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm");
 assert.equal(manoesiaLedger.additionalRightsEvidence.proofSha256,"c".repeat(64));
 const versionedGitSource=report.sources.find(source=>source.sourceCommit!==null);
 assert.ok(versionedGitSource?.sourceVersion.startsWith("git:"));
 const versionedGutenbergSource=report.sources.find(source=>source.sourceType==="project-gutenberg");
 assert.ok(versionedGutenbergSource?.sourceVersion.startsWith("project-gutenberg:"));
 const contentPinnedSource=report.sources.find(source=>source.sourceCommit===null&&source.sourceEbookId===null);
 assert.ok(contentPinnedSource?.sourceVersion.startsWith("sha256:"));
 assert.ok(report.runtime.every(row=>row.layersByChunk.every(chunk=>chunk.morphosyntax.status==="not-executed-no-reviewed-resource")));
 assert.equal(report.layerCoverage.morphosyntax.executedLanguages,0);
 assert.equal(report.layerCoverage.contextualMeaning.executedLanguages,0);
 assert.equal(report.layerCoverage.grammaticalSemanticRelations.executedLanguages,0);
 assert.equal(report.layerCoverage.ambiguityIdiomsPragmaticsCulturalNuance.executedLanguages,0);
 for(const component of ["morphology","syntax","grammaticalRelations","contextualMeaning","semanticRelations","ambiguityReconciliation","idiomsAndPragmatics","culturalNotes"]){
  assert.equal(report.layerCoverage.componentCoverage[component].executedLanguages,0,component);
  assert.equal(report.layerCoverage.componentCoverage[component].notExecutedLanguages,30,component);
 }
 assert.equal(Object.hasOwn(report,"model"),false);
 assert.equal(Object.hasOwn(report,"profile"),false);
 assert.equal(JSON.stringify(report).includes("Runtime check for"),false);
});

test("runtime validation aggregates multiple individually allowlisted works under one language",async()=>{
 const base=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const first=base.sources.find(source=>source.sourceType==="cc0-repository-file"&&source.languageBase==="en");
 const second={...first,sourceId:"mcm-test-second-en-work",title:"Second approved test work",path:"books/en-test/second-work.md"};
 const registry={...base,sources:[...base.sources,second]};
 const report=await validateApprovedLiteratureRuntime30({maxCodePoints:8000},{
  registry,allowTestRegistry:true,cc0Proof:{manifest:{books:[]}},
  acquireImpl:async source=>{
   const sentence="Distinct work "+source.sourceId+" — real text 🙂.";
   const text=source.sourceType==="common-voice-sentence-collector"
    ?Array.from({length:500},(_,index)=>sentence+" "+index+".").join("\n")
    :(sentence+" ").repeat(500);
   return {text,rawSha256:"a".repeat(64),textSha256:"b".repeat(64),rawBytes:1234,license:source.collectionLicense,sourceUrl:"https://example.invalid/"+source.sourceId,proofUrl:"https://example.invalid/rights",ocr:null};
  },
  runtimeImpl:(_languageBase,chunk)=>({status:"partial",reconstructionExact:true,codePointsSubmitted:Array.from(chunk).length})
 });
 assert.equal(report.authorizedSourceCount,registry.sources.length);
 assert.equal(report.worksAcquired,registry.sources.length);
 assert.equal(report.languagesWithTemporaryText,30);
 assert.equal(report.languagesRuntimeValidated,30);
 assert.equal(report.sources.length,registry.sources.length);
 assert.equal(report.runtime.length,30);
 assert.equal(report.runtime.find(row=>row.languageBase==="en").sourceCount,base.sources.filter(source=>source.languageBase==="en").length+1);
 assert.equal(report.runtime.find(row=>row.languageBase==="en").sourceIds.length,base.sources.filter(source=>source.languageBase==="en").length+1);
});

test("evenly distributed sampling never duplicates overlapping source windows",()=>{
 const value=Array.from({length:5000},(_,index)=>String.fromCodePoint(0x1000+index)).join("");
 const sample=sampleTextEvenly(value,4000);
 const selected=sample.replace(/\n/gu,"");
 assert.equal(Array.from(selected).length,3993);
 assert.equal(new Set(Array.from(selected)).size,3993);
 assert.equal(selected.startsWith(value.slice(0,500)),true);
 assert.equal(selected.endsWith(value.slice(-499)),true);
});

function createAcquisitionFixtureText(source,points,label){
 const sentence=label+source.languageBase+" — 真实🙂.";
 if(source.sourceType!=="common-voice-sentence-collector"){
  return Array.from((sentence+" ").repeat(points)).slice(0,points).join("");
 }
 const records=[];
 let total=0;
 for(let index=0;total<points;index++){
  const record=sentence+" "+index+".";
  records.push(record);
  total+=Array.from(record).length+(records.length>1?1:0);
 }
 return records.join("\n");
}

test("short works are accepted when their combined language sample reaches the minimum",async()=>{
 const base=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const english=base.sources.find(source=>source.sourceType==="cc0-repository-file"&&source.languageBase==="en");
 assert.ok(english,"fixture must clone a source from the pinned CC0 literary family");
 const secondEnglish={...english,sourceId:"mcm-test-second-short-en-work",title:"Second short approved English work",path:"books/en-test/second-short-work.md"};
 const registry={...base,sources:[...base.sources.filter(source=>source.languageBase!=="en"),english,secondEnglish]};
 const acquiredLengths=new Map();
 const report=await validateApprovedLiteratureRuntime30({maxCodePoints:120000},{
  registry,allowTestRegistry:true,cc0Proof:{manifest:{books:[]}},
  acquireImpl:async source=>{
   const points=source.languageBase==="en"?3000:4000;
   const text=createAcquisitionFixtureText(source,points,"Text ");
   acquiredLengths.set(source.sourceId,Array.from(text).length);
   return {text,rawSha256:"a".repeat(64),textSha256:"b".repeat(64),rawBytes:1234,license:source.collectionLicense??source.workLicense,sourceUrl:"https://example.invalid/test",proofUrl:"https://example.invalid/rights",ocr:null};
  },
  runtimeImpl:(_languageBase,chunk)=>({status:"partial",reconstructionExact:true,codePointsSubmitted:Array.from(chunk).length})
 });
 assert.equal(acquiredLengths.get(english.sourceId),3000);
 assert.equal(acquiredLengths.get(secondEnglish.sourceId),3000);
 assert.equal(report.languagesRuntimeValidated,30);
 assert.equal(report.runtime.find(row=>row.languageBase==="en").codePointsTested>=4000,true);
});

test("combined text below the language minimum is rejected after all short works are acquired",async()=>{
 const base=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const english=base.sources.find(source=>source.sourceType==="cc0-repository-file"&&source.languageBase==="en");
 assert.ok(english,"fixture must clone a source from the pinned CC0 literary family");
 const secondEnglish={...english,sourceId:"mcm-test-second-insufficient-en-work",title:"Second insufficient English work",path:"books/en-test/second-insufficient-work.md"};
 const registry={...base,sources:[...base.sources.filter(source=>source.languageBase!=="en"),english,secondEnglish]};
 await assert.rejects(()=>validateApprovedLiteratureRuntime30({maxCodePoints:120000},{
  registry,allowTestRegistry:true,cc0Proof:{manifest:{books:[]}},
  acquireImpl:async source=>{
   const points=source.languageBase==="en"?1000:4000;
   const text=createAcquisitionFixtureText(source,points,"Short ");
   return {text,rawSha256:"a".repeat(64),textSha256:"b".repeat(64),rawBytes:1234,license:source.collectionLicense??source.workLicense,sourceUrl:"https://example.invalid/test",proofUrl:"https://example.invalid/rights",ocr:null};
  },
  runtimeImpl:(_languageBase,chunk)=>({status:"partial",reconstructionExact:true,codePointsSubmitted:Array.from(chunk).length})
 }),{code:"LANGUAGE_TEXT_TOO_SHORT"});
});

test("coverage-prioritized acquisition queues the fewest-source languages first and preserves registry tie order",()=>{
 const sources=[
  {sourceId:"en-a",languageBase:"en",sourceType:"work"},
  {sourceId:"es-a",languageBase:"es",sourceType:"work"},
  {sourceId:"ur-a",languageBase:"ur",sourceType:"work"},
  {sourceId:"es-b",languageBase:"es",sourceType:"work"},
  {sourceId:"en-b",languageBase:"en",sourceType:"work"},
  {sourceId:"en-c",languageBase:"en",sourceType:"work"},
  {sourceId:"fr-a",languageBase:"fr",sourceType:"work"},
  {sourceId:"ar-a",languageBase:"ar",sourceType:"work"},
  {sourceId:"ar-b",languageBase:"ar",sourceType:"work"},
  {sourceId:"ar-c",languageBase:"ar",sourceType:"work"}
 ];
 const queue=createRuntime30CoveragePrioritizedAcquisitionQueue(sources);
 assert.deepEqual(queue.map(item=>item.sourceId),[
  "ur-a","fr-a","es-a","es-b","en-a","en-b","en-c","ar-a","ar-b","ar-c"
 ]);
 assert.deepEqual(queue.map(item=>item.registryIndex),[2,6,1,3,0,4,5,7,8,9]);
 assert.ok(queue.every(item=>item.authorizedSourceCount===sources.filter(source=>source.languageBase===item.languageBase).length));
 assert.equal(Object.isFrozen(queue),true);
 assert.ok(queue.every(Object.isFrozen));
 assert.deepEqual(sources.map(source=>source.sourceId),["en-a","es-a","ur-a","es-b","en-b","en-c","fr-a","ar-a","ar-b","ar-c"],
  "the owner manifest remains unchanged");
});

test("coverage-prioritized acquisition rejects malformed or duplicate source identity",()=>{
 assert.throws(()=>createRuntime30CoveragePrioritizedAcquisitionQueue(null),{code:"INVALID_ARGUMENT"});
 assert.throws(()=>createRuntime30CoveragePrioritizedAcquisitionQueue([
  {sourceId:"same",languageBase:"en",sourceType:"work"},
  {sourceId:"same",languageBase:"es",sourceType:"work"}
 ]),{code:"SOURCE_REGISTRY_INVALID"});
 assert.throws(()=>createRuntime30CoveragePrioritizedAcquisitionQueue([
  {sourceId:"missing-language",sourceType:"work"}
 ]),{code:"SOURCE_REGISTRY_INVALID"});
});

test("bounds concurrent approved-source acquisition and preserves registry order",async()=>{
 const sources=Array.from({length:12},(_,index)=>({sourceId:"source-"+index,languageBase:"en"}));
 let active=0,maximum=0;
 const result=await mapSourcesWithConcurrency(sources,4,async(source,index)=>{
  active++;
  maximum=Math.max(maximum,active);
  await Promise.resolve();
  active--;
  return source.sourceId+":"+index;
 });
 assert.ok(maximum<=4);
 assert.deepEqual(result.results,sources.map((source,index)=>source.sourceId+":"+index));
 assert.deepEqual(result.failures,[]);
});

test("five source workers overlap without changing result order or exceeding the configured ceiling",async()=>{
 const sources=Array.from({length:15},(_,index)=>({sourceId:"five-worker-source-"+index,languageBase:"en"}));
 let active=0,maximum=0;
 const result=await mapSourcesWithConcurrency(sources,RUNTIME30_MAX_CONCURRENT_SOURCES,async source=>{
  active++;maximum=Math.max(maximum,active);
  await new Promise(resolve=>setTimeout(resolve,1));
  active--;
  return source.sourceId;
 });
 assert.equal(maximum,RUNTIME30_MAX_CONCURRENT_SOURCES);
 assert.deepEqual(result.results,sources.map(source=>source.sourceId));
 assert.deepEqual(result.failures,[]);
});
test("quarantines only transient upstream 5xx source failures while retaining successful acquisitions",async()=>{
 const sources=[
  {sourceId:"source-a",languageBase:"en"},
  {sourceId:"source-b",languageBase:"es"},
  {sourceId:"source-c",languageBase:"fr"},
 ];
  const attempts=new Map();
  const result=await mapSourcesWithConcurrency(sources,2,async source=>{
   attempts.set(source.sourceId,(attempts.get(source.sourceId)??0)+1);
   if(source.sourceId==="source-b")throw Object.assign(new Error("upstream unavailable"),{code:"SOURCE_HTTP_503"});
   return source.sourceId;
  },undefined,{retryDelayMs:0});
  assert.equal(attempts.get("source-b"),2);
  assert.deepEqual(result.results,["source-a",undefined,"source-c"]);
 assert.deepEqual(result.failures,[{sourceId:"source-b",languageBase:"es",errorCode:"SOURCE_HTTP_503"}]);
});

test("quarantines only Indonesian public-domain scan OCR timeouts and keeps other sources running",async()=>{
 const sources=[
  {sourceId:"id-scan-slow",languageBase:"id",sourceType:"commons-public-domain-scan"},
  {sourceId:"en-text",languageBase:"en",sourceType:"cc0-repository-file"},
  {sourceId:"id-text",languageBase:"id",sourceType:"common-voice-sentence-collector"}
 ];
 const result=await mapSourcesWithConcurrency(sources,3,async source=>{
  if(source.sourceId==="id-scan-slow")throw Object.assign(new Error("Tesseract timeout"),{code:"SOURCE_OCR_TIMEOUT"});
  return source.sourceId;
 });
 assert.deepEqual(result.results,[undefined,"en-text","id-text"]);
 assert.deepEqual(result.failures,[{sourceId:"id-scan-slow",languageBase:"id",errorCode:"SOURCE_OCR_TIMEOUT"}]);
});

test("quarantines malformed Gutenberg works after mirror failover without aborting other sources",async()=>{
 const sources=[
  {sourceId:"bad-gutenberg",languageBase:"el",sourceType:"project-gutenberg"},
  {sourceId:"good-gutenberg",languageBase:"el",sourceType:"project-gutenberg"},
  {sourceId:"good-cc0",languageBase:"fr",sourceType:"cc0-repository-file"}
 ];
 const result=await mapSourcesWithConcurrency(sources,2,async source=>{
  if(source.sourceId==="bad-gutenberg")
   throw Object.assign(new Error("all official mirrors returned malformed headers"),{code:"SOURCE_FORMAT_INVALID"});
  return source.sourceId;
 });
 assert.deepEqual(result.results,[undefined,"good-gutenberg","good-cc0"]);
 assert.deepEqual(result.failures,[{sourceId:"bad-gutenberg",languageBase:"el",errorCode:"SOURCE_FORMAT_INVALID"}]);
 await assert.rejects(()=>mapSourcesWithConcurrency([
  {sourceId:"bad-cc0",languageBase:"en",sourceType:"cc0-repository-file"}
 ],1,async()=>{throw Object.assign(new Error("malformed authorized source"),{code:"SOURCE_FORMAT_INVALID"});}),
 {code:"SOURCE_FORMAT_INVALID"});
});

test("quarantines only a MaCoCu source that exceeds its malformed-row ceiling after checksum validation",async()=>{
 const sources=[
  {sourceId:"macocu-uk-over-quarantine",languageBase:"uk",sourceType:"macocu-parallel-sentence-tsv"},
  {sourceId:"uk-common-voice",languageBase:"uk",sourceType:"common-voice-sentence-collector"}
 ];
 const result=await mapSourcesWithConcurrency(sources,2,async source=>{
  if(source.sourceId==="macocu-uk-over-quarantine")
   throw Object.assign(new Error("pinned MaCoCu file exceeded its wrong-width row ceiling"),{code:"SOURCE_QUARANTINE_LIMIT_EXCEEDED"});
  return source.sourceId;
 });
 assert.deepEqual(result.results,[undefined,"uk-common-voice"]);
 assert.deepEqual(result.failures,[{
  sourceId:"macocu-uk-over-quarantine",languageBase:"uk",errorCode:"SOURCE_QUARANTINE_LIMIT_EXCEEDED"
 }]);
 await assert.rejects(()=>mapSourcesWithConcurrency([
  {sourceId:"macocu-invalid-header",languageBase:"uk",sourceType:"macocu-parallel-sentence-tsv"}
 ],1,async()=>{
  throw Object.assign(new Error("invalid header/schema"),{code:"SOURCE_FORMAT_INVALID"});
 }),{code:"SOURCE_FORMAT_INVALID"});
 await assert.rejects(()=>mapSourcesWithConcurrency([
  {sourceId:"cc0-invalid",languageBase:"en",sourceType:"cc0-repository-file"}
 ],1,async()=>{
  throw Object.assign(new Error("not a MaCoCu quarantine event"),{code:"SOURCE_QUARANTINE_LIMIT_EXCEEDED"});
 }),{code:"SOURCE_QUARANTINE_LIMIT_EXCEEDED"});
});

test("quarantines a MaCoCu source with an insufficient filtered sample without cancelling other approved works",async()=>{
 const sources=[
  {sourceId:"macocu-tr-low-sample",languageBase:"tr",sourceType:"macocu-parallel-sentence-tsv"},
  {sourceId:"tr-public-domain-work",languageBase:"tr",sourceType:"cc0-repository-file"},
  {sourceId:"macocu-el-valid",languageBase:"el",sourceType:"macocu-parallel-sentence-tsv"}
 ];
 const result=await mapSourcesWithConcurrency(sources,3,async source=>{
  if(source.sourceId==="macocu-tr-low-sample")
   throw Object.assign(new Error("strict filters leave fewer than 6000 code points"),{code:"SOURCE_TEXT_TOO_SHORT"});
  return source.sourceId;
 });
 assert.deepEqual(result.results,[undefined,"tr-public-domain-work","macocu-el-valid"]);
 assert.deepEqual(result.failures,[{
  sourceId:"macocu-tr-low-sample",languageBase:"tr",errorCode:"SOURCE_TEXT_TOO_SHORT"
 }]);
 await assert.rejects(()=>mapSourcesWithConcurrency([
  {sourceId:"short-cc0-work",languageBase:"en",sourceType:"cc0-repository-file"}
 ],1,async()=>{
  throw Object.assign(new Error("approved work is unexpectedly too short"),{code:"SOURCE_TEXT_TOO_SHORT"});
 }),{code:"SOURCE_TEXT_TOO_SHORT"});
});

test("quarantines explicitly unproofread MCM work without aborting independent source acquisition",async()=>{
 const sources=[
  {sourceId:"mcm-spanish-unproofread",languageBase:"es",sourceType:"cc0-repository-file",textQuality:"machine-ocr-two-engine-97-percent-unproofread"},
  {sourceId:"es-approved-work",languageBase:"es",sourceType:"cc0-repository-file"},
  {sourceId:"id-approved-scan",languageBase:"id",sourceType:"commons-public-domain-scan"}
 ];
 const result=await mapSourcesWithConcurrency(sources,3,async source=>{
  if(source.sourceId==="mcm-spanish-unproofread"){
   assert.ok(isRuntime30McmEditorialQualityBlocked(source.textQuality));
   throw Object.assign(new Error("MCM text remains explicitly unproofread"),{code:"SOURCE_QUALITY_REVIEW_REQUIRED"});
  }
  return source.sourceId;
 });
 assert.deepEqual(result.results,[undefined,"es-approved-work","id-approved-scan"]);
 assert.deepEqual(result.failures,[{
  sourceId:"mcm-spanish-unproofread",
  languageBase:"es",
  errorCode:"SOURCE_QUALITY_REVIEW_REQUIRED"
 }]);
 // The same error code must remain fatal unless the source itself carries the
 // narrow MCM editorial-quality quarantine metadata.
 await assert.rejects(()=>mapSourcesWithConcurrency([
  {sourceId:"unclassified-quality-error",languageBase:"en",sourceType:"cc0-repository-file",textQuality:"verified"}
 ],1,async()=>{
  throw Object.assign(new Error("unclassified quality failure"),{code:"SOURCE_QUALITY_REVIEW_REQUIRED"});
 }),{code:"SOURCE_QUALITY_REVIEW_REQUIRED"});
});

test("coverage-prioritized queue unwraps reviewed MCM metadata before quarantining",async()=>{
 const sources=[
  {sourceId:"mcm-add-ko-0734b2bc",languageBase:"ko",sourceType:"cc0-repository-file",textQuality:"mixed-hanja-hangul-source-review-required"},
  {sourceId:"ko-approved-independent-work",languageBase:"ko",sourceType:"cc0-repository-file",textQuality:"reviewed"}
 ];
 const queue=createRuntime30CoveragePrioritizedAcquisitionQueue(sources);
 const result=await mapSourcesWithConcurrency(queue,2,async item=>{
  if(item.source.sourceId==="mcm-add-ko-0734b2bc"){
   assert.equal(isRuntime30McmEditorialQualityBlocked(item.source.textQuality),true);
   throw Object.assign(new Error("Editorial review is still required."),{code:"SOURCE_QUALITY_REVIEW_REQUIRED"});
  }
  return item.source.sourceId;
 });
 assert.deepEqual(result.results,[undefined,"ko-approved-independent-work"]);
 assert.deepEqual(result.failures,[{
  sourceId:"mcm-add-ko-0734b2bc",languageBase:"ko",errorCode:"SOURCE_QUALITY_REVIEW_REQUIRED"
 }]);
});

test("coverage-prioritized queue applies the MaCoCu-specific source retry budget from the wrapped source",async()=>{
 const source={sourceId:"macocu-prioritized-retry",languageBase:"uk",sourceType:"macocu-parallel-sentence-tsv"};
 const queue=createRuntime30CoveragePrioritizedAcquisitionQueue([source]);
 let attempts=0;
 const result=await mapSourcesWithConcurrency(queue,1,async item=>{
  assert.equal(item.source.sourceType,"macocu-parallel-sentence-tsv");
  attempts++;
  if(attempts<3)throw Object.assign(new Error("temporary MaCoCu rate limit"),{code:"SOURCE_HTTP_429"});
  return item.source.sourceId;
 },undefined,{maxSourceRetries:1,maxMacocuSourceRetries:2,retryDelayMs:0});
 assert.equal(attempts,3);
 assert.deepEqual(result.results,[source.sourceId]);
 assert.deepEqual(result.failures,[]);
});

test("checksum-bound MaCoCu quarantine skips only the measured file version before starting a worker",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="macocu-uk-en-10");
 assert.ok(source?.acquisitionQuarantine);
 const companion={...source,sourceId:"macocu-uk-en-eligible-fixture"};
 delete companion.acquisitionQuarantine;
 const queue=createRuntime30CoveragePrioritizedAcquisitionQueue([source,companion]);
 const quarantined=queue.find(item=>item.sourceId===source.sourceId);
 assert.equal(quarantined.authorizedSourceCount,2);
 assert.equal(quarantined.eligibleSourceCount,1);
 assert.equal(quarantined.preflightQuarantine.errorCode,"SOURCE_QUARANTINE_LIMIT_EXCEEDED");
 const workerStarts=[],preflightEvents=[];
 const result=await mapSourcesWithConcurrency(queue,1,async item=>{
  workerStarts.push(item.sourceId);
  return item.sourceId;
 },undefined,{
  applyPreflightQuarantines:true,
  onPreflightQuarantine:(item,record)=>preflightEvents.push({
   sourceId:item.source.sourceId,
   expectedMd5:record.expectedMd5,
   dataRowsSeen:record.dataRowsSeen
  })
 });
 assert.deepEqual(workerStarts,[companion.sourceId]);
 assert.deepEqual(result.results,[undefined,companion.sourceId]);
 assert.deepEqual(result.failures,[{
  sourceId:source.sourceId,languageBase:"uk",errorCode:"SOURCE_QUARANTINE_LIMIT_EXCEEDED"
 }]);
 assert.deepEqual(preflightEvents,[{
  sourceId:source.sourceId,expectedMd5:source.expectedMd5,dataRowsSeen:2_516_300
 }]);
 const bypassQueue=createRuntime30CoveragePrioritizedAcquisitionQueue([source],{applyPreflightQuarantines:false});
 const bypass=await mapSourcesWithConcurrency(bypassQueue,1,async item=>item.sourceId,undefined,{
  applyPreflightQuarantines:false
 });
 assert.deepEqual(bypass.results,[source.sourceId],
  "dependency-injected acquisition tests can exercise the adapter without consuming the production preflight record");
 assert.deepEqual(bypass.failures,[]);
});

test("does not repeat the complete Project Gutenberg mirror chain after transport retries are exhausted",async()=>{
 const sources=[{sourceId:"project-gutenberg-fr-fixture-1",languageBase:"fr",sourceType:"project-gutenberg"}];
 let attempts=0;
 const result=await mapSourcesWithConcurrency(sources,1,async()=>{
  attempts++;
  throw Object.assign(new Error("all registered Gutenberg mirrors exhausted"),{code:"SOURCE_NETWORK_RETRIES_EXHAUSTED"});
 });
 assert.equal(attempts,1,"the Gutenberg adapter has already tried its bounded rsync/HTTPS/curl routes");
 assert.deepEqual(result.results,[undefined]);
 assert.deepEqual(result.failures,[{
  sourceId:"project-gutenberg-fr-fixture-1",
  languageBase:"fr",
  errorCode:"SOURCE_NETWORK_RETRIES_EXHAUSTED"
 }]);
});

test("allows two additional HTTP 429 retries only for pinned MaCoCu archives",async()=>{
 const source={sourceId:"macocu-retry-fixture",languageBase:"zh",sourceType:"macocu-parallel-sentence-tsv"};
 let attempts=0;
 const retryEvents=[];
 const result=await mapSourcesWithConcurrency([source],1,async()=>{
  attempts++;
  if(attempts<3)throw Object.assign(new Error("temporary archive rate limit"),{code:"SOURCE_HTTP_429"});
  return "checksum-verified-after-retry";
 },undefined,{
  maxSourceRetries:1,
  maxMacocuSourceRetries:2,
  retryDelayMs:0,
  onRetry:(item,retryAttempt,errorCode)=>retryEvents.push({sourceId:item.sourceId,retryAttempt,errorCode})
 });
 assert.equal(attempts,3);
 assert.deepEqual(result.results,["checksum-verified-after-retry"]);
 assert.deepEqual(result.failures,[]);
 assert.deepEqual(retryEvents,[
  {sourceId:source.sourceId,retryAttempt:1,errorCode:"SOURCE_HTTP_429"},
  {sourceId:source.sourceId,retryAttempt:2,errorCode:"SOURCE_HTTP_429"}
 ]);
 const nonMacocu={sourceId:"ordinary-source",languageBase:"zh",sourceType:"cc0-repository-file"};
 let ordinaryAttempts=0;
 const ordinary=await mapSourcesWithConcurrency([nonMacocu],1,async()=>{
  ordinaryAttempts++;
  throw Object.assign(new Error("temporary transport failure"),{code:"SOURCE_NETWORK_RETRIES_EXHAUSTED"});
 },undefined,{maxSourceRetries:1,maxMacocuSourceRetries:2,retryDelayMs:0});
 assert.equal(ordinaryAttempts,2,"non-MaCoCu sources retain one source-level retry");
 assert.equal(ordinary.failures.length,1);
 await assert.rejects(()=>mapSourcesWithConcurrency([source],1,async()=>source,undefined,{maxMacocuSourceRetries:3}),
  {code:"INVALID_ARGUMENT"});
});

test("retries one transient source failure and accepts it only after a full successful acquisition",async()=>{
  const sources=[{sourceId:"source-recovered",languageBase:"da"}];
  let attempts=0;
  const events=[];
  const result=await mapSourcesWithConcurrency(sources,1,async()=>{
    attempts++;
    if(attempts===1)throw Object.assign(new Error("temporary TLS outage"),{code:"SOURCE_NETWORK_RETRIES_EXHAUSTED"});
    return "verified-after-retry";
  },undefined,{retryDelayMs:0,onRetry:(source,attempt,code)=>events.push({sourceId:source.sourceId,attempt,code})});
  assert.equal(attempts,2);
  assert.deepEqual(result.results,["verified-after-retry"]);
  assert.deepEqual(result.failures,[]);
  assert.deepEqual(events,[{sourceId:"source-recovered",attempt:1,code:"SOURCE_NETWORK_RETRIES_EXHAUSTED"}]);
});

test("preserves a fatal integrity error while another source is waiting for a retry",async()=>{
  const sources=[
    {sourceId:"fatal-integrity",languageBase:"en"},
    {sourceId:"transient-network",languageBase:"es"},
  ];
  const result=mapSourcesWithConcurrency(sources,2,async source=>{
    if(source.sourceId==="fatal-integrity"){
      await Promise.resolve();
      throw Object.assign(new Error("approved source hash mismatch"),{code:"SOURCE_HASH_MISMATCH"});
    }
    throw Object.assign(new Error("temporary network outage"),{code:"SOURCE_NETWORK_RETRIES_EXHAUSTED"});
  },undefined,{retryDelayMs:10000});
  await assert.rejects(()=>result,{code:"SOURCE_HASH_MISMATCH"});
});
test("does not retry permanent 404 responses at the source level",async()=>{
  let attempts=0;
  const result=await mapSourcesWithConcurrency([{sourceId:"missing",languageBase:"el"}],1,async()=>{
    attempts++;
    throw Object.assign(new Error("not found"),{code:"SOURCE_HTTP_404"});
  },undefined,{retryDelayMs:0});
  assert.equal(attempts,1);
  assert.deepEqual(result.failures,[{sourceId:"missing",languageBase:"el",errorCode:"SOURCE_HTTP_404"}]);
});

test("retries a transient 404 once for an exact authorized Commons PDF and quarantines a persistent 404",async()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-th-private-international-law-1936");
 assert.ok(source);
 let attempts=0;
 const retryEvents=[];
 const recovered=await mapSourcesWithConcurrency([source],1,async()=>{
  attempts++;
  if(attempts===1)throw Object.assign(new Error("temporary Commons file-not-found response"),{code:"SOURCE_HTTP_404"});
  return "verified-scan-after-retry";
 },undefined,{retryDelayMs:0,onRetry:(item,attempt,errorCode)=>retryEvents.push({sourceId:item.sourceId,attempt,errorCode})});
 assert.equal(attempts,2);
 assert.deepEqual(recovered.results,["verified-scan-after-retry"]);
 assert.deepEqual(recovered.failures,[]);
 assert.deepEqual(retryEvents,[{sourceId:source.sourceId,attempt:1,errorCode:"SOURCE_HTTP_404"}]);

 attempts=0;
 const missing=await mapSourcesWithConcurrency([source],1,async()=>{
  attempts++;
  throw Object.assign(new Error("Commons file remains unavailable"),{code:"SOURCE_HTTP_404"});
 },undefined,{retryDelayMs:0});
 assert.equal(attempts,2,"the retry remains bounded to one additional request");
 assert.deepEqual(missing.results,[undefined]);
 assert.deepEqual(missing.failures,[{sourceId:source.sourceId,languageBase:"th",errorCode:"SOURCE_HTTP_404"}]);
});

test("retries exhausted transient 408, 425 and 429 responses once before quarantining",async()=>{
 const sources=[
  {sourceId:"source-timeout",languageBase:"en"},
  {sourceId:"source-early-data",languageBase:"es"},
  {sourceId:"source-rate-limit",languageBase:"fr"},
  {sourceId:"source-ok",languageBase:"de"},
 ];
 const attempts=new Map();
 const retryEvents=[];
 const result=await mapSourcesWithConcurrency(sources,3,async source=>{
  attempts.set(source.sourceId,(attempts.get(source.sourceId)??0)+1);
  const status={"source-timeout":408,"source-early-data":425,"source-rate-limit":429}[source.sourceId];
  if(status)throw Object.assign(new Error("transient upstream response"),{code:"SOURCE_HTTP_"+status});
  return source.sourceId;
 },undefined,{
  retryDelayMs:0,
  onRetry:(source,retryAttempt,errorCode)=>retryEvents.push({sourceId:source.sourceId,retryAttempt,errorCode})
 });
 assert.equal(attempts.get("source-timeout"),2);
 assert.equal(attempts.get("source-early-data"),2);
 assert.equal(attempts.get("source-rate-limit"),2);
 assert.deepEqual(result.results,[undefined,undefined,undefined,"source-ok"]);
 assert.deepEqual(result.failures.map(item=>item.errorCode),["SOURCE_HTTP_408","SOURCE_HTTP_425","SOURCE_HTTP_429"]);
 assert.deepEqual(result.failures.map(item=>item.sourceId),["source-timeout","source-early-data","source-rate-limit"]);
 assert.deepEqual(retryEvents,[
  {sourceId:"source-timeout",retryAttempt:1,errorCode:"SOURCE_HTTP_408"},
  {sourceId:"source-early-data",retryAttempt:1,errorCode:"SOURCE_HTTP_425"},
  {sourceId:"source-rate-limit",retryAttempt:1,errorCode:"SOURCE_HTTP_429"}
 ]);
});

test("quarantines exhausted network and TLS retry failures without discarding successful sources",async()=>{
 const sources=[
  {sourceId:"source-network",languageBase:"en"},
  {sourceId:"source-tls",languageBase:"es"},
  {sourceId:"source-success",languageBase:"fr"},
 ];
  const attempts=new Map();
  const result=await mapSourcesWithConcurrency(sources,3,async source=>{
   attempts.set(source.sourceId,(attempts.get(source.sourceId)??0)+1);
   if(source.sourceId!=="source-success")throw Object.assign(new Error("network retries exhausted"),{code:"SOURCE_NETWORK_RETRIES_EXHAUSTED"});
   return source.sourceId;
  },undefined,{retryDelayMs:0});
  assert.equal(attempts.get("source-network"),2);
  assert.equal(attempts.get("source-tls"),2);
  assert.deepEqual(result.results,[undefined,undefined,"source-success"]);
 assert.deepEqual(result.failures,[
  {sourceId:"source-network",languageBase:"en",errorCode:"SOURCE_NETWORK_RETRIES_EXHAUSTED"},
  {sourceId:"source-tls",languageBase:"es",errorCode:"SOURCE_NETWORK_RETRIES_EXHAUSTED"},
 ]);
});
test("aborts already-running source downloads after a permanent acquisition failure",async()=>{
 const sources=[
  {sourceId:"source-fatal",languageBase:"en"},
  {sourceId:"source-in-flight",languageBase:"es"},
  {sourceId:"source-not-started",languageBase:"fr"},
 ];
 const started=[];
 let inFlightSignal;
 const result=mapSourcesWithConcurrency(sources,2,async(source,_index,signal)=>{
  started.push(source.sourceId);
  if(source.sourceId==="source-fatal"){
   await Promise.resolve();
   throw Object.assign(new Error("source integrity failure"),{code:"SOURCE_HASH_MISMATCH"});
  }
  if(source.sourceId==="source-in-flight"){
   inFlightSignal=signal;
   return await new Promise((resolve,reject)=>{
    if(signal.aborted)return reject(Object.assign(new Error("cancelled"),{code:"SOURCE_ACQUISITION_ABORTED"}));
    signal.addEventListener("abort",()=>reject(Object.assign(new Error("cancelled"),{code:"SOURCE_ACQUISITION_ABORTED"})),{once:true});
   });
  }
  return source.sourceId;
 });
 await assert.rejects(()=>result,{code:"SOURCE_HASH_MISMATCH"});
 assert.deepEqual(started,["source-fatal","source-in-flight"]);
 assert.ok(inFlightSignal,"the in-flight source worker must receive the internal cancellation signal");
});

test("does not quarantine permanent or non-HTTP source acquisition failures",async()=>{
 const sources=[
  {sourceId:"source-a",languageBase:"en"},
  {sourceId:"source-b",languageBase:"es"},
 ];
 await assert.rejects(
  ()=>mapSourcesWithConcurrency(sources,2,async source=>{
   if(source.sourceId==="source-b")throw Object.assign(new Error("rights or resource validation failure"),{code:"SOURCE_HTTP_400"});
   return source.sourceId;
  }),
  {code:"SOURCE_HTTP_400"},
 );
});

test("rejects unsafe source acquisition concurrency settings",async()=>{
 assert.equal(RUNTIME30_MAX_CONCURRENT_SOURCES,5);
 for(const concurrency of [0,-1,6,1.5,NaN]){
  await assert.rejects(
   ()=>mapSourcesWithConcurrency([{sourceId:"source-a",languageBase:"en"}],concurrency,async()=>true),
   {code:"INVALID_ARGUMENT"},
  );
 }
});

test("preserves the per-work public-domain license instead of relabeling it CC0",async()=>{
 const script=await readFile(new URL("../scripts/acquire-train-approved-literature-runtime30.mjs",import.meta.url),"utf8");
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const works=registry.sources.filter(source=>source.sourceType==="cc0-repository-file"&&source.sourceRepo==="tideswellgroup/multilingual-classics-markdown");
 assert.ok(works.length>0);
 assert.ok(works.every(source=>source.workLicense==="Public domain in the United States"&&source.collectionLicense==="CC0-1.0"));
 const dracor=registry.sources.find(source=>source.sourceId==="dracor-ro-carlanii-1849");
 assert.ok(dracor);
 assert.equal(dracor.workLicense,"Public domain in Romania");
 assert.equal(dracor.rightsJurisdiction,"Romania");
 assert.equal(dracor.collectionLicense,"CC0-1.0");
 assert.match(script,/license:item\.license/u);
 assert.doesNotMatch(script,/license:"CC0-1\.0",sourceUrl:mcmUrl\(source\)/u);
});



test("all direct acquisition and legal-proof endpoints in scan, Korean and Gutenberg sources pass the exact source URL policy",()=>{
 const fields=[
  "sourceUrl","rightsProofUrl","authorProofUrl","editorProofUrl","lawProofUrl",
  "brazilLawProofUrl","editionProofUrl","secondaryAuthorProofUrl","spainTransitionalLawProofUrl"
 ];
 const rejected=[];
 let checked=0;
 for(const source of registry.sources){
  const directFamily=source.sourceType.startsWith("commons-")||
   source.sourceType==="korean-expired-work-plaintext"||
   source.sourceType==="project-gutenberg";
  const directFields=directFamily?fields:
   source.sourceType==="macocu-parallel-sentence-tsv"?["licenseProofUrl"]:[];
  for(const field of directFields){
   const url=source[field];
   if(typeof url!=="string")continue;
   checked++;
   try{assertRuntime30SourceUrlAllowlisted(url);}
   catch(error){rejected.push({sourceId:source.sourceId,field,code:error?.code??"UNKNOWN"});}
  }
  const brazilProof=source.additionalRightsEvidence?.proofUrl;
  if(directFamily&&typeof brazilProof==="string"){
   checked++;
   try{assertRuntime30SourceUrlAllowlisted(brazilProof);}
   catch(error){rejected.push({sourceId:source.sourceId,field:"additionalRightsEvidence.proofUrl",code:error?.code??"UNKNOWN"});}
  }
 }
 assert.equal(registry.sources.length,350);
 assert.ok(checked>=200,"the audit must cover the complete set of direct scan/statutory/Gutenberg endpoints");
 assert.deepEqual(rejected,[]);
});

test("ANTTlegis is allowed only as the exact official HTTPS host",()=>{
 const exact="https://anttlegis.antt.gov.br/action/ActionDatalegis.php?acao=abrirTextoAto&cod_menu=7145&cod_modulo=420";
 assert.equal(assertRuntime30SourceUrlAllowlisted(exact),true);
 for(const unapproved of [
  "http://anttlegis.antt.gov.br/action/ActionDatalegis.php",
  "https://www.anttlegis.antt.gov.br/action/ActionDatalegis.php",
  "https://anttlegis.antt.gov.br.evil.example/action/ActionDatalegis.php"
 ]){
  assert.throws(()=>assertRuntime30SourceUrlAllowlisted(unapproved),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 }
});

test("Tamil author biography is allowed only by its exact owner-pinned HTTPS URL",()=>{
 const exact="https://tamil.wiki/wiki/A._Muthuthambi_Pillai";
 assert.equal(assertRuntime30SourceUrlAllowlisted(exact),true);
 for(const unapproved of [
  "https://tamil.wiki/wiki/Other_Author",
  "https://tamil.wiki/wiki/A._Muthuthambi_Pillai?redirect=1",
  "http://tamil.wiki/wiki/A._Muthuthambi_Pillai"
 ]){
  assert.throws(()=>assertRuntime30SourceUrlAllowlisted(unapproved),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 }
});

test("Persian Iranica authority pages pass only by their two exact owner-pinned HTTPS URLs",async()=>{
 const urls=[
  "https://www.iranicaonline.org/articles/cahar-maqala/",
  "https://www.iranicaonline.org/articles/qazvini-mohammad/"
 ];
 const requested=[];
 for(const url of urls){
  const bytes=await getBytes(url,"Persian Iranica authority fixture",1024,{
   fetchImpl:async(requestUrl,options)=>{
    requested.push({url:requestUrl,redirect:options.redirect});
    return {ok:true,status:200,url:requestUrl,arrayBuffer:async()=>new TextEncoder().encode("pinned authority page").buffer};
   },
   sleepImpl:async()=>{}
  });
  assert.equal(new TextDecoder().decode(bytes),"pinned authority page");
 }
 assert.deepEqual(requested,urls.map(url=>({url,redirect:"manual"})));
 for(const url of [
  "https://www.iranicaonline.org/articles/unlisted-record/",
  "https://evil.iranicaonline.org/articles/cahar-maqala/",
  "http://www.iranicaonline.org/articles/cahar-maqala/"
 ]){
  let calls=0;
  await assert.rejects(()=>getBytes(url,"unapproved Iranica endpoint",1024,{
   fetchImpl:async()=>{calls++;throw new Error("must not request an unpinned endpoint");}
  }),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
  assert.equal(calls,0,url);
 }
});

test("Persian Iranica authority redirects cannot expand the exact endpoint allowlist",async()=>{
 let calls=0;
 await assert.rejects(()=>getBytes(
  "https://www.iranicaonline.org/articles/cahar-maqala/",
  "Persian Iranica redirect fixture",1024,{
   fetchImpl:async(url,options)=>{
    calls++;
    assert.equal(options.redirect,"manual");
    return {ok:false,status:302,headers:{get:()=>"https://www.iranicaonline.org/articles/unlisted-record/"}};
   },
   sleepImpl:async()=>{}
  }
 ),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 assert.equal(calls,1);
});

test("blocks a disallowed redirect before requesting its destination",async()=>{
 let calls=0;
 await assert.rejects(()=>getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","redirect fixture",100,{
  fetchImpl:async(url,options)=>{
   calls++;
   assert.equal(options.redirect,"manual");
   return {ok:false,status:302,headers:{get:()=> "https://example.invalid/collect"}};
  },
  sleepImpl:async()=>{}
 }),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 assert.equal(calls,1);
});
test("follows only explicitly validated HTTPS redirects within the source host allowlist",async()=>{
 const requested=[];
 const bytes=await getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","redirect fixture",100,{
  fetchImpl:async(url,options)=>{
   requested.push({url,redirect:options.redirect});
   if(requested.length===1)return {ok:false,status:302,headers:{get:()=>"/owner/repo/pinned.txt"}};
   return {ok:true,status:200,url,arrayBuffer:async()=>new TextEncoder().encode("approved text").buffer};
  },
  sleepImpl:async()=>{}
 });
 assert.equal(new TextDecoder().decode(bytes),"approved text");
 assert.deepEqual(requested,[
  {url:"https://raw.githubusercontent.com/owner/repo/file.txt",redirect:"manual"},
  {url:"https://raw.githubusercontent.com/owner/repo/pinned.txt",redirect:"manual"}
 ]);
});
test("allows only the exact documented Hugging Face AWS CDN redirect host",async()=>{
 const requested=[];
 const bytes=await getBytes("https://huggingface.co/datasets/fixture/resolve/0123456789abcdef/data.csv.gz","Hugging Face fixture",100,{
  fetchImpl:async(url,options)=>{
   requested.push({url,redirect:options.redirect});
   if(requested.length===1)return {ok:false,status:302,headers:{get:()=>"https://us.aws.cdn.hf.co/xet-bridge-us/fixture/data.csv.gz"}};
   return {ok:true,status:200,url,arrayBuffer:async()=>new TextEncoder().encode("pinned bytes").buffer};
  },
  sleepImpl:async()=>{}
 });
 assert.equal(new TextDecoder().decode(bytes),"pinned bytes");
 assert.deepEqual(requested,[
  {url:"https://huggingface.co/datasets/fixture/resolve/0123456789abcdef/data.csv.gz",redirect:"manual"},
  {url:"https://us.aws.cdn.hf.co/xet-bridge-us/fixture/data.csv.gz",redirect:"manual"}
 ]);
});

test("does not wildcard-allow unlisted Hugging Face CDN subdomains",async()=>{
 let calls=0;
 await assert.rejects(()=>getBytes("https://huggingface.co/datasets/fixture/resolve/0123456789abcdef/data.csv.gz","invalid Hugging Face redirect",100,{
  fetchImpl:async()=>{
   calls++;
   return {ok:false,status:302,headers:{get:()=>"https://evil.us.aws.cdn.hf.co/data.csv.gz"}};
  },
  sleepImpl:async()=>{}
 }),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 assert.equal(calls,1);
});

test("rejects credential-bearing source URLs",async()=>{
 let calls=0;
 await assert.rejects(()=>getBytes("https://user:pass@raw.githubusercontent.com/owner/repo/file.txt","credential fixture",100,{
  fetchImpl:async()=>{calls++;throw new Error("must not request");}
 }),{code:"SOURCE_HOST_NOT_ALLOWLISTED"});
 assert.equal(calls,0);
});

test("rejects redirect chains beyond five hops before requesting a sixth destination",async()=>{
 let calls=0;
 await assert.rejects(()=>getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","redirect limit fixture",100,{
  fetchImpl:async(url,options)=>{
   calls++;
   assert.equal(options.redirect,"manual");
   return {ok:false,status:302,headers:{get:()=>"next-"+calls+".txt"}};
  },
  sleepImpl:async()=>{}
 }),{code:"SOURCE_REDIRECT_INVALID"});
 assert.equal(calls,6);
});
test("rejects redirects without a Location header without retrying or following them",async()=>{
 let calls=0;
 await assert.rejects(()=>getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","missing location fixture",100,{
  fetchImpl:async()=>{calls++;return {ok:false,status:301,headers:{get:()=>null}};},
  sleepImpl:async()=>{}
 }),{code:"SOURCE_REDIRECT_INVALID"});
 assert.equal(calls,1);
});

test("aborts corpus acquisition before any network request when the caller signal is cancelled",async()=>{
 const controller=new AbortController();
 controller.abort();
 let calls=0;
 await assert.rejects(
  ()=>getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","cancelled fixture",100,{
   signal:controller.signal,
   fetchImpl:async()=>{calls++;throw new Error("must not request");},
  }),
  {code:"SOURCE_ACQUISITION_ABORTED"},
 );
 assert.equal(calls,0);
});

test("propagates caller cancellation during an in-flight corpus request without retrying",async()=>{
 const controller=new AbortController();
 let calls=0;
 await assert.rejects(
  ()=>getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","in-flight cancellation fixture",100,{
   signal:controller.signal,
   fetchImpl:async(_url,options)=>{
    calls++;
    assert.equal(options.signal.aborted,false);
    controller.abort();
    throw Object.assign(new Error("request aborted"),{name:"AbortError"});
   },
   sleepImpl:async()=>{throw new Error("cancelled requests must not back off");},
  }),
  {code:"SOURCE_ACQUISITION_ABORTED"},
 );
 assert.equal(calls,1);
});

test("stops scheduling new source downloads when the acquisition pool is cancelled",async()=>{
 const controller=new AbortController();
 const sources=[
  {sourceId:"source-one",languageBase:"en"},
  {sourceId:"source-two",languageBase:"es"},
  {sourceId:"source-three",languageBase:"fr"},
 ];
 let calls=0;
 await assert.rejects(
  ()=>mapSourcesWithConcurrency(sources,1,async source=>{
   calls++;
   assert.equal(source.sourceId,"source-one");
   controller.abort();
   return source.sourceId;
  },controller.signal),
  {code:"SOURCE_ACQUISITION_ABORTED"},
 );
 assert.equal(calls,1);
});

test("shared source cancellation does not propagate a sibling SOURCE_* failure as this source's own failure",async()=>{
 const controller=new AbortController();
 let calls=0;
 await assert.rejects(
  ()=>getBytes("https://raw.githubusercontent.com/owner/repo/file.txt","cancelled sibling fixture",100,{
   signal:controller.signal,
   fetchImpl:async()=>{
    calls++;
    const siblingFailure=Object.assign(new Error("another source had a permanent format failure"),{code:"SOURCE_FORMAT_INVALID"});
    controller.abort(siblingFailure);
    throw controller.signal.reason;
   },
   sleepImpl:async()=>{throw new Error("cancelled requests must not back off");},
  }),
  {code:"SOURCE_ACQUISITION_ABORTED"},
 );
 assert.equal(calls,1);
});


test("MCM Turkish story extractor returns one exact H2 body and excludes sibling stories",()=>{
 const markdown=[
  "---","title: Seçme Hikâyeler","---",
  "## Kaşağı","K".repeat(700),
  "## Pembe İncili Kaftan","P".repeat(800),
  "## Falaka","F".repeat(700),
  "## Diyet","D".repeat(700)
 ].join("\n");
 const selected=extractRuntime30McmStorySegment(markdown,"Pembe İncili Kaftan");
 assert.equal(selected,"P".repeat(800));
 assert.equal(selected.includes("Kaşağı"),false);
 assert.equal(selected.includes("Falaka"),false);
  assert.equal(extractRuntime30McmStorySegment(markdown,"Falaka"),"F".repeat(700));
  assert.equal(extractRuntime30McmStorySegment(markdown,"Diyet"),"D".repeat(700));
 assert.throws(()=>extractRuntime30McmStorySegment(markdown,"Missing story"),{code:"SOURCE_SEGMENT_HEADING_INVALID"});
 assert.throws(()=>extractRuntime30McmStorySegment(markdown+"\n## Pembe İncili Kaftan\n"+"Q".repeat(700),"Pembe İncili Kaftan"),{code:"SOURCE_SEGMENT_HEADING_INVALID"});
});

test("MCM acquisition segments the original Markdown before generic heading normalization",()=>{
 const rawMarkdown=[
  "---","title: Seçme Hikâyeler","language: tr","---",
  "## Kaşağı","K".repeat(700),
  "## Pembe İncili Kaftan","P".repeat(800),
  "## Falaka","F".repeat(700),
  "## Diyet","D".repeat(700),
  "## Başını Vermeyen Şehit","S".repeat(700)
 ].join("\n");
 const selected=normalizeRuntime30McmSourceText(rawMarkdown,"Pembe İncili Kaftan");
 assert.equal(selected,"P".repeat(800));
 assert.equal(selected.includes("Kaşağı"),false);
 assert.equal(selected.includes("Falaka"),false);
 assert.equal(selected.includes("Başını Vermeyen Şehit"),false);
  assert.equal(normalizeRuntime30McmSourceText(rawMarkdown,"Diyet"),"D".repeat(700));
 assert.throws(()=>normalizeRuntime30McmSourceText(rawMarkdown,"Missing story"),{code:"SOURCE_SEGMENT_HEADING_INVALID"});
 assert.equal(normalizeRuntime30McmSourceText(rawMarkdown,undefined).includes("## Pembe İncili Kaftan"),false);
});

test("MCM Turkish story source versions bind the exact segment title, while non-segment source versions remain stable",()=>{
 const base={
  sourceCommit:"9b46e42725b2a7409d057eed93498682a3801099",
  path:"books/tr/Ömer Seyfettin/Seçme Hikâyeler.md"
 };
 const pembe=resolveRuntime30SourceVersion({...base,segmentTitle:"Pembe İncili Kaftan"});
 const kasagi=resolveRuntime30SourceVersion({...base,segmentTitle:"Kaşağı"});
 const falaka=resolveRuntime30SourceVersion({...base,segmentTitle:"Falaka"});
 const diyet=resolveRuntime30SourceVersion({...base,segmentTitle:"Diyet"});
 const noSegment=resolveRuntime30SourceVersion(base);
 assert.equal(pembe,"git:"+base.sourceCommit+":"+base.path+"#story:Pembe%20%C4%B0ncili%20Kaftan");
 const registryPembe=registry.sources.find(source=>source.sourceId==="mcm-tr-story-pembe-incili-kaftan-1917");
 const rawSha256="a".repeat(64);
 assert.equal(resolveRuntime30SourceVersion(registryPembe,rawSha256),"git:"+registryPembe.sourceCommit+":"+registryPembe.path+"#story:"+encodeURIComponent(registryPembe.segmentTitle));
 assert.notEqual(pembe,kasagi);
 assert.notEqual(falaka,diyet);
 assert.notEqual(falaka,pembe);
 assert.notEqual(diyet,pembe);
 assert.equal(noSegment,"git:"+base.sourceCommit+":"+base.path);
});


test("Soranoha acquisition admits only hash-pinned, single-author public-domain Japanese plaintext",async()=>{
 const original=registry.sources.find(item=>item.sourceType==="soranoha-public-domain-plaintext");
 assert.ok(original);
 const bytes=new TextEncoder().encode(("日本語の文章です。これは本文の検証用データです。\n").repeat(1200));
 const blobSha256=createHash("sha256").update(bytes).digest("hex");
 const source={...original,blobSha256,blobBytes:bytes.length,path:"blobs/sha256/"+blobSha256.slice(0,2)+"/"+blobSha256};
 const proof={
  manifestSha256:source.releaseId,catalogSha256:source.catalogSha256,
  manifest:{rights:{encoding:"CC0-1.0"},catalog:"snh:1:catalog:"+source.catalogSha256,
   works:[{slug:source.workSlug,rights:"public-domain",artifacts:[{type:"plaintext",id:"snh:1:plaintext:"+blobSha256,bytes:bytes.length}]}]},
  catalog:{works:[{slug:source.workSlug,rights:"public-domain",title:source.title,
   contributors:[{family_name:source.author.split(" ")[0],given_name:source.author.split(" ").slice(1).join(" "),relation_to_work:"著者"}],
   first_published:String(source.firstPublicationYear)}]},
  rightsText:"The underlying works are public domain where stated. The encoding is CC0 and some works have CC BY metadata."
 };
 const result=await acquireRuntime30SoranohaWork(source,proof,{
  fetchImpl:async url=>({ok:true,status:200,url,headers:{get:()=>String(bytes.length)},
   arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)}),maxAttempts:1
 });
 assert.equal(result.rawSha256,blobSha256);
 assert.equal(result.rawBytes,bytes.length);
 assert.equal(result.license,"Public domain in Japan");
 assert.equal(result.acquisitionRoute,"soranoha-pinned-content-addressed-plaintext");
 assert.equal(result.sourceBlobSha256,blobSha256);
 assert.equal(result.textSha256,createHash("sha256").update(result.text,"utf8").digest("hex"));
 assert.equal(result.text,new TextDecoder().decode(bytes).normalize("NFC").trim());
});

test("Soranoha acquisition rejects CC-BY text even when its release uses CC0 encoding",async()=>{
 const original=registry.sources.find(item=>item.sourceType==="soranoha-public-domain-plaintext");
 const bytes=new TextEncoder().encode("日本語の本文。".repeat(1000));
 const digest=createHash("sha256").update(bytes).digest("hex");
 const source={...original,blobSha256:digest,blobBytes:bytes.length,path:"blobs/sha256/"+digest.slice(0,2)+"/"+digest};
 const proof={manifestSha256:source.releaseId,catalogSha256:source.catalogSha256,
  manifest:{rights:{encoding:"CC0-1.0"},catalog:"snh:1:catalog:"+source.catalogSha256,
   works:[{slug:source.workSlug,rights:"CC-BY-4.0",artifacts:[{type:"plaintext",id:"snh:1:plaintext:"+digest,bytes:bytes.length}]}]},
  catalog:{works:[]},rightsText:"The underlying works CC0 CC BY"};
 await assert.rejects(()=>acquireRuntime30SoranohaWork(source,proof,{fetchImpl:async()=>{throw new Error("must not download rejected work");}}),{code:"SOURCE_LICENSE_DENIED"});
});

test("Soranoha acquisition rejects a translation or a multi-contributor record",async()=>{
 const original=registry.sources.find(item=>item.sourceType==="soranoha-public-domain-plaintext");
 const bytes=new TextEncoder().encode("日本語の本文。".repeat(1000));
 const digest=createHash("sha256").update(bytes).digest("hex");
 const source={...original,blobSha256:digest,blobBytes:bytes.length,path:"blobs/sha256/"+digest.slice(0,2)+"/"+digest};
 const proof={manifestSha256:source.releaseId,catalogSha256:source.catalogSha256,
  manifest:{rights:{encoding:"CC0-1.0"},catalog:"snh:1:catalog:"+source.catalogSha256,
   works:[{slug:source.workSlug,rights:"public-domain",artifacts:[{type:"plaintext",id:"snh:1:plaintext:"+digest,bytes:bytes.length}]}]},
  catalog:{works:[{slug:source.workSlug,rights:"public-domain",title:source.title,
   contributors:[{family_name:source.author.split(" ")[0],given_name:source.author.split(" ").slice(1).join(" "),relation_to_work:"著者"},
    {family_name:"翻訳",given_name:"者",relation_to_work:"翻訳"}],first_published:String(source.firstPublicationYear)}]},
  rightsText:"The underlying works CC0 CC BY"};
 await assert.rejects(()=>acquireRuntime30SoranohaWork(source,proof,{fetchImpl:async()=>{throw new Error("must not download rejected work");}}),{code:"SOURCE_AUTHORSHIP_INVALID"});
});

import {
 parseRuntime30NbdigitalFilename,
 selectRuntime30NbdigitalFilename,
 RUNTIME30_NBDIGITAL_DEFAULT_MINIMUM_OCR_CONFIDENCE
} from "../scripts/nbdigital-public-domain-selector.mjs";

test("NBdigital filename parser separates Bokmal and Nynorsk and preserves source provenance",()=>{
 assert.equal(RUNTIME30_NBDIGITAL_DEFAULT_MINIMUM_OCR_CONFIDENCE,0.95);
 const bokmal=parseRuntime30NbdigitalFilename(
  "digibok_2009032603016-1898-nob-980-Ibsen_Henrik-Brand_et_dramatisk_digt.txt"
 );
 assert.equal(bokmal.status,"parsed");
 assert.equal(bokmal.languageBase,"no");
 assert.equal(bokmal.locale,"nb-NO");
 assert.equal(bokmal.exactRegionalVariant,true);
 assert.equal(bokmal.publicationYear,1898);
 assert.equal(bokmal.ocrConfidence,0.98);
 assert.equal(bokmal.sourceUrn,"https://urn.nb.no/URN:NBN:no-nb_digibok_2009032603016");

 const nynorsk=parseRuntime30NbdigitalFilename(
  "digibok_2009032603017-1901-nno-990-Garborg_Arne-Hjaa_ho_mor.txt"
 );
 assert.equal(nynorsk.status,"parsed");
 assert.equal(nynorsk.languageBase,"no");
 assert.equal(nynorsk.locale,"nn-NO");
 assert.equal(nynorsk.exactRegionalVariant,true);
 assert.equal(nynorsk.ocrConfidence,0.99);
 assert.equal(nynorsk.authorSlug,"Garborg_Arne");
});

test("NBdigital selector excludes low OCR, mixed languages, unknown and ambiguous Norwegian",()=>{
 const lowOcr=selectRuntime30NbdigitalFilename(
  "digibok_2009032603016-1898-nob-876-Ibsen_Henrik-Brand_et_dramatisk_digt.txt"
 );
 assert.equal(lowOcr.status,"excluded");
 assert.equal(lowOcr.reason,"OCR_CONFIDENCE_BELOW_MINIMUM");
 assert.equal(lowOcr.ocrConfidence,0.876);

 for(const languageCode of ["mul","und","nor","zxx"]){
  const parsed=parseRuntime30NbdigitalFilename(
   "digibok_2009032603016-1898-"+languageCode+"-990-Ibsen_Henrik-Brand.txt"
  );
  assert.notEqual(parsed.status,"parsed",languageCode+" must never be merged into a target profile");
 }
 assert.equal(parseRuntime30NbdigitalFilename(
  "digibok_2009032603016-1898-nob-eng-990-Ibsen_Henrik-Brand.txt"
 ).status,"invalid","mixed language codes do not match the single-code filename field");
 const accepted=selectRuntime30NbdigitalFilename(
  "digibok_2009032603016-1898-eng-950-Shakespeare_Henry-Hamlet.html"
 );
 assert.equal(accepted.status,"candidate-for-item-review");
 assert.equal(accepted.languageBase,"en");
 assert.equal(accepted.acquisitionAuthorized,false);
 assert.equal(accepted.trainingAuthorized,false);
 assert.equal(accepted.sha256Verified,false);
});

test("NBdigital filename parser rejects path traversal, malformed ids and impossible confidence values",()=>{
 assert.equal(parseRuntime30NbdigitalFilename("../digibok_2009032603016-1898-nob-990-a-title.txt").status,"invalid");
 assert.equal(parseRuntime30NbdigitalFilename("digibok_2009032603016-1898-nob-1001-a-title.txt").reason,"OCR_CONFIDENCE_OUT_OF_RANGE");
 assert.equal(parseRuntime30NbdigitalFilename("digibok_2009032603016-1898-nob-990-a-.txt").reason,"TITLE_SLUG_MISSING");
 assert.equal(parseRuntime30NbdigitalFilename("digibok_2009032603016-1898-nob-990--Title.txt").authorSlug,"");
 assert.throws(()=>selectRuntime30NbdigitalFilename("bad",{minimumOcrConfidence:1.1}),RangeError);
});

test("NBdigital filename mappings cover only explicit ISO single-language codes",()=>{
 const cases=[
  ["nob","no","nb-NO"],["nno","no","nn-NO"],["eng","en","en"],
  ["dan","da","da"],["deu","de","de"],["ger","de","de"],["fre","fr","fr"],["dut","nl","nl"],
  ["ita","it","it"],["rus","ru","ru"],["ces","cs","cs"],["cze","cs","cs"],["gre","el","el"],
  ["spa","es","es"],["pol","pl","pl"],["ara","ar","ar"],["por","pt","pt"],
  ["tur","tr","tr"],["jpn","ja","ja"],["kor","ko","ko"],["ind","id","id"],
  ["vie","vi","vi"],["tha","th","th"],["tam","ta","ta"],["hin","hi","hi"],
  ["ben","bn","bn"],["urd","ur","ur"],["fas","fa","fa"],["ukr","uk","uk"],
  ["ron","ro","ro"],["zho","zh","zh"],["heb","he","he"]
 ];
 for(const [code,base,locale] of cases){
  const parsed=parseRuntime30NbdigitalFilename("digibok_2009032603016-1898-"+code+"-999-a-title.txt");
  assert.equal(parsed.status,"parsed",code);
  assert.equal(parsed.languageBase,base,code);
  assert.equal(parsed.locale,locale,code);
 }
});

test("Urdu Commons scan verifies its exact binary pins, Public Domain Mark, author dates and Section 22 term",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ur-asbab-e-baghawat-e-hind-1864");
 assert.ok(source);assert.equal(assertApprovedTestValidationSource(source),true);
 const rights=["Asbab-e-Baghawat-e-Hind","1864","4,653,472","7ddf4c20cef4620835023515d3014cb39c3a6fc3","65 pages","Public domain in its country of origin","author's life plus 70 years or fewer","free of known restrictions under copyright law","Creative Commons Public Domain Mark 1.0"].join(" ");
 const author="Sir Syed Ahmad Khan was born on October 17, 1817. He died on March 27, 1898.";
 const law="SECTION 22. Published within the lifetime of the author until sixty years from the beginning of the calendar year next following the year in which the author dies.";
 const proof=verifyRuntime30UrduRightsEvidence(source,rights,author,law,{currentYear:2026});
 assert.equal(proof.publicDomainFrom,"1959-01-01");assert.equal(proof.verifiedSha1,source.expectedFileSha1);assert.equal(proof.verifiedFileBytes,source.expectedFileBytes);
 assert.throws(()=>verifyRuntime30UrduRightsEvidence(source,rights.replace(source.expectedFileSha1,"0".repeat(40)),author,law,{currentYear:2026}),{code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>assertApprovedTestValidationSource({...source,expectedFileBytes:source.expectedFileBytes+1}),{code:"SOURCE_NOT_ALLOWLISTED"});
 const bytes=new Uint8Array([1,2,3]),sha=createHash("sha1").update(bytes).digest("hex");
 assert.equal(verifyRuntime30UrduPdfPins({...source,expectedFileBytes:3,expectedFileSha1:sha},bytes),true);
 assert.throws(()=>verifyRuntime30UrduPdfPins({...source,expectedFileBytes:4,expectedFileSha1:sha},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
 assert.throws(()=>verifyRuntime30UrduPdfPins({...source,expectedFileBytes:3,expectedFileSha1:"0".repeat(40)},bytes),{code:"SOURCE_FILE_HASH_MISMATCH"});
});

test("supplemental territorial rights never rewrite the exact primary workLicense label",()=>{
 const urdu=registry.sources.find(item=>item.sourceId==="commons-ur-deewan-e-muneer-1847");
 const arabic=registry.sources.find(item=>item.sourceId==="commons-ar-bughyat-al-multamis-1884");
 assert.ok(urdu&&arabic);
 assert.ok(urdu.additionalRightsEvidence&&arabic.additionalRightsEvidence);
 assert.equal(urdu.workLicense,"Public domain in India");
 assert.equal(arabic.workLicense,"Public domain in Spain");
 assert.equal(resolveRuntime30AcquiredWorkLicense(urdu),urdu.workLicense);
 assert.equal(resolveRuntime30AcquiredWorkLicense(arabic),arabic.workLicense);
 assert.equal(urdu.additionalRightsEvidence.jurisdiction,"Brazil");
 assert.equal(arabic.additionalRightsEvidence.jurisdiction,"Brazil");
 assert.equal(urdu.additionalRightsEvidence.article,41);
 assert.equal(arabic.additionalRightsEvidence.article,41);
 assert.throws(()=>resolveRuntime30AcquiredWorkLicense({...urdu,workLicense:"Public domain in India and Brazil"}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>resolveRuntime30AcquiredWorkLicense({...urdu,workLicense:""}),{code:"SOURCE_NOT_ALLOWLISTED"});
});

test("Deewan-e-muneer verifies the complete 1847 Urdu edition and dual India/Brazil public-domain terms",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ur-deewan-e-muneer-1847");
 assert.ok(source);assert.equal(assertApprovedTestValidationSource(source),true);
 const rights=["Deewan-e-muneer","1847","37,595,136","616c4b92722a9e8a05c0aee4e2734432bedfbd86","332 pages","Public domain in its country of origin","author's life plus 100 years or fewer","free of known restrictions under copyright law","Creative Commons Public Domain Mark 1.0"].join(" ");
 const author="Muneer Shikohabadi / Syed Ismail Hussain was born in 1814 and died in 1880.";
 const indiaLaw="SECTION 22. Published within the lifetime of the author until sixty years from the beginning of the calendar year next following the year in which the author dies.";
 const proof=verifyRuntime30UrduRightsEvidence(source,rights,author,indiaLaw,{currentYear:2026});
 assert.equal(proof.publicDomainFrom,"1941-01-01");
 assert.equal(proof.verifiedSha1,"616c4b92722a9e8a05c0aee4e2734432bedfbd86");
 assert.equal(proof.verifiedFileBytes,37595136);
 assert.equal(resolveRuntime30AcquiredWorkLicense(source),source.workLicense);
 const brazilLaw=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento, obedecida a ordem sucessória da lei civil.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join(" ");
 const brazil=validateRuntime30BrazilianGutenbergRights(source,brazilLaw);
 assert.equal(brazil.article,41);
 assert.equal(brazil.latestAuthorDeathYear,1880);
 assert.equal(brazil.publicDomainFrom,"1951-01-01");
 assert.throws(()=>validateRuntime30BrazilianGutenbergRights({...source,additionalRightsEvidence:{...source.additionalRightsEvidence,publicDomainFrom:"1950-01-01"}},brazilLaw),{code:"SOURCE_NOT_ALLOWLISTED"});
});


test("Huqooq-e-Niswan verifies its pinned 1898 Urdu scan and India/Brazil public-domain terms",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ur-huqooq-e-niswan-1898");
 assert.ok(source);assert.equal(assertApprovedTestValidationSource(source),true);
 const rights=["Huqooq - E - Niswan","1898","15,512,527","463b81f3cec0ae6b284af7e94b25a08cc7cbb497","191 pages",
  "Public domain in its country of origin","author's life plus 100 years or fewer",
  "free of known restrictions under copyright law","Creative Commons Public Domain Mark 1.0"].join(" ");
 const author="Maulwi Syed Mumtaz Ali (1860–1935); born 27 September 1860; died 15 June 1935.";
 const indiaLaw="SECTION 22. Published within the lifetime of the author until sixty years from the beginning of the calendar year next following the year in which the author dies.";
 const proof=verifyRuntime30UrduRightsEvidence(source,rights,author,indiaLaw,{currentYear:2026});
 assert.equal(proof.publicDomainFrom,"1996-01-01");
 assert.equal(proof.verifiedSha1,"463b81f3cec0ae6b284af7e94b25a08cc7cbb497");
 assert.equal(proof.verifiedFileBytes,15512527);
 assert.equal(proof.expectedPageCount,191);
 const brazilLaw=[
  "LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.",
  "Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento, obedecida a ordem sucessória da lei civil.",
  "Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."
 ].join(" ");
 const brazil=validateRuntime30BrazilianGutenbergRights(source,brazilLaw);
 assert.equal(brazil.article,41);
 assert.equal(brazil.latestAuthorDeathYear,1935);
 assert.equal(brazil.publicDomainFrom,"2006-01-01");
 assert.equal(resolveRuntime30AcquiredWorkLicense(source),source.workLicense);
 assert.throws(()=>assertApprovedTestValidationSource({...source,expectedFileBytes:source.expectedFileBytes+1}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>assertApprovedTestValidationSource({...source,additionalRightsEvidence:{...source.additionalRightsEvidence,publicDomainFrom:"2005-01-01"}}),{code:"SOURCE_NOT_ALLOWLISTED"});
});


test("Bagh-E-Shad verifies its exact 1892 Urdu edition, Commons pins and India/Brazil terms",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ur-bagh-e-shad-1892");
 assert.ok(source);assert.equal(assertApprovedTestValidationSource(source),true);
 const rights=["Bagh-E-Shad","1892","18,778,973","c2f13d138146d6cb79515069eafb017b3f729c05","152 pages",
  "Public domain in its country of origin","author's life plus 100 years or fewer",
  "free of known restrictions under copyright law","Creative Commons Public Domain Mark 1.0"].join(" ");
 const author="Maharaja Sir Kishan Parashad Shad (1864–1940); Real Name: Kishan Parashad; Born 28 Jan 1864; Died 09 May 1940.";
 const indiaLaw="SECTION 22. Published within the lifetime of the author until sixty years from the beginning of the calendar year next following the year in which the author dies.";
 const proof=verifyRuntime30UrduRightsEvidence(source,rights,author,indiaLaw,{currentYear:2026});
 assert.equal(proof.publicDomainFrom,"2001-01-01");
 assert.equal(proof.verifiedSha1,"c2f13d138146d6cb79515069eafb017b3f729c05");
 assert.equal(proof.verifiedFileBytes,18778973);assert.equal(proof.expectedPageCount,152);
 const brazilLaw=["LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.","Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento, obedecida a ordem sucessória da lei civil.","Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."].join(" ");
 const brazil=validateRuntime30BrazilianGutenbergRights(source,brazilLaw);
 assert.equal(brazil.latestAuthorDeathYear,1940);assert.equal(brazil.publicDomainFrom,"2011-01-01");
 assert.throws(()=>assertApprovedTestValidationSource({...source,expectedFileSha1:"0".repeat(40)}),{code:"SOURCE_NOT_ALLOWLISTED"});
});

test("Tota kahani uses the later 1828 authority death year and records its unavailable birth year",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ur-tota-kahani-1801");
 assert.ok(source);assert.equal(assertApprovedTestValidationSource(source),true);
 assert.equal(source.authorBirthYear,null);assert.equal(source.authorDeathYear,1828);
 const rights=["Tota kahani","1801","8,131,399","7a3d736fc18b2c8a4a2dc2df1c93811d4155a6ad","84 pages",
  "Public domain in its country of origin","author's life plus 70 years or fewer",
  "free of known restrictions under copyright law","Creative Commons Public Domain Mark 1.0"].join(" ");
 const author=[
  "Sayad Haider Bakhsh Haidri; birth 1768/69; Rekhta lists death in 1823.",
  "CiNii authority DA15193655: Ḥaidarī, Ḥaidar Bak̲h̲sh, d. 1828; aliases include Ḥaidar Bak̲h̲sh Ḥaidarī and Sayyid Ḥaidar Bak̲h̲sh Ḥaidarī."
 ].join(" ");
 const indiaLaw="SECTION 22. Published within the lifetime of the author until sixty years from the beginning of the calendar year next following the year in which the author dies.";
 const proof=verifyRuntime30UrduRightsEvidence(source,rights,author,indiaLaw,{currentYear:2026});
 assert.equal(proof.publicDomainFrom,"1889-01-01");
 assert.equal(proof.verifiedSha1,"7a3d736fc18b2c8a4a2dc2df1c93811d4155a6ad");
 assert.equal(proof.verifiedFileBytes,8131399);assert.equal(proof.expectedPageCount,84);
 const brazilLaw=["LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998.","Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento, obedecida a ordem sucessória da lei civil.","Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes."].join(" ");
 const brazil=validateRuntime30BrazilianGutenbergRights(source,brazilLaw);
 assert.equal(brazil.latestAuthorDeathYear,1828);assert.equal(brazil.publicDomainFrom,"1899-01-01");
 assert.throws(()=>assertApprovedTestValidationSource({...source,authorBirthYear:1768}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>assertApprovedTestValidationSource({...source,authorDeathYear:1823}),{code:"SOURCE_NOT_ALLOWLISTED"});
});

test("Bughyat al-multamis verifies separate medieval authorship, Spanish editor rights and Brazilian Article 41",()=>{
 const source=registry.sources.find(item=>item.sourceId==="commons-ar-bughyat-al-multamis-1884");
 assert.ok(source);assert.equal(assertApprovedTestValidationSource(source),true);
 const rights=["Bughyat al-multamis","Dabb, Amad ibn Yahy, d. 1202 or 3","Codera y Zaidín, Francisco, 1836-1917",
  "Ribera, Julián, 1858-1934","1884","28.65 MB","672 pages","Public domain in its country of origin",
  "Public Domain Mark 1.0","free of known restrictions under copyright law"].join(" ");
 const author="Ḍabbī, Abū Jaʿfar, 13th cent.; Ibn ʿAmīrah, Aḥmad ibn Yaḥyá, d. 1202 or 3; ابن عميرة, احمد بن يحيى.";
 const edition="Bughyat al-multamis fi tarikh rijal ahl al-Andalus; by Ibn ʿUmaira al-Dhabbi; edited by F. Codera and J. Ribera; Text in Arabic, introduction in Latin; printed in Madrid, 1884.";
 const codera="Codera Zaidin, Francisco (1836–1917); Fechas de existencia 1836-06-23 - 1917-11-06.";
 const ribera="Ribera, Julián (1858–1934); Fechas de existencia 1858-02-19 - 1934-05-02.";
 const spainLaw="Artículo 6. La propiedad intelectual corresponde a los autores durante su vida, y se trasmite a sus herederos testamentarios o legatarios por el término de ochenta años.";
 const transitional="Disposición transitoria cuarta. Autores fallecidos antes del 7 de diciembre de 1987. Los derechos de explotación de las obras creadas por autores fallecidos antes del 7 de diciembre de 1987 tendrán la duración prevista en la Ley de 10 de enero de 1879 sobre Propiedad Intelectual.";
 const proof=verifyRuntime30ArabicRightsEvidence(source,rights,author,spainLaw,{currentYear:2026,editionText:edition,
  additionalAuthorTexts:[codera,ribera],spainTransitionalLawText:transitional});
 assert.equal(proof.jurisdiction,"Spain");assert.equal(proof.originalAuthorDeathYear,1203);
 assert.equal(proof.latestEditorDeathYear,1934);assert.equal(proof.publicDomainFrom,"2015-01-01");
 const brazilLaw="LEI Nº 9.610, DE 19 DE FEVEREIRO DE 1998. Art. 41. Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento, obedecida a ordem sucessória da lei civil. Art. 42. Quando a obra literária, artística ou científica realizada em co-autoria for indivisível, o prazo previsto no artigo anterior será contado da morte do último dos co-autores sobreviventes.";
 const brazil=validateRuntime30BrazilianGutenbergRights(source,brazilLaw);
 assert.equal(brazil.article,41);assert.equal(brazil.latestAuthorDeathYear,1934);assert.equal(brazil.publicDomainFrom,"2005-01-01");
 assert.equal(resolveRuntime30AcquiredWorkLicense(source),source.workLicense);
 assert.throws(()=>assertApprovedTestValidationSource({...source,creatorDeathYear:1935}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>verifyRuntime30ArabicRightsEvidence(source,rights,author,spainLaw,{currentYear:2026,editionText:edition,
  additionalAuthorTexts:[codera,"Ribera, Julián (1858–1935)"],spainTransitionalLawText:transitional}),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

function createThaiOldBooksRowsFixture(){
 return RUNTIME30_THAI_OLDBOOK_TITLES.map((book,index)=>({
  id:"thai-oldbooks-row-"+String(index+1).padStart(3,"0"),
  book,
  author:"ผู้แต่ง "+String(index+1),
  text:("ภาษาไทยสำหรับการเรียนรู้และการทำความเข้าใจบริบททางภาษา ").repeat(150)
 }));
}

test("Thai Old Books Parquet schema requires the exact named book, author and text columns",()=>{
 const source=registry.sources.find(item=>item.sourceId==="thai-oldbooks-001");
 assert.ok(source);
 assert.deepEqual(
  validateRuntime30ThaiOldBooksParquetSchema(["author","book","text"],source),
  ["author","book","text"]
 );
 assert.throws(
  ()=>validateRuntime30ThaiOldBooksParquetSchema(["author","title","content"],source),
  error=>error?.code==="SOURCE_PARQUET_SCHEMA_INVALID"&&
   /book/u.test(error.message)&&/text/u.test(error.message)&&/author, title, content/u.test(error.message)
 );
 assert.throws(
  ()=>validateRuntime30ThaiOldBooksParquetSchema(["book","text"],source),
  {code:"SOURCE_PARQUET_SCHEMA_INVALID"}
 );
});

test("Thai Old Books Parquet rows require the exact 75-work title manifest, native text and author",()=>{
 const rows=createThaiOldBooksRowsFixture();
 const byTitle=validateRuntime30ThaiOldBooksRows(rows);
 assert.equal(byTitle.size,75);
 for(const title of RUNTIME30_THAI_OLDBOOK_TITLES)assert.ok(byTitle.has(title),title);
 const source=registry.sources.find(item=>item.sourceId==="thai-oldbooks-017");
 assert.ok(source);
 assert.equal(assertApprovedTestValidationSource(source),true);
 const selected=buildRuntime30ThaiOldBooksWorkText(source,byTitle);
 assert.equal(selected.title,source.title);
 assert.equal(selected.author,rows.find(row=>row.book===source.title).author);
 assert.equal(selected.text,rows.find(row=>row.book===source.title).text.normalize("NFC").trim());
 assert.ok(selected.sampledCodePoints>=4000);
 assert.throws(()=>buildRuntime30ThaiOldBooksWorkText(source,new Map(rows.map(row=>[row.book,row]))),
  {code:"SOURCE_PARQUET_SCHEMA_INVALID"});
});

test("Thai Old Books row validation rejects missing, duplicate, unlisted, authorless and underlength works",()=>{
 const rows=createThaiOldBooksRowsFixture();
 assert.throws(()=>validateRuntime30ThaiOldBooksRows(rows.slice(0,-1)),{code:"SOURCE_PARQUET_SCHEMA_INVALID"});
 const duplicate=rows.slice();duplicate[74]={...duplicate[74],book:duplicate[0].book};
 assert.throws(()=>validateRuntime30ThaiOldBooksRows(duplicate),{code:"SOURCE_METADATA_MISMATCH"});
 const unlisted=rows.slice();unlisted[0]={...unlisted[0],book:"Not in the pinned 75-title catalogue"};
 assert.throws(()=>validateRuntime30ThaiOldBooksRows(unlisted),{code:"SOURCE_METADATA_MISMATCH"});
 const noAuthor=rows.slice();noAuthor[0]={...noAuthor[0],author:"   "};
 assert.throws(()=>validateRuntime30ThaiOldBooksRows(noAuthor),{code:"SOURCE_METADATA_MISSING"});
 const tooShort=rows.slice();tooShort[0]={...tooShort[0],text:"ภาษาไทย"};
 assert.throws(()=>validateRuntime30ThaiOldBooksRows(tooShort),{code:"SOURCE_TEXT_TOO_SHORT"});
});

test("Thai Old Books preserves an absent source author without inventing attribution",()=>{
 const rows=createThaiOldBooksRowsFixture();
 rows[1]={...rows[1],author:null};
 const byTitle=validateRuntime30ThaiOldBooksRows(rows);
 const source=registry.sources.find(item=>item.sourceId==="thai-oldbooks-002");
 assert.ok(source);
 const selected=buildRuntime30ThaiOldBooksWorkText(source,byTitle);
 assert.equal(selected.title,source.title);
 assert.equal(selected.author,null);
 assert.equal(selected.authorAttributionStatus,"not-provided-by-source");
 assert.ok(selected.sampledCodePoints>=4000);
});

test("Thai Old Books rights proof binds the exact pinned CC0 card, legal deed and Thai Copyright Act",()=>{
 const source=registry.sources.find(item=>item.sourceId==="thai-oldbooks-001");
 assert.ok(source);
 const proof={
  readmeUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.readmeUrl,
  licenseUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.licenseUrl,
  rightsUrl:RUNTIME30_THAI_OLDBOOKS_SOURCE.rightsUrl,
  readmeText:"Thai Old Books dataset. This dataset collects books from Vajirayana library. All books are copyright expired in Thai law (50 years after the author's death). All books: 75 books. License: CC-0.",
  licenseText:"Creative Commons Legal Code. CC0 1.0 Universal.",
  lawText:"19. Subject to Sections 21 and 22, the term is the lifetime of the author and for 50 years after his death. 20. Copyright under this Act in a work which is created by a pseudonymous or anonymous author shall last for 50 years as from authorship or 50 years as from first publication.",
  readmeSha256:"a".repeat(64),
  licenseSha256:"b".repeat(64),
  rightsSha256:"c".repeat(64)
 };
 const result=verifyRuntime30ThaiOldBooksRightsProof(source,proof);
 assert.equal(result.collectionLicense,"CC0-1.0");
 assert.equal(result.workLicense,"Public domain in Thailand");
 assert.equal(result.rightsJurisdiction,"Thailand");
 assert.equal(result.readmeSha256,proof.readmeSha256);
 assert.throws(()=>verifyRuntime30ThaiOldBooksRightsProof(source,{...proof,rightsSha256:"bad"}),
  {code:"SOURCE_PROVENANCE_INVALID"});
 assert.throws(()=>verifyRuntime30ThaiOldBooksRightsProof(source,{...proof,lawText:"Copyright law is unverified"}),
  {code:"SOURCE_LICENSE_UNVERIFIED"});
 assert.throws(()=>assertApprovedTestValidationSource({...source,expectedParquetSha256:"0".repeat(64)}),
  {code:"SOURCE_NOT_ALLOWLISTED"});
});

