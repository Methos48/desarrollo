#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdtemp, chmod, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { asyncBufferFromFile, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";

export const RUNTIME30_TURKISH_COURT_CANDIDATE = Object.freeze({
  repository: "mrfg/turkish-court-decisions",
  revision: "e9062174adcdee8386b94cebd01df7264268e86b",
  subset: "aym_norm",
  relativePath: "data/aym_norm/train-00000-of-00001.parquet",
  fileUrl: "https://huggingface.co/datasets/mrfg/turkish-court-decisions/resolve/e9062174adcdee8386b94cebd01df7264268e86b/data/aym_norm/train-00000-of-00001.parquet",
  readmeUrl: "https://huggingface.co/datasets/mrfg/turkish-court-decisions/resolve/e9062174adcdee8386b94cebd01df7264268e86b/README.md",
  sha256: "cde7a617713837f932bc53a959de8749f762c4412a32c7d094aa943a65abe305",
  expectedRows: 5563,
  maximumFileBytes: 40 * 1024 * 1024,
  maximumReadmeBytes: 512 * 1024
});

const ALLOWED_HOSTS = new Set([
  "huggingface.co", "us.aws.cdn.hf.co", "cdn-lfs.huggingface.co",
  "cas-bridge.xethub.hf.co", "transfer.xethub.hf.co"
]);
const REQUIRED_COLUMNS = Object.freeze([
  "id", "source", "document_id", "court", "karar_tarihi", "year", "month",
  "text", "text_len", "masked_count", "raw_sha256"
]);
const MASK_MARKERS = Object.freeze(["TCKN", "IBAN", "KART", "TELEFON", "EPOSTA"]);
const TURKISH_LEGAL_TERMS = new Set([
  "anayasa", "anayasası", "anayasanın", "anayasal", "kanun", "kanunu", "kanunun",
  "madde", "maddesi", "maddesinin", "iptal", "karar", "kararı", "kararın",
  "başvuru", "başvurusu", "yürürlüğe", "türkiye", "türk", "meclis", "hüküm",
  "hükmü", "hükümleri", "dava", "esas", "hukuk", "yasama", "yürütme",
  "uygulanmasına", "değişikliği", "kabul", "ret", "reddi", "ilgili", "kurul",
  "mahkeme", "mahkemesi", "itiraz", "çoğunluk", "oybirliği", "oyçokluğu"
]);
const DEFAULT_THRESHOLDS = Object.freeze({
  minimumRows: 500, minimumCodePoints: 2_000_000,
  minimumRetentionRate: 0.8, minimumLegalTermHits: 1_000
});

function fail(message, code = "TURKISH_COURT_CANDIDATE_AUDIT_FAILED") {
  throw Object.assign(new Error(message), {code});
}
function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}
function validatePinnedHttpsUrl(value) {
  let url;
  try { url = new URL(value); } catch { fail("Candidate URL is malformed.", "CANDIDATE_URL_INVALID"); }
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.has(url.hostname) ||
      url.username || url.password || (url.port && url.port !== "443")) {
    fail("Candidate acquisition URL escaped the HTTPS host allowlist.", "CANDIDATE_HOST_NOT_ALLOWLISTED");
  }
  return url;
}
async function readBoundedBody(response, maximumBytes) {
  const advertised = Number(response.headers.get("content-length"));
  if (Number.isFinite(advertised) && advertised > maximumBytes) {
    fail("Candidate response exceeds its byte budget.", "CANDIDATE_SIZE_LIMIT_EXCEEDED");
  }
  if (!response.body?.getReader) fail("Candidate response has no readable body.", "CANDIDATE_BODY_MISSING");
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      const chunk = Buffer.from(part.value.buffer, part.value.byteOffset, part.value.byteLength);
      total += chunk.length;
      if (total > maximumBytes) {
        await reader.cancel().catch(() => {});
        fail("Candidate response exceeded its byte budget while streaming.", "CANDIDATE_SIZE_LIMIT_EXCEEDED");
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock?.();
  }
  return Buffer.concat(chunks, total);
}
export async function fetchPinnedHttpsFile({
  url, fetchImpl = globalThis.fetch, maximumBytes, minimumBytes = 1,
  expectedSha256 = null, signal = AbortSignal.timeout(120_000)
} = {}) {
  if (typeof fetchImpl !== "function" || !Number.isSafeInteger(maximumBytes) ||
      maximumBytes < 1 || !Number.isSafeInteger(minimumBytes) || minimumBytes < 0) {
    fail("Candidate downloader configuration is invalid.", "CANDIDATE_DOWNLOADER_CONFIG_INVALID");
  }
  let current = validatePinnedHttpsUrl(url);
  for (let redirectCount = 0; redirectCount <= 5; redirectCount++) {
    const response = await fetchImpl(current.href, {
      method:"GET", redirect:"manual", signal,
      headers:{"user-agent":"RUNTIME-30-source-candidate-audit/1.0"}
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location || redirectCount === 5) fail("Candidate redirect chain is invalid or too long.", "CANDIDATE_REDIRECT_INVALID");
      current = validatePinnedHttpsUrl(new URL(location, current).href);
      continue;
    }
    if (response.status !== 200) {
      fail("Pinned candidate endpoint returned HTTP " + response.status + ".", "CANDIDATE_HTTP_STATUS_INVALID");
    }
    const bytes = await readBoundedBody(response, maximumBytes);
    if (bytes.length < minimumBytes) fail("Pinned candidate file is unexpectedly small.", "CANDIDATE_SIZE_INVALID");
    const digest = sha256(bytes);
    if (expectedSha256 && digest !== expectedSha256) {
      fail("Pinned candidate SHA-256 does not match the reviewed revision.", "CANDIDATE_SHA256_MISMATCH");
    }
    return Object.freeze({bytes, sha256:digest, finalUrl:current.href, byteLength:bytes.length});
  }
  fail("Candidate redirect chain did not resolve.", "CANDIDATE_REDIRECT_INVALID");
}

export function verifyTurkishCourtDatasetCard(readmeText) {
  if (typeof readmeText !== "string" ||
      !/^license:\s*cc0-1\.0\s*$/imu.test(readmeText) ||
      !readmeText.includes("CC0-1.0") || !readmeText.includes("FSEK m.31") ||
      !readmeText.includes("aym_norm") || !readmeText.includes("5.563") ||
      !readmeText.includes("masked_count") || !readmeText.includes("[TCKN]") ||
      !readmeText.includes("[IBAN]") || !readmeText.includes("[TELEFON]") ||
      !readmeText.includes("[EPOSTA]")) {
    fail("Pinned dataset card does not prove the declared CC0 scope, AYM subset, and masking schema.", "CANDIDATE_LICENSE_OR_PROVENANCE_UNVERIFIED");
  }
  return Object.freeze({
    license:"CC0-1.0", rightsStatementPresent:true, sourceSubset:"aym_norm",
    maskingSchemaPresent:true, readmeSha256:sha256(Buffer.from(readmeText,"utf8"))
  });
}
function isValidTurkishIdentityNumber(value) {
  if (!/^[1-9]\d{10}$/u.test(value)) return false;
  const digits = [...value].map(Number);
  const odd = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const even = digits[1] + digits[3] + digits[5] + digits[7];
  const tenth = ((odd * 7 - even) % 10 + 10) % 10;
  const eleventh = digits.slice(0,10).reduce((sum,digit)=>sum+digit,0) % 10;
  return digits[9] === tenth && digits[10] === eleventh;
}
function findSensitiveIdentifiers(text) {
  let nationalId = 0, iban = 0, email = 0, phone = 0;
  for (const match of text.matchAll(/\b[1-9]\d{10}\b/gu)) {
    if (isValidTurkishIdentityNumber(match[0])) nationalId++;
  }
  for (const _match of text.matchAll(/\bTR\d{2}(?:[\s-]?\d{4}){5}[\s-]?\d{2}\b/giu)) iban++;
  for (const _match of text.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu)) email++;
  for (const _match of text.matchAll(/\b(?:\+?90[\s().-]?)?0?5\d{2}[\s().-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/gu)) phone++;
  return {nationalId, iban, email, phone};
}
function countMaskMarkers(text) {
  let count = 0;
  for (const marker of MASK_MARKERS) {
    const matches = text.match(new RegExp("\\[" + marker + "\\]","gu"));
    count += matches?.length ?? 0;
  }
  return count;
}
function normalizeTextForDuplicateCheck(text) {
  return text.normalize("NFC").replace(/\s+/gu," ").trim();
}
function isValidIsoDate(value, year, month) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0,10) === value &&
    date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month;
}

export function auditRuntime30TurkishCourtRows(rows, thresholds = {}) {
  const {expectedRows = Array.isArray(rows) ? rows.length : 0, ...limitOverrides} = thresholds;
  const limits = {...DEFAULT_THRESHOLDS, ...limitOverrides};
  if (!Array.isArray(rows) || rows.length === 0 ||
      !Number.isSafeInteger(expectedRows) || expectedRows < 1 ||
      !Number.isSafeInteger(limits.minimumRows) || limits.minimumRows < 1 ||
      !Number.isSafeInteger(limits.minimumCodePoints) || limits.minimumCodePoints < 1 ||
      !Number.isFinite(limits.minimumRetentionRate) || limits.minimumRetentionRate <= 0 ||
      limits.minimumRetentionRate > 1 ||
      !Number.isSafeInteger(limits.minimumLegalTermHits) || limits.minimumLegalTermHits < 0) {
    fail("Candidate row audit inputs or thresholds are invalid.", "CANDIDATE_ROWS_INVALID");
  }
  const seenIds = new Set(), seenRawHashes = new Set(), seenTextHashes = new Set();
  const rejectedByReason = Object.create(null);
  const years = new Set();
  let acceptedRecords = 0, acceptedCodePoints = 0, maskedRecords = 0, legalTermHits = 0;
  let courtMetadataPresent = 0, courtMetadataMissing = 0;
  let residualNationalId = 0, residualIban = 0, residualEmail = 0, residualPhone = 0;
  const reject = (reason) => { rejectedByReason[reason] = (rejectedByReason[reason] ?? 0) + 1; };
  for (const row of rows) {
    if (!row || typeof row !== "object") { reject("invalid-row"); continue; }
    if (typeof row.id !== "string" || row.id.length === 0 ||
        typeof row.document_id !== "string" || row.document_id.length === 0) { reject("missing-document-identity"); continue; }
    if (seenIds.has(row.id)) { reject("duplicate-document-id"); continue; }
    seenIds.add(row.id);
    if (row.source !== "aym_norm") { reject("outside-approved-subset"); continue; }
    if (row.court === null || row.court === undefined) {
      courtMetadataMissing++;
    } else if (typeof row.court !== "string" || row.court.trim().length === 0) {
      reject("invalid-court-metadata");
      continue;
    } else if (!row.court.toLocaleLowerCase("tr-TR").includes("anayasa mahkemesi")) {
      reject("unexpected-court-metadata");
      continue;
    } else {
      courtMetadataPresent++;
    }
    const year = Number(row.year), month = Number(row.month);
    if (!Number.isInteger(year) || year < 1962 || year > 2026 ||
        !Number.isInteger(month) || month < 1 || month > 12 ||
        !isValidIsoDate(row.karar_tarihi,year,month)) { reject("invalid-decision-date"); continue; }
    if (typeof row.text !== "string" || row.text.trim().length === 0) { reject("empty-text"); continue; }
    if (row.text.includes("\u0000") || row.text.includes("\uFFFD")) { reject("invalid-text-encoding"); continue; }
    const codePoints = Array.from(row.text).length;
    if (codePoints < 300 || codePoints > 1_250_000 ||
        !Number.isSafeInteger(row.text_len) || row.text_len !== codePoints) { reject("invalid-text-length"); continue; }
    if (!Number.isSafeInteger(row.masked_count) || row.masked_count < 0 ||
        countMaskMarkers(row.text) !== row.masked_count) { reject("mask-count-mismatch"); continue; }
    const sensitive = findSensitiveIdentifiers(row.text);
    residualNationalId += sensitive.nationalId;
    residualIban += sensitive.iban;
    residualEmail += sensitive.email;
    residualPhone += sensitive.phone;
    if (sensitive.nationalId || sensitive.iban || sensitive.email || sensitive.phone) {
      reject("residual-personal-identifier");
      continue;
    }
    if (typeof row.raw_sha256 !== "string" ||
        !/^(?:sha256:)?[a-f0-9]{64}$/u.test(row.raw_sha256)) { reject("invalid-source-content-hash"); continue; }
    const rawHash = row.raw_sha256.replace(/^sha256:/u,"");
    if (seenRawHashes.has(rawHash)) { reject("duplicate-source-content-hash"); continue; }
    seenRawHashes.add(rawHash);
    const textHash = sha256(Buffer.from(normalizeTextForDuplicateCheck(row.text),"utf8"));
    if (seenTextHashes.has(textHash)) { reject("duplicate-normalized-text"); continue; }
    seenTextHashes.add(textHash);
    const words = row.text.toLocaleLowerCase("tr-TR").match(/\p{L}+/gu) ?? [];
    for (const word of words) if (TURKISH_LEGAL_TERMS.has(word)) legalTermHits++;
    acceptedRecords++;
    acceptedCodePoints += codePoints;
    years.add(year);
    if (row.masked_count > 0) maskedRecords++;
  }
  const retentionRate = acceptedRecords / rows.length;
  const yearValues = [...years].sort((a,b)=>a-b);
  const summary = Object.freeze({
    candidateStatus:"candidate-audit-passed-not-authorized-not-trained",
    repository:RUNTIME30_TURKISH_COURT_CANDIDATE.repository,
    revision:RUNTIME30_TURKISH_COURT_CANDIDATE.revision,
    subset:RUNTIME30_TURKISH_COURT_CANDIDATE.subset,
    inputRecords:rows.length,
    acceptedRecords,
    rejectedRecords:rows.length-acceptedRecords,
    retentionRate:Number(retentionRate.toFixed(6)),
    acceptedCodePoints,
    courtMetadata:{present:courtMetadataPresent,missing:courtMetadataMissing,
      institutionFromPinnedSubset:"Anayasa Mahkemesi (AYM Norm)"},
    maskedRecords,
    distinctDecisionYears:yearValues.length,
    decisionYearRange:yearValues.length?[yearValues[0],yearValues.at(-1)]:[],
    turkishLegalTermHits:legalTermHits,
    privacyScreen:{residualNationalId,residualIban,residualEmail,residualPhone},
    rejectedByReason:Object.freeze({...rejectedByReason})
  });
  if (rows.length !== expectedRows) {
    fail("Pinned AYM Norm Parquet row count differs from the reviewed dataset card.", "CANDIDATE_ROW_COUNT_MISMATCH");
  }
  if (acceptedRecords < limits.minimumRows ||
      acceptedCodePoints < limits.minimumCodePoints ||
      retentionRate < limits.minimumRetentionRate ||
      legalTermHits < limits.minimumLegalTermHits ||
      residualNationalId + residualIban + residualEmail + residualPhone > 0) {
    fail("Turkish court candidate did not meet the minimum privacy, quality, diversity, and language checks. Aggregate=" + JSON.stringify(summary), "CANDIDATE_QUALITY_OR_PRIVACY_GATE_FAILED");
  }
  return summary;
}

export const RUNTIME30_TURKISH_COURT_PARTITION_POLICY =
  "sha256(document_id) first uint32 big-endian modulo 5; bucket 0 holdout-20pct; buckets 1-4 train-80pct; whole documents only.";

export function partitionRuntime30TurkishCourtRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    fail("Document partitioning requires non-empty audited rows.", "CANDIDATE_PARTITION_INPUT_INVALID");
  }
  const seen = new Set();
  const trainingRows = [];
  const holdoutRows = [];
  for (const row of rows) {
    if (!row || typeof row.document_id !== "string" || row.document_id.length === 0 ||
        seen.has(row.document_id)) {
      fail("Document partitioning requires unique, non-empty document IDs.", "CANDIDATE_DOCUMENT_ID_INVALID");
    }
    seen.add(row.document_id);
    const firstHashWord = Number.parseInt(
      createHash("sha256").update(row.document_id, "utf8").digest("hex").slice(0, 8), 16
    );
    if (!Number.isSafeInteger(firstHashWord)) {
      fail("Document ID hash could not be reduced to a stable partition.", "CANDIDATE_PARTITION_HASH_INVALID");
    }
    if (firstHashWord % 5 === 0) holdoutRows.push(row);
    else trainingRows.push(row);
  }
  if (trainingRows.length === 0 || holdoutRows.length === 0 ||
      trainingRows.length + holdoutRows.length !== rows.length) {
    fail("Document partitions are empty or do not reconcile.", "CANDIDATE_PARTITION_RECONCILIATION_FAILED");
  }
  return Object.freeze({
    trainingRows: Object.freeze(trainingRows),
    holdoutRows: Object.freeze(holdoutRows),
    totalRows: rows.length,
    trainingRowsCount: trainingRows.length,
    holdoutRowsCount: holdoutRows.length,
    partitionPolicy: RUNTIME30_TURKISH_COURT_PARTITION_POLICY
  });
}

async function readParquetRows(filePath) {
  const file = await asyncBufferFromFile(filePath);
  return parquetReadObjects({file, columns:REQUIRED_COLUMNS, compressors});
}
async function runAudit({fetchImpl = globalThis.fetch} = {}) {
  const readmeFile = await fetchPinnedHttpsFile({
    url:RUNTIME30_TURKISH_COURT_CANDIDATE.readmeUrl, fetchImpl,
    maximumBytes:RUNTIME30_TURKISH_COURT_CANDIDATE.maximumReadmeBytes, minimumBytes:100
  });
  const readme = verifyTurkishCourtDatasetCard(readmeFile.bytes.toString("utf8"));
  const parquetFile = await fetchPinnedHttpsFile({
    url:RUNTIME30_TURKISH_COURT_CANDIDATE.fileUrl, fetchImpl,
    maximumBytes:RUNTIME30_TURKISH_COURT_CANDIDATE.maximumFileBytes,
    minimumBytes:1_000_000, expectedSha256:RUNTIME30_TURKISH_COURT_CANDIDATE.sha256
  });
  if (parquetFile.bytes.subarray(0,4).toString("ascii") !== "PAR1" ||
      parquetFile.bytes.subarray(-4).toString("ascii") !== "PAR1") {
    fail("Pinned candidate is not a valid Parquet file.", "CANDIDATE_PARQUET_MAGIC_INVALID");
  }
  const directory = await mkdtemp(path.join(os.tmpdir(),"runtime30-turkish-candidate-"));
  try {
    await chmod(directory,0o700);
    const filePath = path.join(directory,"candidate.parquet");
    await writeFile(filePath,parquetFile.bytes,{flag:"wx",mode:0o600});
    const rows = await readParquetRows(filePath);
    const audit = auditRuntime30TurkishCourtRows(rows,{expectedRows:RUNTIME30_TURKISH_COURT_CANDIDATE.expectedRows});
    return Object.freeze({
      ...audit,
      parquetBytes:parquetFile.byteLength,
      parquetSha256:parquetFile.sha256,
      readmeSha256:readme.readmeSha256,
      license:readme.license,
      sourceFileUrl:RUNTIME30_TURKISH_COURT_CANDIDATE.fileUrl,
      rightsScope:"creator-declared CC0-1.0 dataset; norm-review decisions only",
      trainingAuthorized:false,
      sourceRegistryEntryCreated:false
    });
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
}
function renderSummary(result) {
  return [
    "## RUNTIME-30 Turkish court corpus candidate audit",
    "",
    "- Status: **" + result.candidateStatus + "**",
    "- Source: " + result.repository + "@" + result.revision + ", subset " + result.subset,
    "- License declaration: " + result.license + " (not yet added to the training allowlist)",
    "- Parquet: " + result.parquetBytes + " bytes; SHA-256 " + result.parquetSha256,
    "- Rows: " + result.acceptedRecords + "/" + result.inputRecords + " accepted (" + (result.retentionRate*100).toFixed(2) + "%); " + result.rejectedRecords + " rejected",
    "- Accepted text: " + result.acceptedCodePoints + " Unicode code points; years " + result.decisionYearRange.join("–"),
    "- Masked records: " + result.maskedRecords + "; residual IDs / IBANs / emails / phones: " +
      result.privacyScreen.residualNationalId + "/" + result.privacyScreen.residualIban + "/" +
      result.privacyScreen.residualEmail + "/" + result.privacyScreen.residualPhone,
    "- Turkish legal-term hits: " + result.turkishLegalTermHits,
    "- Scope limitation: constitutional norm-review legal language; not general Turkish coverage or proof of comprehension.",
    "- This audit does not authorize training, create a registry entry, or modify any checkpoint.",
    "",
    "No decision text, party names, source IDs, or personal data are emitted."
  ].join("\n");
}
async function main() {
  const result = await runAudit();
  process.stdout.write(JSON.stringify(result,null,2) + "\n");
  if (process.env.GITHUB_STEP_SUMMARY) {
    const {appendFile} = await import("node:fs/promises");
    await appendFile(process.env.GITHUB_STEP_SUMMARY,renderSummary(result)+"\n");
  }
}
if (process.argv[1] && import.meta.url === "file://" + path.resolve(process.argv[1])) {
  main().catch(error => {
    const message = String(error?.message ?? "Candidate audit failed.");
    let aggregate = null;
    const marker = "Aggregate=";
    const offset = message.indexOf(marker);
    if (offset >= 0) {
      try { aggregate = JSON.parse(message.slice(offset + marker.length)); } catch {}
    }
    process.stderr.write(JSON.stringify({
      candidateStatus:"audit-failed",
      code:String(error?.code ?? "UNKNOWN"),
      message:message.slice(0,240),
      aggregate
    }) + "\\n");
    process.exitCode = 1;
  });
}
