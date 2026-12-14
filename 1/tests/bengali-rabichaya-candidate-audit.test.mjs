import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {
  RABICHAYA_CANDIDATE,
  auditRabiChayaParquetRows,
  fetchPinnedRabiChayaFile,
  verifyRabiChayaDatasetCard
} from "../scripts/audit-bengali-rabichaya-candidate.mjs";

const safeWorks = {"Gora":1910};
const excludedWorks = {"Jogajog":1929};
function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}
function makeRow(index, overrides={}) {
  const text = "বাংলা ভাষার একটি বাক্য। এটি রবীন্দ্রনাথের গদ্যের পরীক্ষামূলক নমুনা।\u200D".repeat(80);
  return {
    id:"RabiChaya/gora/" + index,
    text,
    author_bn:"রবীন্দ্রনাথ ঠাকুর",
    author_en:"Rabindranath Tagore",
    work_id:"gora",
    work_bn:"গোরা",
    work_en:"Gora",
    collection_bn:null,
    collection_en:null,
    unit_type:"chapter",
    unit_index:index,
    unit_title:"অধ্যায় " + index,
    n_chars:Array.from(text).length,
    n_words:500,
    language:"bn",
    script:"Beng",
    first_published:1910,
    edition_year:1950,
    publisher:"Visva-Bharati",
    source:"Internet Archive hOCR",
    source_pdf:"Upanyas-Samagra.pdf",
    source_url:"https://archive.org/download/in.ernet.dli.2015.455797/Upanyas-Samagra.pdf",
    ia_identifier:"in.ernet.dli.2015.455797",
    rights:"public-domain-in-india",
    ocr_engine:"Tesseract",
    ocr_params:"test",
    ocr_source:"archive-hocr",
    conf_mean:80,
    conf_p10:72,
    low_conf_word_frac:0.2,
    pages:[{
      page_index:1,printed_page:"1",char_start:0,char_end:Array.from(text).length,
      conf_mean:80,low_conf_word_frac:0.2
    }],
    pipeline_version:"test",
    ...overrides
  };
}
const card = [
  "---","license: cc0-1.0","---",
  "# RabiChaya — Rabindranath Tagore (1861-1941)",
  "Gora | 1910",
  "records  | 348","works  | 46 (13 long-form, 33 short stories)",
  "characters  | 3,947,665","words  | 657,070","mean OCR confidence  | 83.8 / 100",
  "Upanyas-Samagra.pdf in.ernet.dli.2015.455797",
  "Galpoguchchha.pdf in.ernet.dli.2015.300327",
  "conf_mean char_start char_end",
  "drop_bad_pages floor=70.0 and >= floor",
  "life + 60",
  "Jogajog (1929) Shesher Kabita (1929) Dui Bon (1932) Malancha (1934) Char Adhyay (1934)",
  "mid-century printed editions Editorial matter"
].join("\n");

const smallAuditOverrides = {
  expectedRows:2,
  expectedWorks:1,
  workCatalogue:safeWorks,
  excludedCatalogue:{},
  minimumWorkCodePoints:100
};

test("pinned card must identify CC0, Tagore, row/work counts, page confidence and legal exclusions",()=>{
  const full = card + "\n";
  const result = verifyRabiChayaDatasetCard(full,{workCatalogue:safeWorks,excludedCatalogue:excludedWorks});
  assert.equal(result.license,"CC0-1.0");
  assert.equal(result.authorDeathYear,1941);
  assert.equal(result.pageConfidenceFloor,70);
  assert.equal(result.trainingAuthorized,false);
  assert.match(result.datasetCardSha256,/^[a-f0-9]{64}$/u);
  assert.throws(()=>verifyRabiChayaDatasetCard(full.replace("cc0-1.0","cc-by-4.0"),{workCatalogue:safeWorks,excludedCatalogue:excludedWorks}),{code:"RABICHAYA_CARD_UNVERIFIED"});
  assert.throws(()=>verifyRabiChayaDatasetCard(full.replace("Gora | 1910","Gora | 1911"),{workCatalogue:safeWorks,excludedCatalogue:excludedWorks}),{code:"RABICHAYA_WORK_CATALOG_MISMATCH"});
});

test("candidate row audit keeps only page confidence >=70 and reports the text-free per-work summary",()=>{
  const first = makeRow(1);
  const secondText = "বাংলা গদ্যের আরেকটি নমুনা। ".repeat(100);
  const second = makeRow(2,{
    id:"RabiChaya/gora/2",
    text:secondText,
    n_chars:Array.from(secondText).length,
    pages:[
      {page_index:1,printed_page:"1",char_start:0,char_end:80,conf_mean:69,low_conf_word_frac:0.4},
      {page_index:2,printed_page:"2",char_start:80,char_end:Array.from(secondText).length,conf_mean:80,low_conf_word_frac:0.2}
    ],
  });
  const result = auditRabiChayaParquetRows([first,second],smallAuditOverrides);
  assert.equal(result.candidateStatus,"candidate-audit-passed-not-authorized-not-trained");
  assert.equal(result.eligibleWorks,1);
  assert.equal(result.excludedUSRestorationRiskWorks,0);
  assert.ok(result.highConfidenceTrainingCandidateCodePoints>100);
  assert.equal(result.lowConfidencePagesDiscarded,1);
  assert.equal(result.trainingAuthorized,false);
  assert.equal(Object.hasOwn(result,"text"),false);
  assert.equal(Object.hasOwn(result.perWork[0],"text"),false);
});

test("rejects a post-1928 work accidentally marked training-eligible",()=>{
  const row = makeRow(1,{work_en:"Jogajog",work_id:"jogajog",first_published:1929});
  assert.throws(()=>auditRabiChayaParquetRows([row],{
    ...smallAuditOverrides,
    expectedRows:1,
    expectedWorks:1,
    workCatalogue:excludedWorks,
    excludedCatalogue:{},
    minimumWorkCodePoints:100
  }),{code:"RABICHAYA_US_RIGHTS_EXCLUSION_BREACHED"});
});

test("rejects title/year/author/rights/source inconsistencies",()=>{
  for (const [overrides,code] of [
    [{first_published:1911},"RABICHAYA_WORK_YEAR_MISMATCH"],
    [{author_en:"Someone Else"},"RABICHAYA_AUTHOR_MISMATCH"],
    [{rights:"unknown"},"RABICHAYA_ROW_RIGHTS_UNVERIFIED"],
    [{ia_identifier:"wrong-item"},"RABICHAYA_SOURCE_PROVENANCE_INVALID"],
    [{script:"Latin"},"RABICHAYA_ROW_INVALID"]
  ]) {
    assert.throws(()=>auditRabiChayaParquetRows([makeRow(1,overrides)],{
      ...smallAuditOverrides,expectedRows:1
    }),{code});
  }
});

test("rejects malformed/overlapping/gapped page offsets and duplicate unit numbers",()=>{
  const malformed = makeRow(1);
  malformed.pages=[{page_index:1,printed_page:"1",char_start:1,char_end:malformed.n_chars,conf_mean:80,low_conf_word_frac:0.2}];
  assert.throws(()=>auditRabiChayaParquetRows([malformed],{...smallAuditOverrides,expectedRows:1}),{code:"RABICHAYA_PAGE_SPAN_INVALID"});
  const badGap = makeRow(1);
  badGap.pages=[{page_index:1,printed_page:"1",char_start:0,char_end:badGap.n_chars-1,conf_mean:80,low_conf_word_frac:0.2}];
  assert.throws(()=>auditRabiChayaParquetRows([badGap],{...smallAuditOverrides,expectedRows:1}),{code:"RABICHAYA_PAGE_SPAN_INCOMPLETE"});
  const duplicate = [makeRow(1),makeRow(2,{unit_index:1})];
  assert.throws(()=>auditRabiChayaParquetRows(duplicate,{...smallAuditOverrides,expectedRows:2}),{code:"RABICHAYA_DUPLICATE_WORK_UNIT"});
});

test("pinned downloader verifies HTTPS host, redirects, byte budget and SHA-256",async()=>{
  const bytes=Buffer.from("PAR1 candidate PAR1");
  const expected=digest(bytes);
  const good=async()=>new Response(bytes,{status:200,headers:{"content-length":String(bytes.length)}});
  const result=await fetchPinnedRabiChayaFile({
    url:RABICHAYA_CANDIDATE.parquetUrl,
    fetchImpl:good,maximumBytes:1024,minimumBytes:1,expectedSha256:expected
  });
  assert.equal(result.sha256,expected);
  assert.equal(result.byteLength,bytes.length);
  await assert.rejects(fetchPinnedRabiChayaFile({
    url:"https://evil.invalid/corpus.parquet",fetchImpl:good,maximumBytes:1024
  }),{code:"RABICHAYA_HOST_NOT_ALLOWLISTED"});
  const redirect=async()=>new Response(null,{status:302,headers:{location:"https://evil.invalid/leak"}});
  await assert.rejects(fetchPinnedRabiChayaFile({
    url:RABICHAYA_CANDIDATE.parquetUrl,fetchImpl:redirect,maximumBytes:1024
  }),{code:"RABICHAYA_HOST_NOT_ALLOWLISTED"});
  await assert.rejects(fetchPinnedRabiChayaFile({
    url:RABICHAYA_CANDIDATE.parquetUrl,fetchImpl:good,maximumBytes:1024,expectedSha256:"0".repeat(64)
  }),{code:"RABICHAYA_SHA256_MISMATCH"});
});

test("dataset candidate remains untrained and no raw text is exposed by the audit contract",()=>{
  assert.equal(RABICHAYA_CANDIDATE.revision,"b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad");
  assert.equal(RABICHAYA_CANDIDATE.parquetSha256,"edbc5c8742db043bc760d77952c31a938b72fd8b45aaa1aa5b3ccf453984855e");
});
