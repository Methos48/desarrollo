import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { readFile } from "node:fs/promises";
import {
  parseRuntime30MaCoCuTsvRecords,
  evaluateRuntime30MaCoCuRow,
  verifyRuntime30MaCoCuRightsProof,
  auditRuntime30MaCoCuRecordCount,
  auditRuntime30MaCoCuPhysicalLineCount,
  summarizeRuntime30MaCoCuSampleSelection,
  RUNTIME30_MACOCU_MAX_QUARANTINED_ROWS,
  RUNTIME30_MACOCU_MAX_QUARANTINE_RATIO,
  RUNTIME30_MACOCU_HARD_QUARANTINE_LIMIT,
  RUNTIME30_MACOCU_DEFAULT_MAX_CANDIDATE_ROWS,
  RUNTIME30_MACOCU_TURKISH_MAX_CANDIDATE_ROWS,
  resolveRuntime30MaCoCuMaximumCandidateRows,
  resolveRuntime30MaCoCuQuarantineLimit
} from "../scripts/runtime30-macocu-ingest.mjs";

const columns = [
  "src_url","trg_url","src_text","trg_text","bleualign_score",
  "src_deferred_hash","trg_deferred_hash","src_paragraph_id","trg_paragraph_id",
  "src_doc_title","trg_doc_title","src_crawl_date","trg_crawl_date",
  "src_file_type","trg_file_type","src_boilerplate","trg_boilerplate",
  "src_heading_html_tag","trg_heading_html_tag","bifixer_hash","bifixer_score",
  "bicleaner_ai_score","biroamer_entities_detected","dsi","translation_direction",
  "en_document_level_variant","domain_en","en_domain_level_variant"
];
function source(languageBase) {
  return { languageBase };
}
function row(languageBase, overrides = {}) {
  const languageText = {
    tr:"Bu bölüm, anlatının gelişimini ve karakterlerin kararlarını açık bir dille incelemektedir. ",
    el:"Αυτό το τμήμα εξετάζει με σαφή τρόπο την εξέλιξη της αφήγησης και τις αποφάσεις των χαρακτήρων. ",
    uk:"Цей уривок докладно розглядає розвиток оповіді та рішення персонажів у контексті подій. "
  }[languageBase];
  const values = [
    "https://www.example."+({tr:"tr",el:"gr",uk:"ua"}[languageBase])+"/story/page",
    "https://example."+({tr:"tr",el:"gr",uk:"ua"}[languageBase])+"/translation/page",
    languageText.repeat(35),
    "THIS ENGLISH SIDE MUST NEVER BE USED FOR THE TARGET LANGUAGE MODEL.",
    "0.96",
    "source-hash-1234567890abcdef",
    "target-hash-1234567890abcdef",
    "p1:1s1/1",
    "p1:1s1/1",
    "title",
    "English title",
    "2023-01-01",
    "2023-01-01",
    "html",
    "html",
    "good",
    "neargood",
    "",
    "",
    "abcdef0123456789",
    "92.75",
    "0.96",
    "false",
    "",
    "first-orig-second-ht",
    "UNK",
    "example."+({tr:"tr",el:"gr",uk:"ua"}[languageBase]),
    "UNK"
  ];
  for (const [key,value] of Object.entries(overrides)) values[Number(key)] = value;
  return values;
}
function encodeField(value) {
  const text=String(value);
  return /[\t"\r\n]/u.test(text) ? '"'+text.replace(/"/gu,'""')+'"' : text;
}
function tsv(records) {
  return [columns.join("\t"),...records.map(item=>item.map(encodeField).join("\t"))].join("\n")+"\n";
}

test("MaCoCu requires the exact official CLARIN page to confirm title, file, MD5 and CC0",async()=>{
  const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
  for(const source of registry.sources.filter(item=>item.sourceType==="macocu-parallel-sentence-tsv")){
    assert.match(source.licenseProofUrl,/^https:\/\/www\.clarin\.si\/repository\/xmlui\/handle\/11356\//u);
    const page=[
      source.title,
      source.path,
      source.expectedMd5,
      "This item is Publicly Available and licensed under: CC0-No Rights Reserved"
    ].join(" ");
    const verified=verifyRuntime30MaCoCuRightsProof(source,page);
    assert.equal(verified.verified,true);
    assert.equal(verified.license,"CC0-1.0");
    assert.equal(verified.sourceId,source.sourceId);
    assert.equal(verified.expectedMd5,source.expectedMd5);
  }
});

test("MaCoCu rejects official pages that omit CC0, have a different title, filename or MD5",async()=>{
  const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
  const source=registry.sources.find(item=>item.sourceId==="macocu-tr-en-20");
  const base=[source.title,source.path,source.expectedMd5].join(" ");
  assert.throws(()=>verifyRuntime30MaCoCuRightsProof(source,base),{code:"SOURCE_LICENSE_UNVERIFIED"});
  assert.throws(()=>verifyRuntime30MaCoCuRightsProof(source,base+" CC-BY-4.0"),{code:"SOURCE_LICENSE_UNVERIFIED"});
  assert.throws(()=>verifyRuntime30MaCoCuRightsProof(source,base.replace(source.title,"Unrelated corpus")+" CC0-No Rights Reserved"),{code:"SOURCE_LICENSE_UNVERIFIED"});
  assert.throws(()=>verifyRuntime30MaCoCuRightsProof(source,base.replace(source.expectedMd5,"0".repeat(32))+" CC0-No Rights Reserved"),{code:"SOURCE_LICENSE_UNVERIFIED"});
});

test("MaCoCu TSV parser handles quoted tabs, escaped quotes, quoted newlines and split UTF-8 sequences", async()=>{
  const original=row("el");
  original[9]='Τίτλος "δοκιμή"\tκαι συνέχεια\nδεύτερη γραμμή';
  const bytes=Buffer.from(tsv([original]),"utf8");
  const chunks=[];
  for(let i=0;i<bytes.length;i+=7)chunks.push(bytes.subarray(i,i+7));
  const records=[];
  for await(const item of parseRuntime30MaCoCuTsvRecords(Readable.from(chunks)))records.push(item);
  assert.equal(records.length,1);
  assert.equal(records[0].length,28);
  assert.equal(records[0][9],original[9]);
  assert.equal(records[0][2],original[2]);
});

test("MaCoCu TSV parser mirrors upstream Python csv.reader handling of text after a closing quote", async()=>{
  const values=row("tr");
  values[9]='"quoted title"suffix';
  const rawRow=values.map((value,index)=>index===9?value:encodeField(value)).join("\t");
  const payload=Buffer.from(columns.join("\t")+"\n"+rawRow+"\n","utf8");
  const records=[];
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from([payload])))records.push(record);
  assert.equal(records.length,1);
  assert.equal(records[0].length,28);
  assert.equal(records[0][9],"quoted titlesuffix");
  assert.equal(evaluateRuntime30MaCoCuRow(records[0],source("tr")).accepted,true);
});

test("MaCoCu TSV parser follows the official positional schema and ignores header label spelling", async()=>{
  const alternateHeader=columns.map((name,index)=>"column_"+String(index+1));
  const records=[];
  const payload=tsv([row("tr")]).replace(columns.join("\t"),alternateHeader.join("\t"));
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from([Buffer.from(payload)])))records.push(record);
  assert.equal(records.length,1);
  assert.equal(records[0].length,28);
  assert.equal(records[0][2],row("tr")[2]);
  assert.equal(records[0][24],"first-orig-second-ht");
});

test("MaCoCu parser rejects a wrong-width header but quarantines malformed data rows", async()=>{
  const shortHeader=columns.slice(1);
  await assert.rejects(async()=>{
    for await(const _row of parseRuntime30MaCoCuTsvRecords(Readable.from([Buffer.from(shortHeader.join("\t")+"\n")]))) {}
  },{code:"SOURCE_FORMAT_INVALID"});

  const malformed=columns.join("\t")+"\nonly\tthree\tcolumns\n"+row("tr").map(encodeField).join("\t")+"\n";
  const records=[];
  const quarantines=[];
  let statistics=null;
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from([Buffer.from(malformed)]),{
    onMalformedRow:detail=>quarantines.push(detail),
    onParserStatistics:value=>{statistics=value;}
  })) records.push(record);

  assert.equal(records.length,1);
  assert.equal(records[0].length,28);
  assert.equal(records[0][2],row("tr")[2]);
  assert.deepEqual(quarantines,[
    {rowNumber:1,observedColumns:3,expectedColumns:28,quarantinedRows:1}
  ]);
  assert.deepEqual(statistics.malformedRowColumnCounts,{"3":1});
  assert.equal(Object.hasOwn(statistics,"text"),false);
});

test("MaCoCu parser emits bounded text-free progress at configured row intervals", async()=>{
  const malformed=columns.join("\t")+"\n"+
    row("tr").map(encodeField).join("\t")+"\n"+
    "only\tthree\tcolumns\n"+
    row("tr").map(encodeField).join("\t")+"\n"+
    row("tr").map(encodeField).join("\t")+"\n";
  const progress=[];
  const records=[];
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from([Buffer.from(malformed)]),{
    progressEveryRows:2,
    onProgress:detail=>progress.push(detail)
  }))records.push(record);
  assert.equal(records.length,3);
  assert.deepEqual(progress,[
    {dataRowsSeen:2,parsedRows:1,malformedRowsQuarantined:1},
    {dataRowsSeen:4,parsedRows:3,malformedRowsQuarantined:1}
  ]);
  assert.ok(progress.every(detail=>!Object.hasOwn(detail,"text")&&!Object.hasOwn(detail,"row")));
});

test("MaCoCu parser rejects invalid progress observers and unbounded reporting intervals",async()=>{
  const payload=Buffer.from(columns.join("\t")+"\n");
  await assert.rejects(async()=>{
    for await(const _row of parseRuntime30MaCoCuTsvRecords(Readable.from([payload]),{onProgress:true})){}
  },{code:"SOURCE_ARGUMENT_INVALID"});
  await assert.rejects(async()=>{
    for await(const _row of parseRuntime30MaCoCuTsvRecords(Readable.from([payload]),{progressEveryRows:1_000_001})){}
  },{code:"SOURCE_ARGUMENT_INVALID"});
});

test("MaCoCu TSV parser rejects invalid UTF-8 instead of silently replacing bytes", async()=>{
  const bytes=Buffer.concat([Buffer.from(columns.join("\t")+"\n"),Buffer.from([0xff,0xfe,0xfd])]);
  await assert.rejects(async()=>{
    for await(const _row of parseRuntime30MaCoCuTsvRecords(Readable.from([bytes]))){}
  },{code:"SOURCE_ENCODING_INVALID"});
});

test("MaCoCu filter accepts native-original, high-quality, non-PII Turkish/Greek/Ukrainian source segments only",()=>{
  for(const language of ["tr","el","uk"]){
    const result=evaluateRuntime30MaCoCuRow(row(language),source(language));
    assert.equal(result.accepted,true,language);
    assert.equal(result.domain,"example."+({tr:"tr",el:"gr",uk:"ua"}[language]));
    assert.equal(result.quality.bifixerRanking,92.75,"Bifixer values are higher-is-better rankings, not [0,1] probabilities");
    assert.equal(result.pairHash,"abcdef0123456789");
    assert.doesNotMatch(result.text,/THIS ENGLISH SIDE MUST NEVER BE USED/u);
  }
});

test("MaCoCu rejects personal-information-positive and unknown privacy flags",()=>{
  const base=row("tr");
  assert.equal(evaluateRuntime30MaCoCuRow(row("tr",{22:"true"}),source("tr")).reason,"personal-information-or-unknown");
  assert.equal(evaluateRuntime30MaCoCuRow(row("tr",{22:""}),source("tr")).reason,"personal-information-or-unknown");
  assert.equal(evaluateRuntime30MaCoCuRow(row("tr",{22:"unknown"}),source("tr")).reason,"personal-information-or-unknown");
  assert.equal(evaluateRuntime30MaCoCuRow(base,source("tr")).accepted,true);
});

test("MaCoCu accepts composite paragraph labels only when every component is good or neargood",()=>{
  const accepted=evaluateRuntime30MaCoCuRow(row("tr",{
    15:"good+neargood",
    16:" neargood + good "
  }),source("tr"));
  assert.equal(accepted.accepted,true);
  assert.deepEqual(accepted.quality,{
    bleualign:0.96,
    bifixerRanking:92.75,
    bicleaner:0.96,
    sourceParagraphQuality:"good+neargood",
    targetParagraphQuality:"neargood + good"
  });
  assert.equal(evaluateRuntime30MaCoCuRow(row("tr",{15:"good+short"}),source("tr")).reason,"paragraph-quality");
  assert.equal(evaluateRuntime30MaCoCuRow(row("tr",{16:"neargood+unknown"}),source("tr")).reason,"paragraph-quality");
  assert.equal(evaluateRuntime30MaCoCuRow(row("tr",{15:"good++good"}),source("tr")).reason,"paragraph-quality");
});

test("MaCoCu rejects boilerplate, machine-origin direction and low-confidence alignments",()=>{
  assert.equal(evaluateRuntime30MaCoCuRow(row("el",{15:"short"}),source("el")).reason,"paragraph-quality");
  assert.equal(evaluateRuntime30MaCoCuRow(row("uk",{16:""}),source("uk")).reason,"paragraph-quality");
  assert.equal(evaluateRuntime30MaCoCuRow(row("tr",{24:"second-orig-first-ht"}),source("tr")).reason,"non-native-or-machine-translation-direction");
  assert.equal(evaluateRuntime30MaCoCuRow(row("tr",{24:"first-orig-second-mt"}),source("tr")).reason,"non-native-or-machine-translation-direction");
  assert.equal(evaluateRuntime30MaCoCuRow(row("el",{21:"0.79"}),source("el")).reason,"quality-threshold");
  assert.equal(evaluateRuntime30MaCoCuRow(row("uk",{20:"not-a-number"}),source("uk")).reason,"quality-threshold");
  assert.equal(evaluateRuntime30MaCoCuRow(row("tr",{4:"0.69"}),source("tr")).reason,"quality-threshold");
});

test("MaCoCu rejects text outside the target script even when the translation-direction field is native",()=>{
  assert.equal(evaluateRuntime30MaCoCuRow(row("el",{2:"This is English text and not Greek content."}),source("el")).reason,"language-or-length");
  assert.equal(evaluateRuntime30MaCoCuRow(row("uk",{0:"https://news.example.ua/article",1:"https://news.other.ua/translated",26:"other.ua"}),source("uk")).reason,"cross-domain-alignment");
  assert.equal(evaluateRuntime30MaCoCuRow(row("uk",{2:"Это русский текст без украинского скриптового сигнала."}),source("uk")).reason,"language-or-length");
});

test("MaCoCu parser accepts LF, CRLF and bare CR record separators while preserving quoted CRLF text",async()=>{
  const first=row("tr",{9:"first title"});
  const multiline=row("tr",{2:"Bu Türkçe cümle, alıntılanmış alan içinde\r\nikinci satırla devam eder ve kayıt sınırını değiştirmez."});
  const last=row("tr",{9:"last title"});
  const encodeRecord=values=>values.map(encodeField).join("\t");
  const payloadText=[
    columns.join("\t"),
    encodeRecord(first),
    encodeRecord(multiline),
    encodeRecord(last),
    ""
  ].join("\r");
  const payload=Buffer.from(payloadText,"utf8");
  const chunks=[];
  for(let i=0;i<payload.length;i+=19)chunks.push(payload.subarray(i,i+19));
  const records=[];
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from(chunks)))records.push(record);
  assert.equal(records.length,3);
  assert.ok(records.every(record=>record.length===28));
  assert.equal(records[0][9],"first title");
  assert.equal(records[1][2],multiline[2]);
  assert.equal(records[2][9],"last title");
});

test("MaCoCu parser treats CRLF as one record separator and does not emit phantom blank rows",async()=>{
  const first=row("tr",{9:"first"});
  const second=row("tr",{9:"second"});
  const payload=Buffer.from(
    columns.join("\t")+"\r\n"+
    encodeField(first[0])+"\t"+first.slice(1).map(encodeField).join("\t")+"\r\n"+
    second.map(encodeField).join("\t")+"\r\n",
    "utf8"
  );
  const records=[];
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from([payload])))records.push(record);
  assert.equal(records.length,2);
  assert.equal(records[0][9],"first");
  assert.equal(records[1][9],"second");
});

test("MaCoCu parser reports physical CRLF/LF/CR delimiters and blank rows without altering parsed records",async()=>{
  const first=row("tr",{9:"first"});
  const second=row("tr",{2:"Bu Türkçe cümle, alıntılanmış alan içinde\r\nikinci satırla devam eder ve kayıt sınırını değiştirmez."});
  const third=row("tr",{9:"third"});
  const encode=values=>values.map(encodeField).join("\t");
  const payload=Buffer.from(
    columns.join("\t")+"\r\n"+
    encode(first)+"\r\n"+
    "\r\n"+
    encode(second)+"\r"+
    encode(third)+"\n",
    "utf8"
  );
  const chunks=[];
  for(let index=0;index<payload.length;index+=23)chunks.push(payload.subarray(index,index+23));
  const records=[];
  let statistics=null;
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from(chunks),{
    onParserStatistics:value=>{statistics=value;}
  }))records.push(record);

  assert.equal(records.length,3);
  assert.equal(records[1][2],second[2]);
  assert.deepEqual(statistics,{
    headerColumns:28,
    dataRowsSeen:3,
    parsedRows:3,
    malformedRowsQuarantined:0,
    malformedRowColumnCounts:{},
    blankPhysicalRowsSkipped:1,
    recordSeparators:{crlf:3,lf:1,crOnly:1,total:5},
    quotedNewlineCharacters:2,
    quotedLineBreaks:1,
    trailingRecordWithoutSeparator:false,
    parseErrorCode:null
  });
});

test("MaCoCu parser counts a final bare CR and blank final records deterministically",async()=>{
  const payload=Buffer.from(columns.join("\t")+"\n"+row("tr").map(encodeField).join("\t")+"\r\r","utf8");
  let statistics=null;
  const records=[];
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from([payload]),{
    onParserStatistics:value=>{statistics=value;}
  }))records.push(record);
  assert.equal(records.length,1);
  assert.equal(statistics.recordSeparators.lf,1);
  assert.equal(statistics.recordSeparators.crOnly,2);
  assert.equal(statistics.blankPhysicalRowsSkipped,1);
  assert.equal(statistics.dataRowsSeen,1);
  assert.equal(statistics.trailingRecordWithoutSeparator,false);
});

test("MaCoCu parser drains the complete TSV after a wrong-width header and yields no training rows",async()=>{
  const badHeader=columns.slice(1);
  const payload=Buffer.from(badHeader.join("\t")+"\n"+row("tr").join("\t")+"\n"+row("tr").join("\t")+"\n","utf8");
  const chunks=[];
  for(let i=0;i<payload.length;i+=13)chunks.push(payload.subarray(i,i+13));
  let consumed=0;
  const sourceStream=(async function*(){
    for(const chunk of chunks){consumed++;yield chunk;}
  })();
  await assert.rejects(async()=>{
    for await(const _record of parseRuntime30MaCoCuTsvRecords(sourceStream)){}
  },{code:"SOURCE_FORMAT_INVALID"});
  assert.equal(consumed,chunks.length,"a complete stream is required before checksum-based retry classification");
});

test("MaCoCu parser drains a multiline wrong-shape response without emitting rows",async()=>{
  const payload=Buffer.from("<html><body>Temporary repository response</body>\nretry later</html>\n","utf8");
  const chunks=[];
  for(let i=0;i<payload.length;i+=5)chunks.push(payload.subarray(i,i+5));
  let consumed=0;
  const sourceStream=(async function*(){
    for(const chunk of chunks){consumed++;yield chunk;}
  })();
  await assert.rejects(async()=>{
    for await(const _record of parseRuntime30MaCoCuTsvRecords(sourceStream)){}
  },{code:"SOURCE_FORMAT_INVALID"});
  assert.equal(consumed,chunks.length,"wrong-shaped upstream responses must be fully drained for MD5 classification");
});

test("MaCoCu parser drains the full input after malformed quoted fields and emits no post-error records",async()=>{
  const validPrefix=columns.join("\t")+"\n";
  const malformedRow=Array.from({length:28},(_,index)=>index===2?'"unterminated field':"").join("\t")+"\n";
  const laterValidRow=row("tr").map(encodeField).join("\t")+"\n";
  const payload=Buffer.from(validPrefix+malformedRow+laterValidRow,"utf8");
  const chunks=[];
  for(let i=0;i<payload.length;i+=11)chunks.push(payload.subarray(i,i+11));
  let consumed=0,emitted=0;
  const stream=(async function*(){
    for(const chunk of chunks){consumed++;yield chunk;}
  })();
  await assert.rejects(async()=>{
    for await(const record of parseRuntime30MaCoCuTsvRecords(stream)){emitted++;assert.equal(record.length,28);}
  },{code:"SOURCE_FORMAT_INVALID"});
  assert.equal(consumed,chunks.length,"syntax errors must not stop consuming the decompressed stream");
  assert.equal(emitted,0,"rows from an invalid MaCoCu object must not reach the training selector");
});

test("MaCoCu record-count audit reconciles parsed rows and quarantined rows against the owner-pinned total",()=>{
  assert.deepEqual(auditRuntime30MaCoCuRecordCount(1_645_590,1_149,1_646_739),{
    parsedRows:1_645_590,
    malformedRowsQuarantined:1_149,
    verifiedSourceRowCount:1_646_739,
    expectedEntries:1_646_739,
    difference:0,
    matches:true
  });
  assert.deepEqual(auditRuntime30MaCoCuRecordCount(1_645_390,1_149,1_646_739),{
    parsedRows:1_645_390,
    malformedRowsQuarantined:1_149,
    verifiedSourceRowCount:1_646_539,
    expectedEntries:1_646_739,
    difference:-200,
    matches:false
  });
  assert.throws(()=>auditRuntime30MaCoCuRecordCount(-1,0,100),{code:"SOURCE_ARGUMENT_INVALID"});
  assert.throws(()=>auditRuntime30MaCoCuRecordCount(1,0,0),{code:"SOURCE_ARGUMENT_INVALID"});
});

test("MaCoCu expands only Turkish deterministic candidate sampling while preserving shared acceptance policy",()=>{
  assert.equal(RUNTIME30_MACOCU_DEFAULT_MAX_CANDIDATE_ROWS,50000);
  assert.equal(RUNTIME30_MACOCU_TURKISH_MAX_CANDIDATE_ROWS,200000);
  assert.equal(resolveRuntime30MaCoCuMaximumCandidateRows("tr",1646739),200000);
  assert.equal(resolveRuntime30MaCoCuMaximumCandidateRows("el",3583974),50000);
  assert.equal(resolveRuntime30MaCoCuMaximumCandidateRows("uk",6406287),50000);
  assert.equal(resolveRuntime30MaCoCuMaximumCandidateRows("tr",150000),150000);
  assert.throws(()=>resolveRuntime30MaCoCuMaximumCandidateRows("en",100000),{code:"SOURCE_ARGUMENT_INVALID"});
  assert.throws(()=>resolveRuntime30MaCoCuMaximumCandidateRows("tr",99999),{code:"SOURCE_ARGUMENT_INVALID"});
});
test("MaCoCu sample diagnostics expose only bounded aggregate counters and rejection reasons",()=>{
  const summary=summarizeRuntime30MaCoCuSampleSelection({
    text:"private corpus text must never be included",
    sourceRows:1_000,
    maximumCandidateRows:50_000,
    candidateStride:20,
    sampledCandidateRows:50,
    eligibleSampledRecords:4,
    uniqueSampledRecords:4,
    sampledCodePoints:1_200,
    uniqueDomainCount:3,
    sampleCodePointLimit:120_000,
    selectedReservoirReplacements:0,
    rejectedByReason:{"quality-threshold":31,"personal-information-or-unknown":15}
  });
  assert.deepEqual(summary,{
    sourceRows:1_000,
    maximumCandidateRows:50_000,
    candidateStride:20,
    sampledCandidateRows:50,
    eligibleSampledRecords:4,
    uniqueSampledRecords:4,
    sampledCodePoints:1_200,
    uniqueDomainCount:3,
    sampleCodePointLimit:120_000,
    selectedReservoirReplacements:0,
    rejectedByReason:{"quality-threshold":31,"personal-information-or-unknown":15}
  });
  assert.equal(Object.hasOwn(summary,"text"),false);
  assert.throws(()=>summarizeRuntime30MaCoCuSampleSelection({
    sourceRows:-1,maximumCandidateRows:50000,candidateStride:20,sampledCandidateRows:0,eligibleSampledRecords:0,uniqueSampledRecords:0,
    sampledCodePoints:0,uniqueDomainCount:0,sampleCodePointLimit:0,selectedReservoirReplacements:0,
    rejectedByReason:{}
  }),{code:"SOURCE_ARGUMENT_INVALID"});
});

test("MaCoCu physical-line audit reconciles quoted multiline fields without inflating logical training rows",()=>{
  assert.deepEqual(auditRuntime30MaCoCuPhysicalLineCount(3,0,1,0,4),{
    parsedRows:3,
    malformedRowsQuarantined:0,
    verifiedSourceRowCount:3,
    quotedLineBreaks:1,
    blankPhysicalRowsSkipped:0,
    verifiedPhysicalDataLineCount:4,
    expectedEntries:4,
    difference:0,
    matches:true
  });
  assert.deepEqual(auditRuntime30MaCoCuPhysicalLineCount(3,1,1,2,7),{
    parsedRows:3,
    malformedRowsQuarantined:1,
    verifiedSourceRowCount:4,
    quotedLineBreaks:1,
    blankPhysicalRowsSkipped:2,
    verifiedPhysicalDataLineCount:7,
    expectedEntries:7,
    difference:0,
    matches:true
  });
  assert.equal(auditRuntime30MaCoCuPhysicalLineCount(3,0,1,0,5).matches,false);
  assert.throws(()=>auditRuntime30MaCoCuPhysicalLineCount(3,0,-1,0,3),{code:"SOURCE_ARGUMENT_INVALID"});
});

test("MaCoCu quarantines isolated wrong-width rows of different sizes without repairing or selecting them",async()=>{
  const first=row("tr");
  const narrow22=row("tr").slice(0,22);
  const short27=row("tr").slice(0,27);
  const wide29=[...row("tr"),"unmapped-extra-field"];
  const wide34=[...row("tr"),"extra-1","extra-2","extra-3","extra-4","extra-5","extra-6"];
  const last=row("tr",{2:"İkinci geçerli ve ayrı bir Türkçe cümle, kaynak metin."});
  const payload=Buffer.from(tsv([first,narrow22,short27,wide29,wide34,last]),"utf8");
  const chunks=[];
  for(let i=0;i<payload.length;i+=17)chunks.push(payload.subarray(i,i+17));
  const quarantines=[];
  const accepted=[];
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from(chunks),{
    onMalformedRow:detail=>quarantines.push(detail)
  }))accepted.push(record);
  assert.equal(RUNTIME30_MACOCU_MAX_QUARANTINED_ROWS,100);
  assert.equal(accepted.length,2);
  assert.ok(accepted.every(record=>record.length===28));
  assert.equal(accepted[0][2],first[2]);
  assert.equal(accepted[1][2],last[2]);
  assert.deepEqual(quarantines,[
   {rowNumber:2,observedColumns:22,expectedColumns:28,quarantinedRows:1},
   {rowNumber:3,observedColumns:27,expectedColumns:28,quarantinedRows:2},
   {rowNumber:4,observedColumns:29,expectedColumns:28,quarantinedRows:3},
   {rowNumber:5,observedColumns:34,expectedColumns:28,quarantinedRows:4}
  ]);
});
test("MaCoCu rejects more than 100 combined wrong-width rows regardless of deviation size",async()=>{
  const malformed=[
    ...Array.from({length:50},()=>row("tr").slice(0,22)),
    ...Array.from({length:25},()=>row("tr").slice(0,27)),
    ...Array.from({length:25},()=>[...row("tr"),"unmapped-extra-field"]),
    [...row("tr"),"extra-1","extra-2","extra-3","extra-4","extra-5","extra-6"]
  ];
  const payload=Buffer.from(tsv(malformed),"utf8");
  await assert.rejects(async()=>{
    for await(const _record of parseRuntime30MaCoCuTsvRecords(Readable.from([payload]))) {}
  },{code:"SOURCE_QUARANTINE_LIMIT_EXCEEDED"});
});
test("MaCoCu quarantine ceiling scales only with the exact pinned row count and stays hard-bounded",()=>{
  assert.equal(RUNTIME30_MACOCU_MAX_QUARANTINE_RATIO,0.001);
  assert.equal(RUNTIME30_MACOCU_HARD_QUARANTINE_LIMIT,10000);
  assert.equal(resolveRuntime30MaCoCuQuarantineLimit(100000),100);
  assert.equal(resolveRuntime30MaCoCuQuarantineLimit(1646739),1646);
  assert.equal(resolveRuntime30MaCoCuQuarantineLimit(3583974),3583);
  assert.equal(resolveRuntime30MaCoCuQuarantineLimit(6406287),6406);
  assert.equal(resolveRuntime30MaCoCuQuarantineLimit(20000000),10000,
    "the parser hard cap remains bounded without undercutting smaller source-specific 0.1% limits");
  assert.throws(()=>resolveRuntime30MaCoCuQuarantineLimit(99999),{code:"SOURCE_ARGUMENT_INVALID"});
  assert.throws(()=>resolveRuntime30MaCoCuQuarantineLimit(Number.MAX_SAFE_INTEGER+1),{code:"SOURCE_ARGUMENT_INVALID"});
});

test("MaCoCu keeps valid rows when isolated malformed rows exceed the old fixed cap but stay below the pinned-ratio ceiling",async()=>{
  const intact=row("tr");
  const malformed=Array.from({length:101},(_,index)=>index%2===0?row("tr").slice(0,22):[...row("tr"),"unmapped-extra-field"]);
  const payload=Buffer.from(tsv([intact,...malformed,intact]),"utf8");
  const ceiling=resolveRuntime30MaCoCuQuarantineLimit(1646739);
  const accepted=[];
  const quarantines=[];
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from([payload]),{
    maxQuarantinedRows:ceiling,
    onMalformedRow:detail=>quarantines.push(detail)
  }))accepted.push(record);
  assert.equal(ceiling,1646);
  assert.equal(quarantines.length,101);
  assert.equal(quarantines.at(-1).quarantinedRows,101);
  assert.equal(accepted.length,2);
  assert.ok(accepted.every(record=>record.length===28));
  assert.equal(accepted[0][2],intact[2]);
  assert.equal(accepted[1][2],intact[2]);
});

test("MaCoCu Ukrainian-size source can quarantine 5,001 malformed rows below its pinned 0.1% ceiling",async()=>{
  const intact=row("uk");
  const malformed=Array.from({length:5001},(_,index)=>
    index%2===0?row("uk").slice(0,22):[...row("uk"),"unmapped-extra-field"]);
  const payload=Buffer.from(tsv([intact,...malformed,intact]),"utf8");
  const ceiling=resolveRuntime30MaCoCuQuarantineLimit(6406287);
  const accepted=[];
  let quarantined=0;
  for await(const record of parseRuntime30MaCoCuTsvRecords(Readable.from([payload]),{
    maxQuarantinedRows:ceiling,
    onMalformedRow:detail=>{quarantined=detail.quarantinedRows;}
  })) accepted.push(record);
  assert.equal(ceiling,6406);
  assert.equal(quarantined,5001);
  assert.equal(accepted.length,2);
  assert.ok(accepted.every(record=>record.length===28));
  assert.equal(accepted[0][2],intact[2]);
  assert.equal(accepted[1][2],intact[2]);
});
test("MaCoCu rejects malformed rows above the explicit per-source quarantine ceiling",async()=>{
  const malformed=Array.from({length:101},()=>row("tr").slice(0,22));
  const payload=Buffer.from(tsv(malformed),"utf8");
  await assert.rejects(async()=>{
    for await(const _record of parseRuntime30MaCoCuTsvRecords(Readable.from([payload]),{
      maxQuarantinedRows:100
    })){}
  },{code:"SOURCE_QUARANTINE_LIMIT_EXCEEDED"});
  await assert.rejects(async()=>{
    for await(const _record of parseRuntime30MaCoCuTsvRecords(Readable.from([payload]),{
      maxQuarantinedRows:RUNTIME30_MACOCU_HARD_QUARANTINE_LIMIT+1
    })){}
  },{code:"SOURCE_ARGUMENT_INVALID"});
});
test("MaCoCu parser drains the stream, quarantines wrong-width rows and emits only intact rows",async()=>{
  const intact=row("tr");
  const payload=Buffer.from(columns.join("\t")+"\nonly\tthree\tcolumns\n"+intact.map(encodeField).join("\t")+"\n","utf8");
  const chunks=[];
  for(let i=0;i<payload.length;i+=9)chunks.push(payload.subarray(i,i+9));
  let consumed=0;
  const quarantines=[];
  const accepted=[];
  let statistics=null;
  const stream=(async function*(){for(const chunk of chunks){consumed++;yield chunk;}})();
  for await(const record of parseRuntime30MaCoCuTsvRecords(stream,{
    onMalformedRow:detail=>quarantines.push(detail),
    onParserStatistics:value=>{statistics=value;}
  }))accepted.push(record);
  assert.equal(consumed,chunks.length);
  assert.equal(accepted.length,1);
  assert.equal(accepted[0].length,28);
  assert.equal(accepted[0][2],intact[2]);
  assert.deepEqual(quarantines,[
    {rowNumber:1,observedColumns:3,expectedColumns:28,quarantinedRows:1}
  ]);
  assert.deepEqual(statistics.malformedRowColumnCounts,{"3":1});
  assert.equal(statistics.dataRowsSeen,2);
  assert.equal(statistics.parsedRows,1);
  assert.equal(statistics.malformedRowsQuarantined,1);
});
