import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {
  RUNTIME30_TURKISH_COURT_CANDIDATE,
  auditRuntime30TurkishCourtRows,
  partitionRuntime30TurkishCourtRows,
  RUNTIME30_TURKISH_COURT_PARTITION_POLICY,
  fetchPinnedHttpsFile,
  verifyTurkishCourtDatasetCard
} from "../scripts/audit-runtime30-turkish-court-candidate.mjs";

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}
function makeRow(index, overrides = {}) {
  const text = ("Anayasa Mahkemesi bu kanun hakkında karar verdi. " +
    "Kararın gerekçesi ve ilgili madde hükümleri değerlendirilmiştir. ").repeat(5) +
    " Belge numarası " + index + " ilgili karar dizininde kayıtlıdır.";
  return {
    id:"aym_norm:" + index,
    source:"aym_norm",
    document_id:String(index),
    court:"Anayasa Mahkemesi",
    karar_tarihi:"2020-01-15",
    year:2020,
    month:1,
    text,
    text_len:Array.from(text).length,
    masked_count:0,
    raw_sha256:digest("raw-" + index),
    ...overrides
  };
}
const smallThresholds = {
  minimumRows:2, minimumCodePoints:500,
  minimumRetentionRate:0.5, minimumLegalTermHits:2
};

test("ZSTD Parquet compression codec is available to the pinned HyParquet reader", async () => {
  const module = await import("hyparquet-compressors");
  assert.ok(module.compressors && typeof module.compressors === "object");
});

test("pinned dataset card must declare CC0 and the limited AYM Norm masking schema", () => {
  const card = "---\nlicense: cc0-1.0\n---\n# Türk İçtihat Korpusu\nSubset aym_norm. AYM Norm Denetimi: 5.563 karar. CC0-1.0. FSEK m.31.\nmasked_count [TCKN] [IBAN] [TELEFON] [EPOSTA]";
  const result = verifyTurkishCourtDatasetCard(card);
  assert.equal(result.license,"CC0-1.0");
  assert.equal(result.sourceSubset,"aym_norm");
  assert.match(result.readmeSha256,/^[a-f0-9]{64}$/u);
  assert.throws(()=>verifyTurkishCourtDatasetCard(card.replace("CC0-1.0","CC-BY-4.0")),{code:"CANDIDATE_LICENSE_OR_PROVENANCE_UNVERIFIED"});
  assert.throws(()=>verifyTurkishCourtDatasetCard(card.replace("[TCKN]","[MISSING]")),{code:"CANDIDATE_LICENSE_OR_PROVENANCE_UNVERIFIED"});
});

test("valid Turkish norm-review records pass as candidate-only aggregate when court column is absent", () => {
  const rows = [makeRow(1,{court:null}),makeRow(2,{court:null}),makeRow(3,{court:null})];
  const result = auditRuntime30TurkishCourtRows(rows,smallThresholds);
  assert.equal(result.candidateStatus,"candidate-audit-passed-not-authorized-not-trained");
  assert.equal(result.acceptedRecords,3);
  assert.equal(result.rejectedRecords,0);
  assert.equal(result.courtMetadata.missing,3);
  assert.equal(result.courtMetadata.institutionFromPinnedSubset,"Anayasa Mahkemesi (AYM Norm)");
  assert.equal(result.privacyScreen.residualNationalId,0);
  assert.equal(result.repository,RUNTIME30_TURKISH_COURT_CANDIDATE.repository);
  assert.equal(Object.hasOwn(result,"text"),false);
  assert.equal(Object.hasOwn(result,"documentIds"),false);
});

test("provided court metadata must identify the Constitutional Court", () => {
  const rows = [
    makeRow(1),
    makeRow(2,{court:"Danıştay"}),
    makeRow(3,{court:"Anayasa Mahkemesi Genel Kurulu"})
  ];
  const result = auditRuntime30TurkishCourtRows(rows,{
    ...smallThresholds,minimumRows:2,minimumRetentionRate:0.5
  });
  assert.equal(result.acceptedRecords,2);
  assert.equal(result.rejectedByReason["unexpected-court-metadata"],1);
  assert.equal(result.courtMetadata.present,2);
});

test("properly masked identifiers must match the declared masked_count", () => {
  const text = ("Anayasa Mahkemesi ilgili kanun hükmünü değerlendirdi. ").repeat(7) + "[TCKN] [EPOSTA]";
  const result = auditRuntime30TurkishCourtRows([
    makeRow(1,{text,text_len:Array.from(text).length,masked_count:2}),
    makeRow(2),makeRow(3)
  ],smallThresholds);
  assert.equal(result.acceptedRecords,3);
  assert.equal(result.maskedRecords,1);
});

test("unmasked Turkish identity number, IBAN, email, and mobile phone are rejected", () => {
  const cases = [
    ["national-id","10000000146 sayılı numara karar metninde."],
    ["iban","TR330006100519786457841326 hesabını inceledi."],
    ["email","test@example.org adresini değerlendirdi."],
    ["phone","+90 532 123 45 67 numarasını değerlendirdi."]
  ];
  for (const [reason, unsafeText] of cases) {
    const text = ("Anayasa Mahkemesi bu kanun hakkında karar verdi. ").repeat(7) + unsafeText;
    const rows = [makeRow(1,{text,text_len:Array.from(text).length}),makeRow(2),makeRow(3)];
    let privacySummary;
    assert.throws(()=>auditRuntime30TurkishCourtRows(rows,smallThresholds),error=>{
      if(error.code!=="CANDIDATE_QUALITY_OR_PRIVACY_GATE_FAILED") return false;
      const marker="Aggregate=";
      const offset=error.message.indexOf(marker);
      if(offset<0) return false;
      privacySummary=JSON.parse(error.message.slice(offset+marker.length));
      return true;
    },reason);
    assert.equal(privacySummary.acceptedRecords,2,reason);
    assert.equal(privacySummary.rejectedByReason["residual-personal-identifier"],1,reason);
    assert.equal(privacySummary.privacyScreen[reason==="national-id"?"residualNationalId":
      reason==="iban"?"residualIban":reason==="email"?"residualEmail":"residualPhone"],1,reason);
  }
});

test("dataset subset, date, text length, encoding, and mask metadata are enforced", () => {
  const invalidText = "bad\uFFFD text " + "x".repeat(350);
  const rows = [
    makeRow(1,{source:"yargitay"}),
    makeRow(2,{karar_tarihi:"2021-02-30"}),
    makeRow(3,{text_len:12}),
    makeRow(4,{text:invalidText,text_len:Array.from(invalidText).length}),
    makeRow(5,{masked_count:1}),
    makeRow(6)
  ];
  const result = auditRuntime30TurkishCourtRows(rows,{
    ...smallThresholds,minimumRows:1,minimumRetentionRate:0.1
  });
  assert.equal(result.acceptedRecords,1);
  assert.equal(result.rejectedRecords,5);
  assert.equal(result.rejectedByReason["outside-approved-subset"],1);
  assert.equal(result.rejectedByReason["invalid-decision-date"],1);
  assert.equal(result.rejectedByReason["invalid-text-length"],1);
  assert.equal(result.rejectedByReason["invalid-text-encoding"],1);
  assert.equal(result.rejectedByReason["mask-count-mismatch"],1);
});

test("duplicate source hashes and duplicate normalized text are rejected", () => {
  const first = makeRow(1);
  const duplicateHash = makeRow(2,{raw_sha256:first.raw_sha256});
  const duplicateText = makeRow(3,{text:first.text,text_len:first.text_len});
  const result = auditRuntime30TurkishCourtRows([first,duplicateHash,duplicateText],{
    ...smallThresholds,minimumRows:1,minimumRetentionRate:0.2
  });
  assert.equal(result.acceptedRecords,1);
  assert.equal(result.rejectedByReason["duplicate-source-content-hash"],1);
  assert.equal(result.rejectedByReason["duplicate-normalized-text"],1);
});

test("AYM Norm partitions by complete document ID deterministically without overlap", () => {
  const rows = Array.from({length:250}, (_,index) => ({document_id:"fixture-document-" + index, text:"Turkish decision " + index}));
  const first = partitionRuntime30TurkishCourtRows(rows);
  const reversed = partitionRuntime30TurkishCourtRows([...rows].reverse());
  assert.equal(first.totalRows,250);
  assert.equal(first.trainingRowsCount + first.holdoutRowsCount,250);
  assert.ok(first.trainingRowsCount > first.holdoutRowsCount);
  assert.ok(first.holdoutRowsCount > 0);
  assert.equal(first.partitionPolicy,RUNTIME30_TURKISH_COURT_PARTITION_POLICY);
  assert.deepEqual(first.trainingRows.map(row=>row.document_id).sort(),reversed.trainingRows.map(row=>row.document_id).sort());
  assert.deepEqual(first.holdoutRows.map(row=>row.document_id).sort(),reversed.holdoutRows.map(row=>row.document_id).sort());
  const trainingIds = new Set(first.trainingRows.map(row=>row.document_id));
  assert.equal(first.holdoutRows.some(row=>trainingIds.has(row.document_id)),false);
  assert.throws(()=>partitionRuntime30TurkishCourtRows([rows[0],rows[0]]),{code:"CANDIDATE_DOCUMENT_ID_INVALID"});
});
test("pinned downloader verifies HTTPS hosts, redirects, size, and SHA-256", async () => {
  const bytes = Buffer.from("PAR1 candidate parquet PAR1","utf8");
  const expected = digest(bytes);
  const fetchImpl = async () => new Response(bytes,{status:200,headers:{"content-length":String(bytes.length)}});
  const result = await fetchPinnedHttpsFile({
    url:RUNTIME30_TURKISH_COURT_CANDIDATE.fileUrl,
    fetchImpl,maximumBytes:1024,minimumBytes:1,expectedSha256:expected
  });
  assert.equal(result.sha256,expected);
  assert.equal(result.byteLength,bytes.length);
  await assert.rejects(fetchPinnedHttpsFile({
    url:"https://evil.invalid/record.parquet",fetchImpl,maximumBytes:1024
  }),{code:"CANDIDATE_HOST_NOT_ALLOWLISTED"});
  await assert.rejects(fetchPinnedHttpsFile({
    url:RUNTIME30_TURKISH_COURT_CANDIDATE.fileUrl,
    fetchImpl,maximumBytes:1024,expectedSha256:"0".repeat(64)
  }),{code:"CANDIDATE_SHA256_MISMATCH"});
  const redirectFetch = async () => new Response(null,{status:302,headers:{location:"https://evil.invalid/file"}});
  await assert.rejects(fetchPinnedHttpsFile({
    url:RUNTIME30_TURKISH_COURT_CANDIDATE.fileUrl,
    fetchImpl:redirectFetch,maximumBytes:1024
  }),{code:"CANDIDATE_HOST_NOT_ALLOWLISTED"});
  const largeFetch = async () => new Response(Buffer.alloc(1200),{status:200});
  await assert.rejects(fetchPinnedHttpsFile({
    url:RUNTIME30_TURKISH_COURT_CANDIDATE.fileUrl,fetchImpl:largeFetch,maximumBytes:100
  }),{code:"CANDIDATE_SIZE_LIMIT_EXCEEDED"});
});

test("insufficient clean Turkish text cannot be accepted", () => {
  assert.throws(()=>auditRuntime30TurkishCourtRows([makeRow(1)],smallThresholds),{
    code:"CANDIDATE_QUALITY_OR_PRIVACY_GATE_FAILED"
  });
});
